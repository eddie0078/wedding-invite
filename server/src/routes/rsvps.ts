import { Router, type RequestHandler } from 'express';
import type Database from 'better-sqlite3';
import { nanoid } from 'nanoid';
import { submitRsvpSchema, type SubmitRsvpResponse } from '@wedding/shared';
import { getInvitationRowBySlug, mapRsvpRow, type RsvpRow } from '../db.js';

const noopMiddleware: RequestHandler = (_req, _res, next) => next();

export function createRsvpsRouter(
  db: Database.Database,
  options?: { rsvpLimiter?: RequestHandler },
): Router {
  const router = Router();
  const rsvpLimiter = options?.rsvpLimiter ?? noopMiddleware;

  router.post('/:slug/rsvps', rsvpLimiter, (req, res) => {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    const invitation = getInvitationRowBySlug(db, slug);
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

    db.prepare(`
      INSERT INTO rsvps (
        id, invitation_id, guest_name, email, attending, party_size, dietary_notes, message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      invitation.id,
      input.guestName,
      input.email ?? '',
      input.attending,
      input.partySize,
      input.dietaryNotes ?? '',
      input.message ?? '',
      now,
    );

    const inserted = db.prepare('SELECT * FROM rsvps WHERE id = ?').get(id) as RsvpRow;
    const response: SubmitRsvpResponse = {
      rsvp: mapRsvpRow(inserted),
    };
    res.status(201).json(response);
  });

  return router;
}
