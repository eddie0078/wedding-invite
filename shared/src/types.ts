export type ThemeId =
  | 'ivory-gold'
  | 'midnight-cinema'
  | 'botanical-garden'
  | 'super8-nostalgia';

export type TransitionStyle = 'crossfade' | 'dip-to-black' | 'blur-dissolve';

export type AudioMode = 'preset' | 'custom' | 'none';

export type AudioPresetId =
  | 'piano-reverie'
  | 'golden-strings'
  | 'acoustic-waltz'
  | 'starlight-harp';

export type MotionPreset =
  | 'auto'
  | 'zoom-in'
  | 'zoom-out'
  | 'pan-left'
  | 'pan-right';

export type InvitationStatus = 'draft' | 'published';

export type RsvpAttending = 'yes' | 'no' | 'maybe';

export interface ScheduleEvent {
  id: string;
  title: string;
  time: string;
  venueName: string;
  address?: string;
  mapUrl?: string;
  notes?: string;
}

export interface Slide {
  id: string;
  invitationId: string;
  sortOrder: number;
  imageFullUrl: string;
  imageThumbUrl: string;
  width: number;
  height: number;
  focalX: number;
  focalY: number;
  caption: string;
  dateLabel: string;
  motionPreset: MotionPreset;
  durationMs: number | null;
}

export interface Invitation {
  id: string;
  slug: string;
  status: InvitationStatus;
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
  schedule: ScheduleEvent[];
  dressCode: string;
  rsvpDeadline: string;
  storyNote: string;
  themeId: ThemeId;
  slideDurationMs: number;
  transitionStyle: TransitionStyle;
  filmGrain: boolean;
  lightLeak: boolean;
  audioMode: AudioMode;
  audioPresetId: AudioPresetId | null;
  audioUrl: string | null;
  audioOriginalName: string | null;
  audioStartSec: number;
  audioVolume: number;
  ogCoverSlideId: string | null;
  slides: Slide[];
  createdAt: string;
  updatedAt: string;
}

export type PublicInvitation = Invitation;

export interface Rsvp {
  id: string;
  invitationId: string;
  guestName: string;
  email: string;
  attending: RsvpAttending;
  partySize: number;
  dietaryNotes: string;
  message: string;
  createdAt: string;
}

export interface RsvpSummary {
  totalResponses: number;
  attendingYes: number;
  attendingNo: number;
  attendingMaybe: number;
  totalGuestsAttending: number;
}

export interface ManageInvitation extends Invitation {
  rsvps: Rsvp[];
  rsvpSummary: RsvpSummary;
}

export interface AudioPreset {
  id: AudioPresetId;
  title: string;
  subtitle: string;
  mood: string;
  durationSec: number;
  url: string;
}

export interface ThemePalette {
  bg: string;
  surface: string;
  text: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  border: string;
  scrim: string;
}

export interface ThemeFonts {
  display: string;
  body: string;
  mono?: string;
}

export interface ThemeCardStyle {
  borderStyle: string;
  textureClass: string;
  ornament: 'gold-hairline' | 'cinema-frame' | 'botanical-leaf' | 'super8-border';
}

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  tagline: string;
  description: string;
  isDark: boolean;
  palette: ThemePalette;
  fonts: ThemeFonts;
  defaultTransition: TransitionStyle;
  defaultFilmGrain: boolean;
  defaultLightLeak: boolean;
  cardStyle: ThemeCardStyle;
}

export interface CreateInvitationResponse {
  id: string;
  slug: string;
  editToken: string;
  shareUrl: string;
  editUrl: string;
  invitation: ManageInvitation;
}

export interface UploadSlidesResponse {
  slides: Slide[];
}

export interface UploadAudioResponse {
  audioMode: AudioMode;
  audioUrl: string;
  audioOriginalName: string;
  audioStartSec: number;
}

export interface SlugAvailabilityResponse {
  slug: string;
  available: boolean;
}

export interface SubmitRsvpResponse {
  rsvp: Rsvp;
}

export interface AudioPresetsResponse {
  presets: AudioPreset[];
}

export interface ApiErrorResponse {
  error: string;
  details?: unknown;
}

export type SubscriptionPlanStatus =
  | 'free'
  | 'active'
  | 'past_due'
  | 'canceled'
  | 'expired';

export interface BillingStatusResponse {
  isPro: boolean;
  billingEnabled: boolean;
  status: SubscriptionPlanStatus;
  planName: string;
  priceUsd: number;
  currency: string;
  displayPrice: string;
  currentPeriodEnd: string | null;
  customerEmail: string | null;
  manageUrl: string | null;
}

export interface CreateCheckoutResponse {
  authorizationUrl: string;
  reference: string;
  accessCode?: string;
}

export interface VerifyPaymentResponse {
  verified: boolean;
  billing: BillingStatusResponse;
}

export const PRO_GATING = {
  FREE_MAX_SLIDES: 3,
  PRO_MAX_SLIDES: 20,
  FREE_THEME_IDS: ['ivory-gold', 'botanical-garden'] as ThemeId[],
  PRO_THEME_IDS: ['midnight-cinema', 'super8-nostalgia'] as ThemeId[],
} as const;

