import type { InvitationRow, RsvpRow, SlideRow, SubscriptionRow } from '../db.js';

export interface CreateInvitationRowInput {
  id: string;
  slug: string;
  editTokenHash: string;
  status: string;
  partner1Name: string;
  partner2Name: string;
  monogram: string;
  hostLine: string;
  tagline: string;
  weddingDate: string;
  weddingTime: string;
  timezone: string;
  venueName: string;
  venueAddress: string;
  venueMapUrl: string;
  scheduleJson: string;
  dressCode: string;
  rsvpDeadline: string;
  storyNote: string;
  themeId: string;
  slideDurationMs: number;
  transitionStyle: string;
  filmGrain: number;
  lightLeak: number;
  audioMode: string;
  audioPresetId: string | null;
  audioFilePath: string | null;
  audioOriginalName: string | null;
  audioStartSec: number;
  audioVolume: number;
  ogCoverSlideId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateInvitationRowInput {
  slug?: string;
  status?: string;
  partner1_name?: string;
  partner2_name?: string;
  monogram?: string;
  host_line?: string;
  tagline?: string;
  wedding_date?: string;
  wedding_time?: string;
  timezone?: string;
  venue_name?: string;
  venue_address?: string;
  venue_map_url?: string;
  schedule_json?: string;
  dress_code?: string;
  rsvp_deadline?: string;
  story_note?: string;
  theme_id?: string;
  slide_duration_ms?: number;
  transition_style?: string;
  film_grain?: number;
  light_leak?: number;
  audio_mode?: string;
  audio_preset_id?: string | null;
  audio_file_path?: string | null;
  audio_original_name?: string | null;
  audio_start_sec?: number;
  audio_volume?: number;
  og_cover_slide_id?: string | null;
  updated_at: string;
}

export interface InsertSlideRowInput {
  id: string;
  invitationId: string;
  sortOrder: number;
  imageFullPath: string;
  imageThumbPath: string;
  width: number;
  height: number;
  focalX: number;
  focalY: number;
  caption: string;
  dateLabel: string;
  motionPreset: string;
  durationMs: number | null;
}

export interface ReorderSlideRowInput {
  id: string;
  sortOrder: number;
  focalX?: number;
  focalY?: number;
  caption?: string;
  dateLabel?: string;
  motionPreset?: string;
  durationMs?: number | null;
}

export interface InsertRsvpRowInput {
  id: string;
  invitationId: string;
  guestName: string;
  email: string;
  attending: string;
  partySize: number;
  dietaryNotes: string;
  message: string;
  createdAt: string;
}

export interface UpsertSubscriptionInput {
  id: string;
  invitationId: string;
  paystackCustomerCode?: string | null;
  paystackSubscriptionCode?: string | null;
  paystackPlanCode?: string | null;
  customerEmail?: string | null;
  lastReference?: string | null;
  status: string;
  currentPeriodEnd?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecordPaymentEventInput {
  reference: string;
  invitationId: string;
  amount: number;
  currency: string;
  channel?: string | null;
  status: string;
  rawJson: string;
  createdAt: string;
}

export interface DbAdapter {
  readonly kind: 'sqlite' | 'postgres';
  init(): Promise<void>;
  ping(): Promise<void>;
  close(): Promise<void>;

  getInvitationBySlug(slug: string): Promise<InvitationRow | undefined>;
  getInvitationById(id: string): Promise<InvitationRow | undefined>;
  createInvitation(data: CreateInvitationRowInput): Promise<void>;
  updateInvitation(id: string, fields: UpdateInvitationRowInput): Promise<void>;

  getSlidesByInvitationId(invitationId: string): Promise<SlideRow[]>;
  getSlideById(slideId: string, invitationId: string): Promise<SlideRow | undefined>;
  countSlides(invitationId: string): Promise<number>;
  getMaxSlideSortOrder(invitationId: string): Promise<number>;
  insertSlidesAndSetOgCover(
    invitationId: string,
    slides: InsertSlideRowInput[],
    ogCoverSlideId: string | null,
    updatedAt: string,
  ): Promise<void>;
  reorderSlides(
    invitationId: string,
    items: ReorderSlideRowInput[],
    updatedAt: string,
  ): Promise<void>;
  deleteSlideAndReindex(
    invitationId: string,
    slideId: string,
    currentOgCoverSlideId: string | null,
    updatedAt: string,
  ): Promise<SlideRow | undefined>;

  getRsvpsByInvitationId(invitationId: string): Promise<RsvpRow[]>;
  countRsvps(invitationId: string): Promise<number>;
  createRsvp(data: InsertRsvpRowInput): Promise<RsvpRow>;

  getSubscriptionByInvitationId(invitationId: string): Promise<SubscriptionRow | undefined>;
  getSubscriptionByCode(subscriptionCode: string): Promise<SubscriptionRow | undefined>;
  upsertSubscription(data: UpsertSubscriptionInput): Promise<SubscriptionRow>;
  recordPaymentEvent(data: RecordPaymentEventInput): Promise<void>;

  seedDemoData(
    invitation: CreateInvitationRowInput,
    slides: InsertSlideRowInput[],
    rsvps: InsertRsvpRowInput[],
  ): Promise<boolean>;
}
