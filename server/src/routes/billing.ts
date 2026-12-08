import { Router } from 'express';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import {
  createCheckoutSchema,
  type CreateCheckoutResponse,
  type VerifyPaymentResponse,
} from '@wedding/shared';
import { getPaystackConfig, resolvePublicBaseUrl } from '../config.js';
import type { InvitationRow } from '../db.js';
import { extractEditToken, requireEditAuth } from '../middleware/auth.js';
import {
  buildBillingStatusResponse,
  initializeTransaction,
  parsePaystackMetadata,
  PaystackApiError,
  PERIOD_MS_31_DAYS,
  verifyPaystackSignature,
  verifyTransaction,
} from '../services/paystack.js';
import type { DbAdapter } from '../storage/dbAdapter.js';

const verifyPaymentSchema = z.object({
  reference: z.string().trim().min(1, 'Payment reference is required').max(200),
});

function extractPlanCode(plan: string | { plan_code?: string } | null | undefined): string | null {
  if (!plan) return null;
  if (typeof plan === 'string') return plan || null;
  if (typeof plan === 'object' && typeof plan.plan_code === 'string') {
    return plan.plan_code || null;
  }
  return null;
}

export function createBillingRouter(
  db: DbAdapter,
  options?: { publicBaseUrl?: string },
): Router {
  const router = Router();
  const auth = requireEditAuth(db);

  // Get billing status for an invitation (auth)
  router.get('/:slug/billing', auth, async (_req, res) => {
    const row = res.locals.invitationRow as InvitationRow;
    const status = await buildBillingStatusResponse(db, row, { fetchManageLink: true });
    res.json(status);
  });

  // Initialize Paystack checkout transaction (auth)
  router.post('/:slug/billing/checkout', auth, async (req, res, next) => {
    try {
      const row = res.locals.invitationRow as InvitationRow;
      const parsed = createCheckoutSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid checkout payload',
          details: parsed.error.flatten(),
        });
        return;
      }

      const cfg = getPaystackConfig();
      if (!cfg.hasPaystackKey) {
        res.status(503).json({
          error: 'Paystack billing is not configured on this server.',
        });
        return;
      }

      const { email, billingType } = parsed.data;
      const token = extractEditToken(req) ?? '';
      const baseUrl = resolvePublicBaseUrl(req, options?.publicBaseUrl);
      const callbackUrl = `${baseUrl}/studio/${row.slug}?token=${encodeURIComponent(token)}`;
      const plan = billingType === 'subscription' && cfg.planCode ? cfg.planCode : undefined;

      const result = await initializeTransaction(cfg.secretKey, {
        email,
        amount: cfg.amountMinor,
        currency: cfg.currency,
        plan,
        callbackUrl,
        metadata: {
          invitationId: row.id,
          slug: row.slug,
          billingType,
        },
      });

      const response: CreateCheckoutResponse = {
        authorizationUrl: result.authorizationUrl,
        reference: result.reference,
        accessCode: result.accessCode || undefined,
      };
      res.json(response);
    } catch (err) {
      if (err instanceof PaystackApiError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  // Verify a completed Paystack transaction and activate Pro (auth)
  router.post('/:slug/billing/verify', auth, async (req, res, next) => {
    try {
      const row = res.locals.invitationRow as InvitationRow;
      const parsed = verifyPaymentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid verification payload',
          details: parsed.error.flatten(),
        });
        return;
      }

      const cfg = getPaystackConfig();
      if (!cfg.hasPaystackKey) {
        res.status(503).json({
          error: 'Paystack billing is not configured on this server.',
        });
        return;
      }

      const { reference } = parsed.data;
      const tx = await verifyTransaction(cfg.secretKey, reference);

      if (tx.status !== 'success') {
        res.status(400).json({
          error: `Payment was not successful (status: ${tx.status})`,
        });
        return;
      }

      const metadata = parsePaystackMetadata(tx.metadata);
      const metaInvId = typeof metadata.invitationId === 'string' ? metadata.invitationId : null;
      const metaSlug = typeof metadata.slug === 'string' ? metadata.slug : null;
      const existingSub = await db.getSubscriptionByInvitationId(row.id);

      const belongsToInvitation =
        metaInvId === row.id ||
        (!metaInvId && metaSlug === row.slug) ||
        (!metaInvId && !metaSlug && existingSub?.last_reference === reference);

      if (!belongsToInvitation) {
        res.status(400).json({
          error: 'Payment reference does not belong to this invitation',
        });
        return;
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const periodEndIso = new Date(now.getTime() + PERIOD_MS_31_DAYS).toISOString();

      await db.recordPaymentEvent({
        reference: tx.reference || reference,
        invitationId: row.id,
        amount: typeof tx.amount === 'number' ? tx.amount : cfg.amountMinor,
        currency: tx.currency || cfg.currency,
        channel: tx.channel ?? null,
        status: tx.status,
        rawJson: JSON.stringify(tx),
        createdAt: nowIso,
      });

      await db.upsertSubscription({
        id: existingSub?.id ?? nanoid(12),
        invitationId: row.id,
        paystackCustomerCode: tx.customer?.customer_code ?? null,
        paystackSubscriptionCode: tx.subscription_code ?? null,
        paystackPlanCode: extractPlanCode(tx.plan) ?? (cfg.planCode || null),
        customerEmail: tx.customer?.email ?? null,
        lastReference: tx.reference || reference,
        status: 'active',
        currentPeriodEnd: periodEndIso,
        createdAt: existingSub?.created_at ?? nowIso,
        updatedAt: nowIso,
      });

      const billing = await buildBillingStatusResponse(db, row, { fetchManageLink: false });
      const response: VerifyPaymentResponse = {
        verified: true,
        billing,
      };
      res.json(response);
    } catch (err) {
      if (err instanceof PaystackApiError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  return router;
}

export function createPaystackWebhookRouter(db: DbAdapter): Router {
  const router = Router();

  router.post('/paystack', async (req, res) => {
    const cfg = getPaystackConfig();
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(
          typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}),
          'utf8',
        );

    const signature = req.header('x-paystack-signature');
    if (!verifyPaystackSignature(rawBody, signature, cfg.secretKey)) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }

    let payload: { event?: string; data?: Record<string, unknown> };
    try {
      payload = JSON.parse(rawBody.toString('utf8')) as {
        event?: string;
        data?: Record<string, unknown>;
      };
    } catch {
      res.status(200).json({ received: true });
      return;
    }

    const eventType = payload.event ?? '';
    const data = (payload.data ?? {}) as Record<string, unknown>;
    const metadata = parsePaystackMetadata(
      data.metadata as Record<string, unknown> | string | null | undefined,
    );

    const customer = (data.customer ?? {}) as { email?: string; customer_code?: string };
    const subscriptionObj = (data.subscription ?? {}) as { subscription_code?: string };
    const subscriptionCode =
      (typeof data.subscription_code === 'string' && data.subscription_code) ||
      (typeof subscriptionObj.subscription_code === 'string' &&
        subscriptionObj.subscription_code) ||
      null;

    let invitationId =
      typeof metadata.invitationId === 'string' ? metadata.invitationId : undefined;

    if (!invitationId && typeof metadata.slug === 'string') {
      const inv = await db.getInvitationBySlug(metadata.slug);
      invitationId = inv?.id;
    }

    if (!invitationId && subscriptionCode) {
      const subByCode = await db.getSubscriptionByCode(subscriptionCode);
      invitationId = subByCode?.invitation_id;
    }

    if (!invitationId) {
      res.status(200).json({ received: true });
      return;
    }

    const existingInv = await db.getInvitationById(invitationId);
    if (!existingInv) {
      res.status(200).json({ received: true });
      return;
    }

    const existingSub = await db.getSubscriptionByInvitationId(invitationId);
    const now = new Date();
    const nowIso = now.toISOString();
    const periodEndIso = new Date(now.getTime() + PERIOD_MS_31_DAYS).toISOString();

    if (eventType === 'charge.success') {
      const reference =
        typeof data.reference === 'string' && data.reference ? data.reference : `wh-${nanoid(12)}`;

      await db.recordPaymentEvent({
        reference,
        invitationId,
        amount: typeof data.amount === 'number' ? data.amount : cfg.amountMinor,
        currency: typeof data.currency === 'string' ? data.currency : cfg.currency,
        channel: typeof data.channel === 'string' ? data.channel : null,
        status: typeof data.status === 'string' ? data.status : 'success',
        rawJson: rawBody.toString('utf8'),
        createdAt: nowIso,
      });

      await db.upsertSubscription({
        id: existingSub?.id ?? nanoid(12),
        invitationId,
        paystackCustomerCode: customer.customer_code ?? null,
        paystackSubscriptionCode: subscriptionCode,
        paystackPlanCode: extractPlanCode(
          data.plan as string | { plan_code?: string } | null | undefined,
        ),
        customerEmail: customer.email ?? null,
        lastReference: reference,
        status: 'active',
        currentPeriodEnd: periodEndIso,
        createdAt: existingSub?.created_at ?? nowIso,
        updatedAt: nowIso,
      });
    } else if (eventType === 'subscription.create') {
      const nextPaymentDate =
        typeof data.next_payment_date === 'string' && data.next_payment_date
          ? data.next_payment_date
          : periodEndIso;

      await db.upsertSubscription({
        id: existingSub?.id ?? nanoid(12),
        invitationId,
        paystackCustomerCode: customer.customer_code ?? null,
        paystackSubscriptionCode: subscriptionCode,
        paystackPlanCode: extractPlanCode(
          data.plan as string | { plan_code?: string } | null | undefined,
        ),
        customerEmail: customer.email ?? null,
        status: 'active',
        currentPeriodEnd: nextPaymentDate,
        createdAt: existingSub?.created_at ?? nowIso,
        updatedAt: nowIso,
      });
    } else if (eventType === 'invoice.payment_failed') {
      await db.upsertSubscription({
        id: existingSub?.id ?? nanoid(12),
        invitationId,
        paystackCustomerCode: customer.customer_code ?? null,
        paystackSubscriptionCode: subscriptionCode,
        customerEmail: customer.email ?? null,
        status: 'past_due',
        createdAt: existingSub?.created_at ?? nowIso,
        updatedAt: nowIso,
      });
    } else if (eventType === 'subscription.disable') {
      await db.upsertSubscription({
        id: existingSub?.id ?? nanoid(12),
        invitationId,
        paystackCustomerCode: customer.customer_code ?? null,
        paystackSubscriptionCode: subscriptionCode,
        customerEmail: customer.email ?? null,
        status: 'canceled',
        createdAt: existingSub?.created_at ?? nowIso,
        updatedAt: nowIso,
      });
    }

    res.status(200).json({ received: true });
  });

  return router;
}
