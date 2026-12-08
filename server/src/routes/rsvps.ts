import { Router, type RequestHandler } from 'express';
import { nanoid } from 'nanoid';
import { submitRsvpSchema, type SubmitRsvpResponse } from '@wedding/shared';
import { getInvitationRowBySlug, mapRsvpRow } from '../db.js';
import type { DbAdapter } from '../storage/dbAdapter.js';

const noopMiddleware: RequestHandler = (_req, _res, next) => next();

export function createRsvpsRouter(
  db: DbAdapter,
  options?: { rsvpLimiter?: RequestHandler },
): Router {
  const router = Router();
  const rsvpLimiter = options?.rsvpLimiter ?? noopMiddleware;

  router.post('/:slug/rsvps', rsvpLimiter, async (req, res) => {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    const invitation = await getInvitationRowBySlug(db, slug);
    if (!invitation) {
      res.status(404).json({ error: 'Invitation not found' });
      return;
    }

    const parsed = submitRsvpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid RSVP submission',
        details: parsed.error.flatten(),
      });
      return;
    }

    const input = parsed.data;
    const id = nanoid(12);
    const now = new Date().toISOString();

    const inserted = await db.createRsvp({
      id,
      invitationId: invitation.id,
      guestName: input.guestName,
      email: input.email ?? '',
      attending: input.attending,
      partySize: input.partySize,
      dietaryNotes: input.dietaryNotes ?? '',
      message: input.message ?? '',
      createdAt: now,
    });

    const response: SubmitRsvpResponse = {
      rsvp: mapRsvpRow(inserted),
    };
    res.status(201).json(response);
  });

  return router;
}
