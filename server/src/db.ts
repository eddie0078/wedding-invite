import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { nanoid } from 'nanoid';
import {
  getAudioPreset,
  type AudioMode,
  type AudioPresetId,
  type InvitationStatus,
  type ManageInvitation,
  type MotionPreset,
  type PublicInvitation,
  type Rsvp,
  type RsvpAttending,
  type RsvpSummary,
  type ScheduleEvent,
  type Slide,
  type ThemeId,
  type TransitionStyle,
} from '@wedding/shared';
import { DEMO_ASSETS_DIR } from './config.js';
import { hashEditToken, generateEditToken } from './middleware/auth.js';
import { processImageFile } from './services/imageProcessor.js';

export interface InvitationRow {
  id: string;
  slug: string;
  edit_token_hash: string;
  status: string;
  partner1_name: string;
  partner2_name: string;
  monogram: string;
  host_line: string;
  tagline: string;
  wedding_date: string;
  wedding_time: string;
  timezone: string;
  venue_name: string;
  venue_address: string;
  venue_map_url: string;
  schedule_json: string;
  dress_code: string;
  rsvp_deadline: string;
  story_note: string;
  theme_id: string;
  slide_duration_ms: number;
  transition_style: string;
  film_grain: number;
  light_leak: number;
  audio_mode: string;
  audio_preset_id: string | null;
  audio_file_path: string | null;
  audio_original_name: string | null;
  audio_start_sec: number;
  audio_volume: number;
  og_cover_slide_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface SlideRow {
  id: string;
  invitation_id: string;
  sort_order: number;
  image_full_path: string;
  image_thumb_path: string;
  width: number;
  height: number;
  focal_x: number;
  focal_y: number;
  caption: string;
  date_label: string;
  motion_preset: string;
  duration_ms: number | null;
}

export interface RsvpRow {
  id: string;
  invitation_id: string;
  guest_name: string;
  email: string;
  attending: string;
  party_size: number;
  dietary_notes: string;
  message: string;
  created_at: string;
}

export function initDatabase(dbPath: string): Database.Database {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS invitations (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      edit_token_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      partner1_name TEXT NOT NULL,
      partner2_name TEXT NOT NULL,
      monogram TEXT NOT NULL DEFAULT '',
      host_line TEXT NOT NULL DEFAULT '',
      tagline TEXT NOT NULL DEFAULT '',
      wedding_date TEXT NOT NULL DEFAULT '',
      wedding_time TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',
      venue_name TEXT NOT NULL DEFAULT '',
      venue_address TEXT NOT NULL DEFAULT '',
      venue_map_url TEXT NOT NULL DEFAULT '',
      schedule_json TEXT NOT NULL DEFAULT '[]',
      dress_code TEXT NOT NULL DEFAULT '',
      rsvp_deadline TEXT NOT NULL DEFAULT '',
      story_note TEXT NOT NULL DEFAULT '',
      theme_id TEXT NOT NULL DEFAULT 'ivory-gold',
      slide_duration_ms INTEGER NOT NULL DEFAULT 5500,
      transition_style TEXT NOT NULL DEFAULT 'crossfade',
      film_grain INTEGER NOT NULL DEFAULT 0,
      light_leak INTEGER NOT NULL DEFAULT 0,
      audio_mode TEXT NOT NULL DEFAULT 'preset',
      audio_preset_id TEXT DEFAULT 'piano-reverie',
      audio_file_path TEXT,
      audio_original_name TEXT,
      audio_start_sec REAL NOT NULL DEFAULT 0,
      audio_volume REAL NOT NULL DEFAULT 0.75,
      og_cover_slide_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS slides (
      id TEXT PRIMARY KEY,
      invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      image_full_path TEXT NOT NULL,
      image_thumb_path TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      focal_x REAL NOT NULL DEFAULT 0.5,
      focal_y REAL NOT NULL DEFAULT 0.5,
      caption TEXT NOT NULL DEFAULT '',
      date_label TEXT NOT NULL DEFAULT '',
      motion_preset TEXT NOT NULL DEFAULT 'auto',
      duration_ms INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_slides_invitation_order
      ON slides(invitation_id, sort_order);

    CREATE TABLE IF NOT EXISTS rsvps (
      id TEXT PRIMARY KEY,
      invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
      guest_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      attending TEXT NOT NULL,
      party_size INTEGER NOT NULL DEFAULT 1,
      dietary_notes TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_rsvps_invitation_created
      ON rsvps(invitation_id, created_at DESC);
  `);

  return db;
}

export function mapSlideRow(row: SlideRow): Slide {
  return {
    id: row.id,
    invitationId: row.invitation_id,
    sortOrder: row.sort_order,
    imageFullUrl: `/media/${row.image_full_path}`,
    imageThumbUrl: `/media/${row.image_thumb_path}`,
    width: row.width,
    height: row.height,
    focalX: row.focal_x,
    focalY: row.focal_y,
    caption: row.caption,
    dateLabel: row.date_label,
    motionPreset: row.motion_preset as MotionPreset,
    durationMs: row.duration_ms,
  };
}

export function mapRsvpRow(row: RsvpRow): Rsvp {
  return {
    id: row.id,
    invitationId: row.invitation_id,
    guestName: row.guest_name,
    email: row.email,
    attending: row.attending as RsvpAttending,
    partySize: row.party_size,
    dietaryNotes: row.dietary_notes,
    message: row.message,
    createdAt: row.created_at,
  };
}

export function computeRsvpSummary(rsvps: Rsvp[]): RsvpSummary {
  let attendingYes = 0;
  let attendingNo = 0;
  let attendingMaybe = 0;
  let totalGuestsAttending = 0;

  for (const r of rsvps) {
    if (r.attending === 'yes') {
      attendingYes += 1;
      totalGuestsAttending += r.partySize;
    } else if (r.attending === 'no') {
      attendingNo += 1;
    } else if (r.attending === 'maybe') {
      attendingMaybe += 1;
    }
  }

  return {
    totalResponses: rsvps.length,
    attendingYes,
    attendingNo,
    attendingMaybe,
    totalGuestsAttending,
  };
}

function parseSchedule(json: string): ScheduleEvent[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as ScheduleEvent[]) : [];
  } catch {
    return [];
  }
}

function resolveAudioUrl(row: InvitationRow): string | null {
  if (row.audio_mode === 'custom' && row.audio_file_path) {
    return `/media/${row.audio_file_path}`;
  }
  if (row.audio_mode === 'preset' && row.audio_preset_id) {
    return getAudioPreset(row.audio_preset_id)?.url ?? null;
  }
  return null;
}

export function mapPublicInvitation(row: InvitationRow, slides: Slide[]): PublicInvitation {
  return {
    id: row.id,
    slug: row.slug,
    status: row.status as InvitationStatus,
    partner1Name: row.partner1_name,
    partner2Name: row.partner2_name,
    monogram: row.monogram,
    hostLine: row.host_line,
    tagline: row.tagline,
    weddingDate: row.wedding_date,
    weddingTime: row.wedding_time,
    timezone: row.timezone,
    venueName: row.venue_name,
    venueAddress: row.venue_address,
    venueMapUrl: row.venue_map_url,
    schedule: parseSchedule(row.schedule_json),
    dressCode: row.dress_code,
    rsvpDeadline: row.rsvp_deadline,
    storyNote: row.story_note,
    themeId: row.theme_id as ThemeId,
    slideDurationMs: row.slide_duration_ms,
    transitionStyle: row.transition_style as TransitionStyle,
    filmGrain: Boolean(row.film_grain),
    lightLeak: Boolean(row.light_leak),
    audioMode: row.audio_mode as AudioMode,
    audioPresetId: (row.audio_preset_id as AudioPresetId | null) ?? null,
    audioUrl: resolveAudioUrl(row),
    audioOriginalName: row.audio_original_name,
    audioStartSec: row.audio_start_sec,
    audioVolume: row.audio_volume,
    ogCoverSlideId: row.og_cover_slide_id,
    slides,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getInvitationRowBySlug(
  db: Database.Database,
  slug: string,
): InvitationRow | undefined {
  return db
    .prepare('SELECT * FROM invitations WHERE slug = ?')
    .get(slug) as InvitationRow | undefined;
}

export function getInvitationRowById(
  db: Database.Database,
  id: string,
): InvitationRow | undefined {
  return db
    .prepare('SELECT * FROM invitations WHERE id = ?')
    .get(id) as InvitationRow | undefined;
}

export function getSlidesForInvitation(db: Database.Database, invitationId: string): Slide[] {
  const rows = db
    .prepare('SELECT * FROM slides WHERE invitation_id = ? ORDER BY sort_order ASC, id ASC')
    .all(invitationId) as SlideRow[];
  return rows.map(mapSlideRow);
}

export function getRsvpsForInvitation(db: Database.Database, invitationId: string): Rsvp[] {
  const rows = db
    .prepare('SELECT * FROM rsvps WHERE invitation_id = ? ORDER BY created_at DESC')
    .all(invitationId) as RsvpRow[];
  return rows.map(mapRsvpRow);
}

export function getPublicInvitationBySlug(
  db: Database.Database,
  slug: string,
): PublicInvitation | null {
  const row = getInvitationRowBySlug(db, slug);
  if (!row) return null;
  const slides = getSlidesForInvitation(db, row.id);
  return mapPublicInvitation(row, slides);
}

export function getManageInvitationById(
  db: Database.Database,
  id: string,
): ManageInvitation | null {
  const row = getInvitationRowById(db, id);
  if (!row) return null;
  const slides = getSlidesForInvitation(db, row.id);
  const rsvps = getRsvpsForInvitation(db, row.id);
  return {
    ...mapPublicInvitation(row, slides),
    rsvps,
    rsvpSummary: computeRsvpSummary(rsvps),
  };
}

function getFutureSaturdayDate(monthsAhead: number): Date {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() + monthsAhead);
  const dayOfWeek = d.getUTCDay();
  const daysUntilSaturday = (6 - dayOfWeek + 7) % 7;
  d.setUTCDate(d.getUTCDate() + daysUntilSaturday);
  return d;
}

function formatDateIso(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const DEMO_SLIDE_SPECS: Array<{
  filename: string;
  caption: string;
  dateLabel: string;
  focalX: number;
  focalY: number;
  motionPreset: MotionPreset;
}> = [
  {
    filename: '01-golden-hour.jpg',
    caption: 'Where golden light met the beginning of forever.',
    dateLabel: 'Autumn 2021 · Big Sur',
    focalX: 0.5,
    focalY: 0.42,
    motionPreset: 'zoom-in',
  },
  {
    filename: '02-vineyard-walk.jpg',
    caption: 'Quiet afternoons wandering through sunlit hills.',
    dateLabel: 'Spring 2023 · Napa Valley',
    focalX: 0.5,
    focalY: 0.35,
    motionPreset: 'pan-right',
  },
  {
    filename: '03-candlelit-terrace.jpg',
    caption: 'Toasts beneath lantern-lit summer skies.',
    dateLabel: 'Summer 2024 · Lake Como',
    focalX: 0.5,
    focalY: 0.45,
    motionPreset: 'zoom-out',
  },
  {
    filename: '04-coastal-sunset.jpg',
    caption: 'The evening you asked, and the ocean kept our secret.',
    dateLabel: 'October 2025 · Carmel',
    focalX: 0.5,
    focalY: 0.38,
    motionPreset: 'pan-left',
  },
  {
    filename: '05-garden-dance.jpg',
    caption: 'Save the date — our next chapter begins with you.',
    dateLabel: 'Forever Starts Soon',
    focalX: 0.5,
    focalY: 0.45,
    motionPreset: 'zoom-in',
  },
];

export async function seedDemoInvitation(
  db: Database.Database,
  uploadsDir: string,
): Promise<void> {
  const demoSlug = 'demo-elena-marcus';
  const existing = getInvitationRowBySlug(db, demoSlug);
  if (existing) {
    return;
  }

  const demoId = 'demo_elena_marcus_01';
  const now = new Date().toISOString();
  const weddingDateObj = getFutureSaturdayDate(6);
  const weddingDate = formatDateIso(weddingDateObj);
  const rsvpDeadlineObj = new Date(weddingDateObj.getTime() - 35 * 24 * 60 * 60 * 1000);
  const rsvpDeadline = formatDateIso(rsvpDeadlineObj);

  const schedule: ScheduleEvent[] = [
    {
      id: 'evt-ceremony',
      title: 'Ceremony',
      time: '4:30 PM',
      venueName: 'The Olive Grove Terrace',
      address: '2480 Silverado Trail, Napa, CA 94558',
      notes: 'Doors open at 4:00 PM for welcome refreshments.',
    },
    {
      id: 'evt-cocktail',
      title: 'Cocktail Hour',
      time: '5:30 PM',
      venueName: 'Sunset Courtyard',
      address: '2480 Silverado Trail, Napa, CA 94558',
      notes: 'Signature cocktails, seasonal canapés, and live string quartet.',
    },
    {
      id: 'evt-reception',
      title: 'Dinner & Dancing',
      time: '7:00 PM',
      venueName: 'Candlelit Conservatory',
      address: '2480 Silverado Trail, Napa, CA 94558',
      notes: 'Three-course vineyard dinner followed by dancing under the stars.',
    },
  ];

  // Process demo photos through sharp into uploadsDir/<demoId>/
  const processedSlides: Array<{
    id: string;
    sortOrder: number;
    imageFullPath: string;
    imageThumbPath: string;
    width: number;
    height: number;
    focalX: number;
    focalY: number;
    caption: string;
    dateLabel: string;
    motionPreset: MotionPreset;
  }> = [];

  for (let i = 0; i < DEMO_SLIDE_SPECS.length; i++) {
    const spec = DEMO_SLIDE_SPECS[i];
    const srcPath = path.join(DEMO_ASSETS_DIR, spec.filename);
    if (!fs.existsSync(srcPath)) continue;
    const processed = await processImageFile(srcPath, demoId, uploadsDir);
    processedSlides.push({
      id: `demo_slide_${i + 1}`,
      sortOrder: i,
      imageFullPath: processed.imageFullPath,
      imageThumbPath: processed.imageThumbPath,
      width: processed.width,
      height: processed.height,
      focalX: spec.focalX,
      focalY: spec.focalY,
      caption: spec.caption,
      dateLabel: spec.dateLabel,
      motionPreset: spec.motionPreset,
    });
  }

  const ogCoverSlideId = processedSlides[0]?.id ?? null;
  const demoTokenHash = hashEditToken(generateEditToken());

  const insertAll = db.transaction(() => {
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
        ?, ?, ?, 'published',
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?,
        'ivory-gold', 5500, 'crossfade', 0, 0,
        'preset', 'piano-reverie', NULL, NULL,
        0, 0.75, ?,
        ?, ?
      )
    `).run(
      demoId,
      demoSlug,
      demoTokenHash,
      'Elena',
      'Marcus',
      'E & M',
      'Together with their families',
      'Invite you to celebrate the beginning of their forever',
      weddingDate,
      '16:30',
      'America/Los_Angeles',
      'Villa del Sol Estate',
      '2480 Silverado Trail, Napa, CA 94558',
      'https://maps.google.com/?q=2480+Silverado+Trail+Napa+CA+94558',
      JSON.stringify(schedule),
      'Black-Tie Optional · Champagne & Earth Tones Welcome',
      rsvpDeadline,
      'Five years ago we met on a rainy autumn evening in San Francisco over two coffees and a shared umbrella. From coastal road trips to quiet Sunday mornings, every chapter has led us here — and we cannot wait to celebrate with the people we love most.',
      ogCoverSlideId,
      now,
      now,
    );

    const insertSlide = db.prepare(`
      INSERT INTO slides (
        id, invitation_id, sort_order,
        image_full_path, image_thumb_path, width, height,
        focal_x, focal_y, caption, date_label, motion_preset, duration_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    `);

    for (const s of processedSlides) {
      insertSlide.run(
        s.id,
        demoId,
        s.sortOrder,
        s.imageFullPath,
        s.imageThumbPath,
        s.width,
        s.height,
        s.focalX,
        s.focalY,
        s.caption,
        s.dateLabel,
        s.motionPreset,
      );
    }

    const insertRsvp = db.prepare(`
      INSERT INTO rsvps (
        id, invitation_id, guest_name, email, attending, party_size, dietary_notes, message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const sampleRsvps = [
      {
        guestName: 'Clara & Julian Vance',
        email: 'clara.vance@example.com',
        attending: 'yes',
        partySize: 2,
        dietaryNotes: 'One vegetarian entrée, please.',
        message: 'We are counting down the days! That Big Sur photo brought tears to our eyes.',
      },
      {
        guestName: 'Sofia Chen',
        email: 'sofia.chen@example.com',
        attending: 'yes',
        partySize: 1,
        dietaryNotes: 'Gluten-free',
        message: 'So honored to celebrate you two in Napa!',
      },
      {
        guestName: 'Daniel Okafor',
        email: 'daniel.okafor@example.com',
        attending: 'maybe',
        partySize: 2,
        dietaryNotes: '',
        message: 'Checking flight schedules from London — hoping so much to make it!',
      },
    ];

    for (const r of sampleRsvps) {
      insertRsvp.run(
        nanoid(12),
        demoId,
        r.guestName,
        r.email,
        r.attending,
        r.partySize,
        r.dietaryNotes,
        r.message,
        now,
      );
    }
  });

  insertAll();
}
