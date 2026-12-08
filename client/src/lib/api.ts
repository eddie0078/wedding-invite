import type {
  AudioPresetsResponse,
  BillingStatusResponse,
  CreateCheckoutInput,
  CreateCheckoutResponse,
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
  VerifyPaymentResponse,
} from '@wedding/shared';

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class PartialSlideUploadError extends Error {
  slides: UploadSlidesResponse['slides'];
  uploadedCount: number;
  failedCount: number;
  failedFiles: string[];
  lastError?: unknown;

  constructor(
    message: string,
    slides: UploadSlidesResponse['slides'],
    uploadedCount: number,
    failedCount: number,
    failedFiles: string[],
    lastError?: unknown,
  ) {
    super(message);
    this.name = 'PartialSlideUploadError';
    this.slides = slides;
    this.uploadedCount = uploadedCount;
    this.failedCount = failedCount;
    this.failedFiles = failedFiles;
    this.lastError = lastError;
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
    const code =
      typeof data === 'object' && data !== null && 'code' in data && typeof data.code === 'string'
        ? data.code
        : undefined;
    throw new ApiError(message, res.status, details, code);
  }

  return data as T;
}

function authHeaders(editToken: string, extra?: Record<string, string>): HeadersInit {
  return {
    'X-Edit-Token': editToken,
    ...extra,
  };
}

const MAX_RAW_IMAGE_BYTES = 1.2 * 1024 * 1024;
const MAX_TRIGGER_DIMENSION = 2200;
const MAX_TARGET_DIMENSION = 2048;
const MAX_SAFE_VERCEL_BYTES = 3.5 * 1024 * 1024;

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

function replaceFileExtension(name: string, ext: string): string {
  const base = name.replace(/\.[^.]+$/, '') || 'photo';
  return `${base}.${ext}`;
}

/**
 * Compresses large or high-resolution photos on the client via <canvas> so
 * uploads stay well within Vercel Serverless Functions' 4.5 MB body limit.
 */
export async function compressImageForUpload(file: File): Promise<File> {
  const isImageByExt = /\.(jpe?g|png|webp|heic|heif|gif|avif)$/i.test(file.name);
  const isImage = file.type.startsWith('image/') || (!file.type && isImageByExt);
  if (typeof document === 'undefined' || !isImage || file.type === 'image/svg+xml') {
    return file;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    let source: CanvasImageSource;
    let width: number;
    let height: number;

    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
      source = bitmap;
      width = bitmap.width;
      height = bitmap.height;
    } else {
      const img = await loadImageElement(file);
      source = img;
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
    }

    if (
      width <= 0 ||
      height <= 0 ||
      (file.size <= MAX_RAW_IMAGE_BYTES &&
        width <= MAX_TRIGGER_DIMENSION &&
        height <= MAX_TRIGGER_DIMENSION)
    ) {
      return file;
    }

    const scale = Math.min(1, MAX_TARGET_DIMENSION / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return file;
    }

    ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

    let blob = await canvasToBlob(canvas, 'image/webp', 0.85);
    if (!blob || blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', 0.85);
    }

    if (blob && blob.size > MAX_SAFE_VERCEL_BYTES) {
      const retryType = blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const smaller = await canvasToBlob(canvas, retryType, 0.72);
      if (smaller && smaller.size < blob.size) {
        blob = smaller;
      }
    }

    if (!blob) {
      return file;
    }

    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], replaceFileExtension(file.name, ext), {
      type: blob.type,
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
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

  /**
   * Compress and upload pre-wedding photos sequentially (one-by-one) so multi-photo
   * drops never exceed Vercel Serverless Functions' 4.5 MB request body limit.
   */
  async uploadSlides(
    slug: string,
    editToken: string,
    files: File[],
  ): Promise<UploadSlidesResponse> {
    if (files.length === 0) {
      return { slides: [] };
    }

    let latestResponse: UploadSlidesResponse | null = null;
    let uploadedCount = 0;
    const failedFiles: string[] = [];
    let lastError: unknown = null;

    for (const file of files) {
      try {
        const prepared = await compressImageForUpload(file);
        const formData = new FormData();
        formData.append('photos', prepared);
        latestResponse = await request<UploadSlidesResponse>(
          `/api/invitations/${encodeURIComponent(slug)}/slides`,
          {
            method: 'POST',
            headers: authHeaders(editToken),
            body: formData,
          },
        );
        uploadedCount += 1;
      } catch (err) {
        lastError = err;
        failedFiles.push(file.name);
        if (
          err instanceof ApiError &&
          (err.status === 401 ||
            err.status === 402 ||
            err.status === 403 ||
            err.status === 404 ||
            err.code === 'SUBSCRIPTION_REQUIRED')
        ) {
          break;
        }
      }
    }

    if (failedFiles.length > 0) {
      const reason = lastError instanceof Error ? lastError.message : 'Upload failed.';
      if (latestResponse && uploadedCount > 0) {
        throw new PartialSlideUploadError(
          `Uploaded ${uploadedCount} photo${uploadedCount === 1 ? '' : 's'}, but ${failedFiles.length} failed (${failedFiles.join(', ')}): ${reason}`,
          latestResponse.slides,
          uploadedCount,
          failedFiles.length,
          failedFiles,
          lastError,
        );
      }
      throw lastError instanceof Error ? lastError : new Error(reason);
    }

    return latestResponse ?? { slides: [] };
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

  /** Fetch current billing & Pro subscription status for an invitation. */
  getBillingStatus(slug: string, editToken: string): Promise<BillingStatusResponse> {
    return request<BillingStatusResponse>(
      `/api/invitations/${encodeURIComponent(slug)}/billing`,
      {
        headers: authHeaders(editToken),
      },
    );
  },

  /** Initialize a Paystack Ghana checkout session ($20/mo subscription or 1-month pass). */
  createBillingCheckout(
    slug: string,
    editToken: string,
    input: CreateCheckoutInput,
  ): Promise<CreateCheckoutResponse> {
    return request<CreateCheckoutResponse>(
      `/api/invitations/${encodeURIComponent(slug)}/billing/checkout`,
      {
        method: 'POST',
        headers: authHeaders(editToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(input),
      },
    );
  },

  /** Verify a Paystack transaction reference after redirect return. */
  verifyBillingPayment(
    slug: string,
    editToken: string,
    reference: string,
  ): Promise<VerifyPaymentResponse> {
    return request<VerifyPaymentResponse>(
      `/api/invitations/${encodeURIComponent(slug)}/billing/verify`,
      {
        method: 'POST',
        headers: authHeaders(editToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reference }),
      },
    );
  },
};
