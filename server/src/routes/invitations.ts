import { Router, type RequestHandler } from 'express';
import type Database from 'better-sqlite3';
import { nanoid } from 'nanoid';
import {
  createInvitationSchema,
  getTheme,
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
  type SlideRow,
} from '../db.js';
import { generateEditToken, hashEditToken, requireEditAuth } from '../middleware/auth.js';
import { deleteMediaFile } from '../services/imageProcessor.js';
import { generateIcs } from '../services/icsGenerator.js';

const RESERVED_SLUGS = new Set(['check-slug', 'new', 'create', 'admin', 'api', 'media']);
const noopMiddleware: RequestHandler = (_req, _res, next) => next();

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

function generateUniqueSlug(db: Database.Database, partner1: string, partner2: string): string {
  const base = slugifyNames(partner1, partner2);
  if (!RESERVED_SLUGS.has(base) && !getInvitationRowBySlug(db, base)) {
    return base;
  }
  for (let i = 0; i < 10; i++) {
    const suffix = nanoid(4).toLowerCase().replace(/[^a-z0-9]/g, 'x');
    const candidate = `${base.slice(0, 58)}-${suffix}`;
    if (!RESERVED_SLUGS.has(candidate) && !getInvitationRowBySlug(db, candidate)) {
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
  db: Database.Database,
  uploadsDir: string,
  options?: { createLimiter?: RequestHandler },
): Router {
  const router = Router();
  const auth = requireEditAuth(db);
  const createLimiter = options?.createLimiter ?? noopMiddleware;

  // Must be defined before /:slug
  router.get('/check-slug', (req, res) => {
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
    const isTaken = RESERVED_SLUGS.has(normalized) || Boolean(getInvitationRowBySlug(db, normalized));
    const response: SlugAvailabilityResponse = {
      slug: normalized,
      available: !isTaken,
    };
    res.json(response);
  });

  // Create a new wedding invitation
  router.post('/', createLimiter, (req, res) => {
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
      if (RESERVED_SLUGS.has(input.slug) || getInvitationRowBySlug(db, input.slug)) {
        res.status(409).json({ error: 'That custom URL slug is already taken' });
        return;
      }
      slug = input.slug;
    } else {
      slug = generateUniqueSlug(db, input.partner1Name, input.partner2Name);
    }

    const id = nanoid(12);
    const editToken = generateEditToken();
    const editTokenHash = hashEditToken(editToken);
    const theme = getTheme(input.themeId ?? 'ivory-gold');
    const now = new Date().toISOString();
    const monogram = input.monogram ?? deriveMonogram(input.partner1Name, input.partner2Name);

    db.prepare(`
      INSERT INTO invitations (
        id, slug, edit_token_hash, status,
        partner1_name, partner2_name, monogram, host_line, tagline,
        wedding_date, wedding_time, timezone,
        venue_name, venue_address, venue_map_url,
        schedule_json, dress_code, rsvp_deadline, story_note,
        theme_id, slide_duration_ms, transition_style, film_grain, light_leak,
        audio_mode, audio_preset_id, audio_file_path, audio_original_name,
        audio_start_sec, audio_volume, og_cover_slide_id,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, 'draft',
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?,
        ?, 5500, ?, ?, ?,
        'preset', 'piano-reverie', NULL, NULL,
        0, 0.75, NULL,
        ?, ?
      )
    `).run(
      id,
      slug,
      editTokenHash,
      input.partner1Name,
      input.partner2Name,
      monogram,
      input.hostLine ?? 'Together with their families',
      input.tagline ?? 'Invite you to celebrate their wedding',
      input.weddingDate ?? '',
      input.weddingTime ?? '',
      input.timezone ?? 'America/Los_Angeles',
      input.venueName ?? '',
      input.venueAddress ?? '',
      input.venueMapUrl ?? '',
      JSON.stringify(input.schedule ?? []),
      input.dressCode ?? '',
      input.rsvpDeadline ?? '',
      input.storyNote ?? '',
      theme.id,
      theme.defaultTransition,
      theme.defaultFilmGrain ? 1 : 0,
      theme.defaultLightLeak ? 1 : 0,
      now,
      now,
    );

    const invitation = getManageInvitationById(db, id)!;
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
  router.get('/:slug', (req, res) => {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    const invitation = getPublicInvitationBySlug(db, slug);
    if (!invitation) {
      res.status(404).json({ error: 'Invitation not found' });
      return;
    }
    res.json(invitation);
  });

  // Full creator management state + RSVPs (auth)
  router.get('/:slug/manage', auth, (_req, res) => {
    const row = res.locals.invitationRow as InvitationRow;
    const manage = getManageInvitationById(db, row.id);
    if (!manage) {
      res.status(404).json({ error: 'Invitation not found' });
      return;
    }
    res.json(manage);
  });

  // Update invitation details, theme, audio settings, custom slug, publish state (auth)
  router.patch('/:slug', auth, (req, res) => {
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

    if (input.slug && input.slug !== row.slug) {
      if (RESERVED_SLUGS.has(input.slug)) {
        res.status(409).json({ error: 'That custom URL slug is reserved' });
        return;
      }
      const existing = getInvitationRowBySlug(db, input.slug);
      if (existing && existing.id !== row.id) {
        res.status(409).json({ error: 'That custom URL slug is already taken' });
        return;
      }
    }

    if (input.ogCoverSlideId) {
      const slideExists = db
        .prepare('SELECT id FROM slides WHERE id = ? AND invitation_id = ?')
        .get(input.ogCoverSlideId, row.id);
      if (!slideExists) {
        res.status(400).json({ error: 'Specified cover slide does not belong to this invitation' });
        return;
      }
    }

    const updates: string[] = [];
    const values: unknown[] = [];

    const setField = (col: string, val: unknown) => {
      updates.push(`${col} = ?`);
      values.push(val);
    };

    if (input.slug !== undefined) setField('slug', input.slug);
    if (input.status !== undefined) setField('status', input.status);
    if (input.partner1Name !== undefined) setField('partner1_name', input.partner1Name);
    if (input.partner2Name !== undefined) setField('partner2_name', input.partner2Name);
    if (input.monogram !== undefined) setField('monogram', input.monogram);
    if (input.hostLine !== undefined) setField('host_line', input.hostLine);
    if (input.tagline !== undefined) setField('tagline', input.tagline);
    if (input.weddingDate !== undefined) setField('wedding_date', input.weddingDate);
    if (input.weddingTime !== undefined) setField('wedding_time', input.weddingTime);
    if (input.timezone !== undefined) setField('timezone', input.timezone);
    if (input.venueName !== undefined) setField('venue_name', input.venueName);
    if (input.venueAddress !== undefined) setField('venue_address', input.venueAddress);
    if (input.venueMapUrl !== undefined) setField('venue_map_url', input.venueMapUrl);
    if (input.schedule !== undefined) setField('schedule_json', JSON.stringify(input.schedule));
    if (input.dressCode !== undefined) setField('dress_code', input.dressCode);
    if (input.rsvpDeadline !== undefined) setField('rsvp_deadline', input.rsvpDeadline);
    if (input.storyNote !== undefined) setField('story_note', input.storyNote);
    if (input.themeId !== undefined) setField('theme_id', input.themeId);
    if (input.slideDurationMs !== undefined) setField('slide_duration_ms', input.slideDurationMs);
    if (input.transitionStyle !== undefined) setField('transition_style', input.transitionStyle);
    if (input.filmGrain !== undefined) setField('film_grain', input.filmGrain ? 1 : 0);
    if (input.lightLeak !== undefined) setField('light_leak', input.lightLeak ? 1 : 0);
    if (input.audioMode !== undefined) setField('audio_mode', input.audioMode);
    if (input.audioPresetId !== undefined) setField('audio_preset_id', input.audioPresetId);
    if (input.audioStartSec !== undefined) setField('audio_start_sec', input.audioStartSec);
    if (input.audioVolume !== undefined) setField('audio_volume', input.audioVolume);
    if (input.ogCoverSlideId !== undefined) setField('og_cover_slide_id', input.ogCoverSlideId);

    setField('updated_at', new Date().toISOString());
    values.push(row.id);

    db.prepare(`UPDATE invitations SET ${updates.join(', ')} WHERE id = ?`).run(...values);

    const updated = getManageInvitationById(db, row.id)!;
    res.json(updated);
  });

  // Atomically reorder slides and update captions/focal points/motion presets (auth)
  router.patch('/:slug/slides/reorder', auth, (req, res) => {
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
    const existingRows = db
      .prepare('SELECT id FROM slides WHERE invitation_id = ?')
      .all(row.id) as Array<{ id: string }>;
    const existingIds = new Set(existingRows.map((s) => s.id));

    for (const item of items) {
      if (!existingIds.has(item.id)) {
        res.status(404).json({ error: `Slide ${item.id} not found on this invitation` });
        return;
      }
    }

    const now = new Date().toISOString();
    const runReorder = db.transaction(() => {
      for (const item of items) {
        const sets: string[] = ['sort_order = ?'];
        const vals: unknown[] = [item.sortOrder];

        if (item.focalX !== undefined) {
          sets.push('focal_x = ?');
          vals.push(item.focalX);
        }
        if (item.focalY !== undefined) {
          sets.push('focal_y = ?');
          vals.push(item.focalY);
        }
        if (item.caption !== undefined) {
          sets.push('caption = ?');
          vals.push(item.caption);
        }
        if (item.dateLabel !== undefined) {
          sets.push('date_label = ?');
          vals.push(item.dateLabel);
        }
        if (item.motionPreset !== undefined) {
          sets.push('motion_preset = ?');
          vals.push(item.motionPreset);
        }
        if (item.durationMs !== undefined) {
          sets.push('duration_ms = ?');
          vals.push(item.durationMs);
        }

        vals.push(item.id, row.id);
        db.prepare(`UPDATE slides SET ${sets.join(', ')} WHERE id = ? AND invitation_id = ?`).run(
          ...vals,
        );
      }

      db.prepare('UPDATE invitations SET updated_at = ? WHERE id = ?').run(now, row.id);
    });

    runReorder();

    const slides = getSlidesForInvitation(db, row.id);
    const response: UploadSlidesResponse = { slides };
    res.json(response);
  });

  // Delete a slide and its stored image files (auth)
  router.delete('/:slug/slides/:slideId', auth, async (req, res) => {
    const row = res.locals.invitationRow as InvitationRow;
    const slideId = String(req.params.slideId ?? '');

    const slideRow = db
      .prepare('SELECT * FROM slides WHERE id = ? AND invitation_id = ?')
      .get(slideId, row.id) as SlideRow | undefined;

    if (!slideRow) {
      res.status(404).json({ error: 'Slide not found' });
      return;
    }

    const now = new Date().toISOString();
    const deleteTx = db.transaction(() => {
      db.prepare('DELETE FROM slides WHERE id = ? AND invitation_id = ?').run(slideId, row.id);

      const remaining = db
        .prepare('SELECT id FROM slides WHERE invitation_id = ? ORDER BY sort_order ASC, id ASC')
        .all(row.id) as Array<{ id: string }>;

      const updateOrder = db.prepare('UPDATE slides SET sort_order = ? WHERE id = ?');
      remaining.forEach((s, idx) => {
        updateOrder.run(idx, s.id);
      });

      const nextOgCover =
        row.og_cover_slide_id === slideId ? (remaining[0]?.id ?? null) : row.og_cover_slide_id;
      db.prepare('UPDATE invitations SET og_cover_slide_id = ?, updated_at = ? WHERE id = ?').run(
        nextOgCover,
        now,
        row.id,
      );
    });

    deleteTx();

    await Promise.all([
      deleteMediaFile(slideRow.image_full_path, uploadsDir),
      deleteMediaFile(slideRow.image_thumb_path, uploadsDir),
    ]);

    const slides = getSlidesForInvitation(db, row.id);
    res.json({ deleted: true, slides });
  });

  // Downloadable RFC 5545 .ics calendar invite
  router.get('/:slug/calendar.ics', (req, res) => {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    const invitation = getPublicInvitationBySlug(db, slug);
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
