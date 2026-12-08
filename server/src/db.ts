import fs from 'node:fs';
import path from 'node:path';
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
import type {
  CreateInvitationRowInput,
  DbAdapter,
  InsertRsvpRowInput,
  InsertSlideRowInput,
} from './storage/dbAdapter.js';
import { normalizeMediaUrl, type MediaAdapter } from './storage/mediaAdapter.js';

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

export interface SubscriptionRow {
  id: string;
  invitation_id: string;
  paystack_customer_code: string | null;
  paystack_subscription_code: string | null;
  paystack_plan_code: string | null;
  customer_email: string | null;
  last_reference: string | null;
  status: string;
  current_period_end: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentEventRow {
  reference: string;
  invitation_id: string;
  amount: number;
  currency: string;
  channel: string | null;
  status: string;
  raw_json: string;
  created_at: string;
}

export function mapSlideRow(row: SlideRow): Slide {
  return {
    id: row.id,
    invitationId: row.invitation_id,
    sortOrder: row.sort_order,
    imageFullUrl: normalizeMediaUrl(row.image_full_path),
    imageThumbUrl: normalizeMediaUrl(row.image_thumb_path),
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
    return normalizeMediaUrl(row.audio_file_path);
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

export async function getInvitationRowBySlug(
  db: DbAdapter,
  slug: string,
): Promise<InvitationRow | undefined> {
  return db.getInvitationBySlug(slug);
}

export async function getInvitationRowById(
  db: DbAdapter,
  id: string,
): Promise<InvitationRow | undefined> {
  return db.getInvitationById(id);
}

export async function getSlidesForInvitation(db: DbAdapter, invitationId: string): Promise<Slide[]> {
  const rows = await db.getSlidesByInvitationId(invitationId);
  return rows.map(mapSlideRow);
}

export async function getRsvpsForInvitation(db: DbAdapter, invitationId: string): Promise<Rsvp[]> {
  const rows = await db.getRsvpsByInvitationId(invitationId);
  return rows.map(mapRsvpRow);
}

export async function getPublicInvitationBySlug(
  db: DbAdapter,
  slug: string,
): Promise<PublicInvitation | null> {
  const row = await getInvitationRowBySlug(db, slug);
  if (!row) return null;
  const slides = await getSlidesForInvitation(db, row.id);
  return mapPublicInvitation(row, slides);
}

export async function getManageInvitationById(
  db: DbAdapter,
  id: string,
): Promise<ManageInvitation | null> {
  const row = await getInvitationRowById(db, id);
  if (!row) return null;
  const [slides, rsvps] = await Promise.all([
    getSlidesForInvitation(db, row.id),
    getRsvpsForInvitation(db, row.id),
  ]);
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

function resolveDemoAssetsDir(): string | null {
  const candidates = [
    DEMO_ASSETS_DIR,
    path.join(process.cwd(), 'server', 'assets', 'demo'),
    path.join(process.cwd(), 'assets', 'demo'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }
  return null;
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
  db: DbAdapter,
  media: MediaAdapter,
): Promise<void> {
  await db.init();

  const demoSlug = 'demo-elena-marcus';
  const existing = await getInvitationRowBySlug(db, demoSlug);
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

  // Process demo photos through sharp into the configured MediaAdapter (local disk or Vercel Blob)
  const demoDir = resolveDemoAssetsDir();
  const processedSlides: InsertSlideRowInput[] = [];

  if (demoDir) {
    for (let i = 0; i < DEMO_SLIDE_SPECS.length; i++) {
      const spec = DEMO_SLIDE_SPECS[i];
      const srcPath = path.join(demoDir, spec.filename);
      if (!fs.existsSync(srcPath)) continue;
      const processed = await processImageFile(srcPath, demoId, media);
      processedSlides.push({
        id: `demo_slide_${i + 1}`,
        invitationId: demoId,
        sortOrder: i,
        imageFullPath: processed.imageFullUrl,
        imageThumbPath: processed.imageThumbUrl,
        width: processed.width,
        height: processed.height,
        focalX: spec.focalX,
        focalY: spec.focalY,
        caption: spec.caption,
        dateLabel: spec.dateLabel,
        motionPreset: spec.motionPreset,
        durationMs: null,
      });
    }
  }

  const ogCoverSlideId = processedSlides[0]?.id ?? null;
  const demoTokenHash = hashEditToken(generateEditToken());

  const invitationInput: CreateInvitationRowInput = {
    id: demoId,
    slug: demoSlug,
    editTokenHash: demoTokenHash,
    status: 'published',
    partner1Name: 'Elena',
    partner2Name: 'Marcus',
    monogram: 'E & M',
    hostLine: 'Together with their families',
    tagline: 'Invite you to celebrate the beginning of their forever',
    weddingDate,
    weddingTime: '16:30',
    timezone: 'America/Los_Angeles',
    venueName: 'Villa del Sol Estate',
    venueAddress: '2480 Silverado Trail, Napa, CA 94558',
    venueMapUrl: 'https://maps.google.com/?q=2480+Silverado+Trail+Napa+CA+94558',
    scheduleJson: JSON.stringify(schedule),
    dressCode: 'Black-Tie Optional · Champagne & Earth Tones Welcome',
    rsvpDeadline,
    storyNote:
      'Five years ago we met on a rainy autumn evening in San Francisco over two coffees and a shared umbrella. From coastal road trips to quiet Sunday mornings, every chapter has led us here — and we cannot wait to celebrate with the people we love most.',
    themeId: 'ivory-gold',
    slideDurationMs: 5500,
    transitionStyle: 'crossfade',
    filmGrain: 0,
    lightLeak: 0,
    audioMode: 'preset',
    audioPresetId: 'piano-reverie',
    audioFilePath: null,
    audioOriginalName: null,
    audioStartSec: 0,
    audioVolume: 0.75,
    ogCoverSlideId,
    createdAt: now,
    updatedAt: now,
  };

  const sampleRsvps: InsertRsvpRowInput[] = [
    {
      id: nanoid(12),
      invitationId: demoId,
      guestName: 'Clara & Julian Vance',
      email: 'clara.vance@example.com',
      attending: 'yes',
      partySize: 2,
      dietaryNotes: 'One vegetarian entrée, please.',
      message: 'We are counting down the days! That Big Sur photo brought tears to our eyes.',
      createdAt: now,
    },
    {
      id: nanoid(12),
      invitationId: demoId,
      guestName: 'Sofia Chen',
      email: 'sofia.chen@example.com',
      attending: 'yes',
      partySize: 1,
      dietaryNotes: 'Gluten-free',
      message: 'So honored to celebrate you two in Napa!',
      createdAt: now,
    },
    {
      id: nanoid(12),
      invitationId: demoId,
      guestName: 'Daniel Okafor',
      email: 'daniel.okafor@example.com',
      attending: 'maybe',
      partySize: 2,
      dietaryNotes: '',
      message: 'Checking flight schedules from London — hoping so much to make it!',
      createdAt: now,
    },
  ];

  await db.seedDemoData(invitationInput, processedSlides, sampleRsvps);
}
