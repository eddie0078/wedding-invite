import { Router, type RequestHandler } from 'express';
import { nanoid } from 'nanoid';
import {
  createInvitationSchema,
  getTheme,
  PRO_GATING,
  reorderSlidesSchema,
  slugSchema,
  updateInvitationSchema,
  type CreateInvitationResponse,
  type SlugAvailabilityResponse,
  type UploadSlidesResponse,
} from '@wedding/shared';
import {
  getInvitationRowBySlug,
  getManageInvitationById,
  getPublicInvitationBySlug,
  getSlidesForInvitation,
  type InvitationRow,
} from '../db.js';
import { generateEditToken, hashEditToken, requireEditAuth } from '../middleware/auth.js';
import { generateIcs } from '../services/icsGenerator.js';
import { buildBillingStatusResponse, isProActive } from '../services/paystack.js';
import type { DbAdapter, UpdateInvitationRowInput } from '../storage/dbAdapter.js';
import type { MediaAdapter } from '../storage/mediaAdapter.js';

const RESERVED_SLUGS = new Set(['check-slug', 'new', 'create', 'admin', 'api', 'media']);
const noopMiddleware: RequestHandler = (_req, _res, next) => next();

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown };
  if (record.code === '23505' || record.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    return true;
  }
  if (typeof record.message === 'string' && record.message.includes('UNIQUE constraint')) {
    return true;
  }
  return false;
}

function slugifyNames(partner1: string, partner2: string): string {
  const base = `${partner1}-${partner2}`
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 48);

  return base.length >= 3 ? base : `wedding-${nanoid(6).toLowerCase()}`;
}

async function generateUniqueSlug(
  db: DbAdapter,
  partner1: string,
  partner2: string,
): Promise<string> {
  const base = slugifyNames(partner1, partner2);
  if (!RESERVED_SLUGS.has(base) && !(await getInvitationRowBySlug(db, base))) {
    return base;
  }
  for (let i = 0; i < 10; i++) {
    const suffix = nanoid(4).toLowerCase().replace(/[^a-z0-9]/g, 'x');
    const candidate = `${base.slice(0, 58)}-${suffix}`;
    if (!RESERVED_SLUGS.has(candidate) && !(await getInvitationRowBySlug(db, candidate))) {
      return candidate;
    }
  }
  return `wedding-${nanoid(8).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`;
}

function deriveMonogram(partner1: string, partner2: string): string {
  const c1 = partner1.trim().charAt(0).toUpperCase();
  const c2 = partner2.trim().charAt(0).toUpperCase();
  if (c1 && c2) return `${c1} & ${c2}`;
  return '';
}

export function createInvitationsRouter(
  db: DbAdapter,
  media: MediaAdapter,
  options?: { createLimiter?: RequestHandler },
): Router {
  const router = Router();
  const auth = requireEditAuth(db);
  const createLimiter = options?.createLimiter ?? noopMiddleware;

  // Must be defined before /:slug
  router.get('/check-slug', async (req, res) => {
    const rawSlug = typeof req.query.slug === 'string' ? req.query.slug : '';
    const parsed = slugSchema.safeParse(rawSlug);
    if (!parsed.success) {
      const response: SlugAvailabilityResponse = {
        slug: rawSlug.trim().toLowerCase(),
        available: false,
      };
      res.json(response);
      return;
    }

    const normalized = parsed.data;
    const isTaken =
      RESERVED_SLUGS.has(normalized) || Boolean(await getInvitationRowBySlug(db, normalized));
    const response: SlugAvailabilityResponse = {
      slug: normalized,
      available: !isTaken,
    };
    res.json(response);
  });

  // Create a new wedding invitation
  router.post('/', createLimiter, async (req, res) => {
    const parsed = createInvitationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid invitation data',
        details: parsed.error.flatten(),
      });
      return;
    }

    const input = parsed.data;
    let slug: string;

    if (input.slug) {
      if (RESERVED_SLUGS.has(input.slug) || (await getInvitationRowBySlug(db, input.slug))) {
        res.status(409).json({ error: 'That custom URL slug is already taken' });
        return;
      }
      slug = input.slug;
    } else {
      slug = await generateUniqueSlug(db, input.partner1Name, input.partner2Name);
    }

    const id = nanoid(12);
    const editToken = generateEditToken();
    const editTokenHash = hashEditToken(editToken);
    const theme = getTheme(input.themeId ?? 'ivory-gold');
    const now = new Date().toISOString();
    const monogram = input.monogram ?? deriveMonogram(input.partner1Name, input.partner2Name);

    try {
      await db.createInvitation({
        id,
        slug,
        editTokenHash,
        status: 'draft',
        partner1Name: input.partner1Name,
        partner2Name: input.partner2Name,
        monogram,
        hostLine: input.hostLine ?? 'Together with their families',
        tagline: input.tagline ?? 'Invite you to celebrate their wedding',
        weddingDate: input.weddingDate ?? '',
        weddingTime: input.weddingTime ?? '',
        timezone: input.timezone ?? 'America/Los_Angeles',
        venueName: input.venueName ?? '',
        venueAddress: input.venueAddress ?? '',
        venueMapUrl: input.venueMapUrl ?? '',
        scheduleJson: JSON.stringify(input.schedule ?? []),
        dressCode: input.dressCode ?? '',
        rsvpDeadline: input.rsvpDeadline ?? '',
        storyNote: input.storyNote ?? '',
        themeId: theme.id,
        slideDurationMs: 5500,
        transitionStyle: theme.defaultTransition,
        filmGrain: theme.defaultFilmGrain ? 1 : 0,
        lightLeak: theme.defaultLightLeak ? 1 : 0,
        audioMode: 'preset',
        audioPresetId: 'piano-reverie',
        audioFilePath: null,
        audioOriginalName: null,
        audioStartSec: 0,
        audioVolume: 0.75,
        ogCoverSlideId: null,
        createdAt: now,
        updatedAt: now,
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        res.status(409).json({ error: 'This invitation URL is already taken' });
        return;
      }
      throw err;
    }

    const invitation = (await getManageInvitationById(db, id))!;
    const response: CreateInvitationResponse = {
      id,
      slug,
      editToken,
      shareUrl: `/invite/${slug}`,
      editUrl: `/studio/${slug}?token=${editToken}`,
      invitation,
    };

    res.status(201).json(response);
  });

  // Public guest invitation payload (no edit_token_hash, no RSVP PII)
  router.get('/:slug', async (req, res) => {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    const invitation = await getPublicInvitationBySlug(db, slug);
    if (!invitation) {
      res.status(404).json({ error: 'Invitation not found' });
      return;
    }
    res.json(invitation);
  });

  // Full creator management state + RSVPs (auth)
  router.get('/:slug/manage', auth, async (_req, res) => {
    const row = res.locals.invitationRow as InvitationRow;
    const manage = await getManageInvitationById(db, row.id);
    if (!manage) {
      res.status(404).json({ error: 'Invitation not found' });
      return;
    }
    const billing = await buildBillingStatusResponse(db, row);
    res.json({ ...manage, billing });
  });

  // Update invitation details, theme, audio settings, custom slug, publish state (auth)
  router.patch('/:slug', auth, async (req, res) => {
    const row = res.locals.invitationRow as InvitationRow;
    const parsed = updateInvitationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid update payload',
        details: parsed.error.flatten(),
      });
      return;
    }

    const input = parsed.data;

    const wantsPublish = input.status === 'published';
    const wantsProTheme =
      input.themeId !== undefined &&
      (PRO_GATING.PRO_THEME_IDS as readonly string[]).includes(input.themeId);

    if (wantsPublish || wantsProTheme) {
      const proActive = await isProActive(db, row);
      if (!proActive) {
        res.status(402).json({
          error: 'Upgrade to Pro ($20/month) to unlock publishing and premium themes.',
          code: 'SUBSCRIPTION_REQUIRED',
        });
        return;
      }
    }

    if (input.slug && input.slug !== row.slug) {
      if (RESERVED_SLUGS.has(input.slug)) {
        res.status(409).json({ error: 'That custom URL slug is reserved' });
        return;
      }
      const existing = await getInvitationRowBySlug(db, input.slug);
      if (existing && existing.id !== row.id) {
        res.status(409).json({ error: 'That custom URL slug is already taken' });
        return;
      }
    }

    if (input.ogCoverSlideId) {
      const slideExists = await db.getSlideById(input.ogCoverSlideId, row.id);
      if (!slideExists) {
        res.status(400).json({ error: 'Specified cover slide does not belong to this invitation' });
        return;
      }
    }

    const fields: UpdateInvitationRowInput = {
      updated_at: new Date().toISOString(),
    };

    if (input.slug !== undefined) fields.slug = input.slug;
    if (input.status !== undefined) fields.status = input.status;
    if (input.partner1Name !== undefined) fields.partner1_name = input.partner1Name;
    if (input.partner2Name !== undefined) fields.partner2_name = input.partner2Name;
    if (input.monogram !== undefined) fields.monogram = input.monogram;
    if (input.hostLine !== undefined) fields.host_line = input.hostLine;
    if (input.tagline !== undefined) fields.tagline = input.tagline;
    if (input.weddingDate !== undefined) fields.wedding_date = input.weddingDate;
    if (input.weddingTime !== undefined) fields.wedding_time = input.weddingTime;
    if (input.timezone !== undefined) fields.timezone = input.timezone;
    if (input.venueName !== undefined) fields.venue_name = input.venueName;
    if (input.venueAddress !== undefined) fields.venue_address = input.venueAddress;
    if (input.venueMapUrl !== undefined) fields.venue_map_url = input.venueMapUrl;
    if (input.schedule !== undefined) fields.schedule_json = JSON.stringify(input.schedule);
    if (input.dressCode !== undefined) fields.dress_code = input.dressCode;
    if (input.rsvpDeadline !== undefined) fields.rsvp_deadline = input.rsvpDeadline;
    if (input.storyNote !== undefined) fields.story_note = input.storyNote;
    if (input.themeId !== undefined) fields.theme_id = input.themeId;
    if (input.slideDurationMs !== undefined) fields.slide_duration_ms = input.slideDurationMs;
    if (input.transitionStyle !== undefined) fields.transition_style = input.transitionStyle;
    if (input.filmGrain !== undefined) fields.film_grain = input.filmGrain ? 1 : 0;
    if (input.lightLeak !== undefined) fields.light_leak = input.lightLeak ? 1 : 0;
    if (input.audioMode !== undefined) fields.audio_mode = input.audioMode;
    if (input.audioPresetId !== undefined) fields.audio_preset_id = input.audioPresetId;
    if (input.audioStartSec !== undefined) fields.audio_start_sec = input.audioStartSec;
    if (input.audioVolume !== undefined) fields.audio_volume = input.audioVolume;
    if (input.ogCoverSlideId !== undefined) fields.og_cover_slide_id = input.ogCoverSlideId;

    try {
      await db.updateInvitation(row.id, fields);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        res.status(409).json({ error: 'This invitation URL is already taken' });
        return;
      }
      throw err;
    }

    const updated = (await getManageInvitationById(db, row.id))!;
    res.json(updated);
  });

  // Atomically reorder slides and update captions/focal points/motion presets (auth)
  router.patch('/:slug/slides/reorder', auth, async (req, res) => {
    const row = res.locals.invitationRow as InvitationRow;
    const parsed = reorderSlidesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid slide reorder payload',
        details: parsed.error.flatten(),
      });
      return;
    }

    const items = parsed.data.slides;
    const existingRows = await db.getSlidesByInvitationId(row.id);
    const existingIds = new Set(existingRows.map((s) => s.id));

    for (const item of items) {
      if (!existingIds.has(item.id)) {
        res.status(404).json({ error: `Slide ${item.id} not found on this invitation` });
        return;
      }
    }

    const now = new Date().toISOString();
    await db.reorderSlides(row.id, items, now);

    const slides = await getSlidesForInvitation(db, row.id);
    const response: UploadSlidesResponse = { slides };
    res.json(response);
  });

  // Delete a slide and its stored image files (auth)
  router.delete('/:slug/slides/:slideId', auth, async (req, res) => {
    const row = res.locals.invitationRow as InvitationRow;
    const slideId = String(req.params.slideId ?? '');

    const now = new Date().toISOString();
    const deletedRow = await db.deleteSlideAndReindex(
      row.id,
      slideId,
      row.og_cover_slide_id,
      now,
    );

    if (!deletedRow) {
      res.status(404).json({ error: 'Slide not found' });
      return;
    }

    await Promise.all([
      media.deleteUrl(deletedRow.image_full_path),
      media.deleteUrl(deletedRow.image_thumb_path),
    ]);

    const slides = await getSlidesForInvitation(db, row.id);
    res.json({ deleted: true, slides });
  });

  // Downloadable RFC 5545 .ics calendar invite
  router.get('/:slug/calendar.ics', async (req, res) => {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    const invitation = await getPublicInvitationBySlug(db, slug);
    if (!invitation) {
      res.status(404).json({ error: 'Invitation not found' });
      return;
    }

    const ics = generateIcs(invitation);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${invitation.slug}-wedding.ics"`);
    res.send(ics);
  });

  return router;
}
