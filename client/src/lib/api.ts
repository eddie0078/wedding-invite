import type {
  AudioPresetsResponse,
  CreateInvitationInput,
  CreateInvitationResponse,
  ManageInvitation,
  PublicInvitation,
  ReorderSlidesInput,
  SlugAvailabilityResponse,
  SubmitRsvpInput,
  SubmitRsvpResponse,
  UpdateInvitationInput,
  UploadAudioResponse,
  UploadSlidesResponse,
} from '@wedding/shared';

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, init);
  const contentType = res.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : await res.text().catch(() => '');

  if (!res.ok) {
    const message =
      (typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string'
        ? data.error
        : null) ?? `Request failed (${res.status})`;
    const details =
      typeof data === 'object' && data !== null && 'details' in data ? data.details : undefined;
    throw new ApiError(message, res.status, details);
  }

  return data as T;
}

function authHeaders(editToken: string, extra?: Record<string, string>): HeadersInit {
  return {
    'X-Edit-Token': editToken,
    ...extra,
  };
}

export const api = {
  /** Create a new wedding invitation draft. Returns slug + secret editToken. */
  createInvitation(input: CreateInvitationInput): Promise<CreateInvitationResponse> {
    return request<CreateInvitationResponse>('/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Fetch public guest invitation payload (no edit token or RSVP PII). */
  getPublicInvitation(slug: string): Promise<PublicInvitation> {
    return request<PublicInvitation>(`/api/invitations/${encodeURIComponent(slug)}`);
  },

  /** Check whether a custom URL slug is available. */
  checkSlugAvailability(slug: string): Promise<SlugAvailabilityResponse> {
    return request<SlugAvailabilityResponse>(
      `/api/invitations/check-slug?slug=${encodeURIComponent(slug)}`,
    );
  },

  /** Fetch full creator management state including RSVPs and summary. */
  getManageInvitation(slug: string, editToken: string): Promise<ManageInvitation> {
    return request<ManageInvitation>(`/api/invitations/${encodeURIComponent(slug)}/manage`, {
      headers: authHeaders(editToken),
    });
  },

  /** Update invitation details, theme, audio settings, custom slug, or publish status. */
  updateInvitation(
    slug: string,
    editToken: string,
    input: UpdateInvitationInput,
  ): Promise<ManageInvitation> {
    return request<ManageInvitation>(`/api/invitations/${encodeURIComponent(slug)}`, {
      method: 'PATCH',
      headers: authHeaders(editToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(input),
    });
  },

  /** Batch upload pre-wedding photos (multipart FormData field "photos"). */
  uploadSlides(
    slug: string,
    editToken: string,
    files: File[],
  ): Promise<UploadSlidesResponse> {
    const formData = new FormData();
    for (const file of files) {
      formData.append('photos', file);
    }
    return request<UploadSlidesResponse>(`/api/invitations/${encodeURIComponent(slug)}/slides`, {
      method: 'POST',
      headers: authHeaders(editToken),
      body: formData,
    });
  },

  /** Atomically reorder slides and update captions, date labels, focal points, and motion presets. */
  reorderSlides(
    slug: string,
    editToken: string,
    input: ReorderSlidesInput,
  ): Promise<UploadSlidesResponse> {
    return request<UploadSlidesResponse>(
      `/api/invitations/${encodeURIComponent(slug)}/slides/reorder`,
      {
        method: 'PATCH',
        headers: authHeaders(editToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(input),
      },
    );
  },

  /** Delete a slide and its stored image files. */
  deleteSlide(
    slug: string,
    editToken: string,
    slideId: string,
  ): Promise<{ deleted: true; slides: PublicInvitation['slides'] }> {
    return request<{ deleted: true; slides: PublicInvitation['slides'] }>(
      `/api/invitations/${encodeURIComponent(slug)}/slides/${encodeURIComponent(slideId)}`,
      {
        method: 'DELETE',
        headers: authHeaders(editToken),
      },
    );
  },

  /** Upload a custom soundtrack file (MP3/M4A/WAV/OGG, field "audio"). */
  uploadAudio(
    slug: string,
    editToken: string,
    file: File,
  ): Promise<UploadAudioResponse> {
    const formData = new FormData();
    formData.append('audio', file);
    return request<UploadAudioResponse>(`/api/invitations/${encodeURIComponent(slug)}/audio`, {
      method: 'POST',
      headers: authHeaders(editToken),
      body: formData,
    });
  },

  /** Remove the custom soundtrack file. */
  deleteAudio(
    slug: string,
    editToken: string,
  ): Promise<{ deleted: true; audioMode: PublicInvitation['audioMode'] }> {
    return request<{ deleted: true; audioMode: PublicInvitation['audioMode'] }>(
      `/api/invitations/${encodeURIComponent(slug)}/audio`,
      {
        method: 'DELETE',
        headers: authHeaders(editToken),
      },
    );
  },

  /** List built-in curated romantic audio presets. */
  getAudioPresets(): Promise<AudioPresetsResponse> {
    return request<AudioPresetsResponse>('/api/audio/presets');
  },

  /** Public guest RSVP submission. */
  submitRsvp(slug: string, input: SubmitRsvpInput): Promise<SubmitRsvpResponse> {
    return request<SubmitRsvpResponse>(`/api/invitations/${encodeURIComponent(slug)}/rsvps`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** URL for downloading the .ics calendar invite. */
  getCalendarIcsUrl(slug: string): string {
    return `/api/invitations/${encodeURIComponent(slug)}/calendar.ics`;
  },
};
