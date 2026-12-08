import crypto from 'node:crypto';
import type { BillingStatusResponse, SubscriptionPlanStatus } from '@wedding/shared';
import { getPaystackConfig } from '../config.js';
import type { InvitationRow, SubscriptionRow } from '../db.js';
import type { DbAdapter } from '../storage/dbAdapter.js';

const PAYSTACK_API_BASE = 'https://api.paystack.co';
export const DEMO_INVITATION_SLUG = 'demo-elena-marcus';
export const PERIOD_MS_31_DAYS = 31 * 24 * 60 * 60 * 1000;

export interface PaystackInitializeParams {
  email: string;
  amount: number;
  currency: string;
  plan?: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}

export interface PaystackInitializeResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export interface PaystackVerifiedTransaction {
  status: string;
  reference: string;
  amount: number;
  currency: string;
  channel?: string | null;
  customer?: {
    email?: string;
    customer_code?: string;
  };
  plan?: string | { plan_code?: string } | null;
  subscription_code?: string | null;
  metadata?: Record<string, unknown> | string | null;
}

export class PaystackApiError extends Error {
  public readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = 'PaystackApiError';
    this.status = status;
  }
}

export function computeEffectiveStatus(sub: SubscriptionRow | undefined): SubscriptionPlanStatus {
  if (!sub) return 'free';
  const raw = sub.status as SubscriptionPlanStatus;
  if (raw === 'active' && sub.current_period_end) {
    const endMs = Date.parse(sub.current_period_end);
    if (Number.isFinite(endMs) && endMs <= Date.now()) {
      return 'expired';
    }
  }
  if (
    raw === 'free' ||
    raw === 'active' ||
    raw === 'past_due' ||
    raw === 'canceled' ||
    raw === 'expired'
  ) {
    return raw;
  }
  return 'free';
}

export async function isProActive(
  db: DbAdapter,
  invitation: Pick<InvitationRow, 'id' | 'slug'>,
): Promise<boolean> {
  if (invitation.slug === DEMO_INVITATION_SLUG) {
    return true;
  }

  const cfg = getPaystackConfig();
  if (!cfg.billingEnabled) {
    return true;
  }

  const sub = await db.getSubscriptionByInvitationId(invitation.id);
  return computeEffectiveStatus(sub) === 'active';
}

export async function buildBillingStatusResponse(
  db: DbAdapter,
  invitation: Pick<InvitationRow, 'id' | 'slug'>,
  options?: { fetchManageLink?: boolean },
): Promise<BillingStatusResponse> {
  const cfg = getPaystackConfig();

  if (invitation.slug === DEMO_INVITATION_SLUG) {
    return {
      isPro: true,
      billingEnabled: cfg.billingEnabled,
      status: 'active',
      planName: 'Wedding Cinema Pro',
      priceUsd: 20,
      currency: cfg.currency,
      displayPrice: cfg.displayPrice,
      currentPeriodEnd: null,
      customerEmail: null,
      manageUrl: null,
    };
  }

  const sub = await db.getSubscriptionByInvitationId(invitation.id);
  const status = computeEffectiveStatus(sub);
  const isPro = status === 'active';

  let manageUrl: string | null = null;
  if (options?.fetchManageLink && cfg.hasPaystackKey && sub?.paystack_subscription_code) {
    manageUrl = await fetchSubscriptionManageLink(cfg.secretKey, sub.paystack_subscription_code);
  }

  return {
    isPro,
    billingEnabled: cfg.billingEnabled,
    status,
    planName: 'Wedding Cinema Pro',
    priceUsd: 20,
    currency: cfg.currency,
    displayPrice: cfg.displayPrice,
    currentPeriodEnd: sub?.current_period_end ?? null,
    customerEmail: sub?.customer_email ?? null,
    manageUrl,
  };
}

export async function initializeTransaction(
  secretKey: string,
  params: PaystackInitializeParams,
): Promise<PaystackInitializeResult> {
  const payload: Record<string, unknown> = {
    email: params.email,
    amount: params.amount,
    currency: params.currency,
    callback_url: params.callbackUrl,
    metadata: params.metadata,
  };
  if (params.plan) {
    payload.plan = params.plan;
  }

  const res = await fetch(`${PAYSTACK_API_BASE}/transaction/initialize`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const body = (await res.json().catch(() => null)) as {
    status?: boolean;
    message?: string;
    data?: {
      authorization_url?: string;
      access_code?: string;
      reference?: string;
    };
  } | null;

  if (!res.ok || !body?.status || !body.data?.authorization_url || !body.data?.reference) {
    throw new PaystackApiError(
      body?.message || `Paystack initialize failed (${res.status})`,
      res.status >= 400 && res.status < 500 ? 400 : 502,
    );
  }

  return {
    authorizationUrl: body.data.authorization_url,
    accessCode: body.data.access_code ?? '',
    reference: body.data.reference,
  };
}

export async function verifyTransaction(
  secretKey: string,
  reference: string,
): Promise<PaystackVerifiedTransaction> {
  const res = await fetch(
    `${PAYSTACK_API_BASE}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
    },
  );

  const body = (await res.json().catch(() => null)) as {
    status?: boolean;
    message?: string;
    data?: PaystackVerifiedTransaction;
  } | null;

  if (!res.ok || !body?.status || !body.data) {
    throw new PaystackApiError(
      body?.message || `Paystack verify failed (${res.status})`,
      res.status >= 400 && res.status < 500 ? 400 : 502,
    );
  }

  return body.data;
}

export async function fetchSubscriptionManageLink(
  secretKey: string,
  subscriptionCode: string,
): Promise<string | null> {
  try {
    const res = await fetch(
      `${PAYSTACK_API_BASE}/subscription/${encodeURIComponent(subscriptionCode)}/manage/link`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      },
    );
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as {
      status?: boolean;
      data?: { link?: string };
    } | null;
    if (body?.status && typeof body.data?.link === 'string' && body.data.link.length > 0) {
      return body.data.link;
    }
    return null;
  } catch {
    return null;
  }
}

export function verifyPaystackSignature(
  rawBody: Buffer,
  signature: string | undefined,
  secretKey: string,
): boolean {
  if (!secretKey || !signature) return false;
  const expected = crypto.createHmac('sha512', secretKey).update(rawBody).digest('hex');
  const actualBuf = Buffer.from(signature.trim().toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function parsePaystackMetadata(
  raw: Record<string, unknown> | string | null | undefined,
): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return raw;
}
