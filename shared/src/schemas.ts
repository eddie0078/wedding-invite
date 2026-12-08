import { z } from 'zod';

export const themeIdSchema = z.enum([
  'ivory-gold',
  'midnight-cinema',
  'botanical-garden',
  'super8-nostalgia',
]);

export const transitionStyleSchema = z.enum([
  'crossfade',
  'dip-to-black',
  'blur-dissolve',
]);

export const audioModeSchema = z.enum(['preset', 'custom', 'none']);

export const audioPresetIdSchema = z.enum([
  'piano-reverie',
  'golden-strings',
  'acoustic-waltz',
  'starlight-harp',
]);

export const motionPresetSchema = z.enum([
  'auto',
  'zoom-in',
  'zoom-out',
  'pan-left',
  'pan-right',
]);

export const invitationStatusSchema = z.enum(['draft', 'published']);

export const rsvpAttendingSchema = z.enum(['yes', 'no', 'maybe']);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Slug must be at least 3 characters')
  .max(64, 'Slug must be at most 64 characters')
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug may only contain lowercase letters, numbers, and single hyphens',
  );

export const scheduleEventSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1, 'Event title is required').max(80),
  time: z.string().trim().max(40).default(''),
  venueName: z.string().trim().max(120).default(''),
  address: z.string().trim().max(240).optional(),
  mapUrl: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const createInvitationSchema = z.object({
  partner1Name: z.string().trim().min(1, 'Partner 1 name is required').max(80),
  partner2Name: z.string().trim().min(1, 'Partner 2 name is required').max(80),
  monogram: z.string().trim().max(16).optional(),
  hostLine: z.string().trim().max(140).optional(),
  tagline: z.string().trim().max(200).optional(),
  weddingDate: z.string().trim().max(40).optional(),
  weddingTime: z.string().trim().max(40).optional(),
  timezone: z.string().trim().max(64).optional(),
  venueName: z.string().trim().max(160).optional(),
  venueAddress: z.string().trim().max(300).optional(),
  venueMapUrl: z.string().trim().max(500).optional(),
  schedule: z.array(scheduleEventSchema).max(6).optional(),
  dressCode: z.string().trim().max(120).optional(),
  rsvpDeadline: z.string().trim().max(60).optional(),
  storyNote: z.string().trim().max(1000).optional(),
  themeId: themeIdSchema.optional(),
  slug: slugSchema.optional(),
});

export const updateInvitationSchema = z.object({
  slug: slugSchema.optional(),
  status: invitationStatusSchema.optional(),
  partner1Name: z.string().trim().min(1).max(80).optional(),
  partner2Name: z.string().trim().min(1).max(80).optional(),
  monogram: z.string().trim().max(16).optional(),
  hostLine: z.string().trim().max(140).optional(),
  tagline: z.string().trim().max(200).optional(),
  weddingDate: z.string().trim().max(40).optional(),
  weddingTime: z.string().trim().max(40).optional(),
  timezone: z.string().trim().max(64).optional(),
  venueName: z.string().trim().max(160).optional(),
  venueAddress: z.string().trim().max(300).optional(),
  venueMapUrl: z.string().trim().max(500).optional(),
  schedule: z.array(scheduleEventSchema).max(6).optional(),
  dressCode: z.string().trim().max(120).optional(),
  rsvpDeadline: z.string().trim().max(60).optional(),
  storyNote: z.string().trim().max(1000).optional(),
  themeId: themeIdSchema.optional(),
  slideDurationMs: z.number().int().min(2000).max(12000).optional(),
  transitionStyle: transitionStyleSchema.optional(),
  filmGrain: z.boolean().optional(),
  lightLeak: z.boolean().optional(),
  audioMode: audioModeSchema.optional(),
  audioPresetId: audioPresetIdSchema.nullable().optional(),
  audioStartSec: z.number().min(0).max(600).optional(),
  audioVolume: z.number().min(0).max(1).optional(),
  ogCoverSlideId: z.string().max(64).nullable().optional(),
});

export const slideUpdateItemSchema = z.object({
  id: z.string().min(1).max(64),
  sortOrder: z.number().int().min(0),
  focalX: z.number().min(0).max(1).optional(),
  focalY: z.number().min(0).max(1).optional(),
  caption: z.string().trim().max(200).optional(),
  dateLabel: z.string().trim().max(60).optional(),
  motionPreset: motionPresetSchema.optional(),
  durationMs: z.number().int().min(2000).max(15000).nullable().optional(),
});

export const reorderSlidesSchema = z.object({
  slides: z.array(slideUpdateItemSchema).min(1).max(30),
});

export const submitRsvpSchema = z.object({
  guestName: z.string().trim().min(1, 'Your name is required').max(120),
  email: z
    .string()
    .trim()
    .max(160)
    .refine((val) => val === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: 'Please enter a valid email address',
    })
    .optional()
    .default(''),
  attending: rsvpAttendingSchema,
  partySize: z.number().int().min(1).max(12).default(1),
  dietaryNotes: z.string().trim().max(300).optional().default(''),
  message: z.string().trim().max(600).optional().default(''),
});

export const createCheckoutSchema = z.object({
  email: z.string().email(),
  billingType: z.enum(['subscription', 'one_time']).default('subscription'),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type UpdateInvitationInput = z.infer<typeof updateInvitationSchema>;
export type SlideUpdateItemInput = z.infer<typeof slideUpdateItemSchema>;
export type ReorderSlidesInput = z.infer<typeof reorderSlidesSchema>;
export type SubmitRsvpInput = z.infer<typeof submitRsvpSchema>;
export type CreateCheckoutInput = z.infer<typeof createCheckoutSchema>;

