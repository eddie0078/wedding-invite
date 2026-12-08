import type { PublicInvitation, ThemeConfig } from '@wedding/shared';
import { getAudioPreset } from '@wedding/shared';

/**
 * Formats a YYYY-MM-DD date string into an editorial display string
 * without local-timezone off-by-one shifts (e.g. "Saturday, October 17, 2026").
 */
export function formatWeddingDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const dt = new Date(Date.UTC(year, month, day, 12, 0, 0));
    if (!Number.isNaN(dt.getTime())) {
      return new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(dt);
    }
  }
  return trimmed;
}

/**
 * Compact uppercase date stamp (e.g. "OCT 17 · 2026").
 */
export function formatShortDateStamp(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const dt = new Date(Date.UTC(year, month, day, 12, 0, 0));
    if (!Number.isNaN(dt.getTime())) {
      const monthStr = new Intl.DateTimeFormat('en-US', {
        month: 'short',
        timeZone: 'UTC',
      })
        .format(dt)
        .toUpperCase();
      return `${monthStr} ${day} · ${year}`;
    }
  }
  return trimmed.toUpperCase();
}

/**
 * Parses weddingDate + optional weddingTime into a target Date timestamp for countdowns.
 */
export function parseWeddingTargetDate(dateStr?: string, timeStr?: string): Date | null {
  if (!dateStr) return null;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!isoMatch) {
    const parsed = new Date(dateStr);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const year = Number(isoMatch[1]);
  const month = Number(isoMatch[2]) - 1;
  const day = Number(isoMatch[3]);

  let hours = 16;
  let minutes = 0;
  if (timeStr) {
    const timeMatch = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(timeStr.trim());
    if (timeMatch) {
      let h = Number(timeMatch[1]);
      const m = timeMatch[2] ? Number(timeMatch[2]) : 0;
      const meridiem = timeMatch[3]?.toLowerCase();
      if (meridiem === 'pm' && h < 12) h += 12;
      if (meridiem === 'am' && h === 12) h = 0;
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        hours = h;
        minutes = m;
      }
    }
  }

  return new Date(year, month, day, hours, minutes, 0);
}

/**
 * Returns couple monogram, falling back to partner initials.
 */
export function getCoupleMonogram(invitation: PublicInvitation): string {
  if (invitation.monogram && invitation.monogram.trim().length > 0) {
    return invitation.monogram.trim();
  }
  const p1 = invitation.partner1Name.trim().charAt(0).toUpperCase() || 'A';
  const p2 = invitation.partner2Name.trim().charAt(0).toUpperCase() || 'B';
  return `${p1} & ${p2}`;
}

/**
 * Resolves the effective audio URL for an invitation.
 */
export function resolveInvitationAudioUrl(invitation: PublicInvitation): string | null {
  if (invitation.audioMode === 'none') return null;
  if (invitation.audioMode === 'custom') {
    return invitation.audioUrl && !invitation.audioUrl.startsWith('/audio/')
      ? invitation.audioUrl
      : null;
  }
  const preset = getAudioPreset(invitation.audioPresetId);
  return preset?.url ?? invitation.audioUrl ?? null;
}

/**
 * Returns the cover slide URL (either ogCoverSlideId or slide 0).
 */
export function getCoverImageUrl(invitation: PublicInvitation): string | null {
  if (!invitation.slides || invitation.slides.length === 0) return null;
  if (invitation.ogCoverSlideId) {
    const found = invitation.slides.find((s) => s.id === invitation.ogCoverSlideId);
    if (found?.imageFullUrl) return found.imageFullUrl;
  }
  return invitation.slides[0]?.imageFullUrl ?? null;
}

/**
 * Builds a Google Maps link for a venue.
 */
export function buildVenueMapsUrl(
  venueName?: string,
  venueAddress?: string,
  venueMapUrl?: string,
): string {
  if (venueMapUrl && venueMapUrl.trim().length > 0) {
    return venueMapUrl.trim();
  }
  const query = [venueName, venueAddress].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || 'Wedding Venue')}`;
}

/**
 * Builds a pre-populated Google Calendar event URL.
 */
export function buildGoogleCalendarUrl(invitation: PublicInvitation): string {
  const title = `${invitation.partner1Name} & ${invitation.partner2Name} — Wedding`;
  const location = [invitation.venueName, invitation.venueAddress].filter(Boolean).join(', ');
  const details = [
    invitation.tagline,
    invitation.dressCode ? `Dress Code: ${invitation.dressCode}` : '',
    invitation.storyNote,
  ]
    .filter(Boolean)
    .join('\n\n');

  const start = parseWeddingTargetDate(invitation.weddingDate, invitation.weddingTime);
  let datesParam = '';
  if (start) {
    const end = new Date(start.getTime() + 5 * 60 * 60 * 1000); // default 5-hour celebration
    const fmt = (d: Date) =>
      d
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}Z$/, 'Z');
    datesParam = `${fmt(start)}/${fmt(end)}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    location,
    details,
  });
  if (datesParam) {
    params.set('dates', datesParam);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Theme-matched editorial ornament divider.
 */
export function ThemeDivider({
  theme,
  className = '',
}: {
  theme: ThemeConfig;
  className?: string;
}) {
  const color = theme.palette.accent;
  const ornament = theme.cardStyle.ornament;

  if (ornament === 'botanical-leaf') {
    return (
      <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
        <span className="h-px w-10 sm:w-14 opacity-45" style={{ backgroundColor: color }} />
        <svg width="26" height="14" viewBox="0 0 26 14" fill="none" style={{ color }}>
          <path
            d="M13 12C13 6.5 8 3 2 2.5C4.5 7.5 8.5 10.5 13 12Z"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M13 12C13 6.5 18 3 24 2.5C21.5 7.5 17.5 10.5 13 12Z"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="13" cy="4" r="1.3" fill="currentColor" />
        </svg>
        <span className="h-px w-10 sm:w-14 opacity-45" style={{ backgroundColor: color }} />
      </div>
    );
  }

  if (ornament === 'cinema-frame') {
    return (
      <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
        <span className="h-px w-12 sm:w-16 opacity-40" style={{ backgroundColor: color }} />
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ color }}>
          <rect
            x="8"
            y="1.5"
            width="9.2"
            height="9.2"
            transform="rotate(45 8 1.5)"
            stroke="currentColor"
            strokeWidth="1"
          />
          <circle cx="8" cy="8" r="1.6" fill="currentColor" />
        </svg>
        <span className="h-px w-12 sm:w-16 opacity-40" style={{ backgroundColor: color }} />
      </div>
    );
  }

  if (ornament === 'super8-border') {
    return (
      <div className={`flex items-center justify-center gap-2.5 ${className}`} aria-hidden="true">
        <span className="h-px w-8 sm:w-12 opacity-45" style={{ backgroundColor: color }} />
        <span className="h-1.5 w-1.5 rounded-full opacity-75" style={{ backgroundColor: color }} />
        <span className="h-px w-4 opacity-50" style={{ backgroundColor: color }} />
        <span className="h-1.5 w-1.5 rounded-full opacity-75" style={{ backgroundColor: color }} />
        <span className="h-px w-8 sm:w-12 opacity-45" style={{ backgroundColor: color }} />
      </div>
    );
  }

  // Default: ivory-gold hairline diamond
  return (
    <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
      <span className="h-px w-12 sm:w-16 opacity-50" style={{ backgroundColor: color }} />
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ color }}>
        <path d="M7 1L13 7L7 13L1 7L7 1Z" stroke="currentColor" strokeWidth="1" />
        <path d="M7 4.2L9.8 7L7 9.8L4.2 7L7 4.2Z" fill="currentColor" />
      </svg>
      <span className="h-px w-12 sm:w-16 opacity-50" style={{ backgroundColor: color }} />
    </div>
  );
}

/**
 * Corner ornaments for formal cards and title screens.
 */
export function ThemeCornerFrames({ theme }: { theme: ThemeConfig }) {
  const color = theme.palette.accent;
  const ornament = theme.cardStyle.ornament;

  const cornerClass = 'pointer-events-none absolute w-6 h-6 sm:w-8 sm:h-8 opacity-65';

  if (ornament === 'cinema-frame' || ornament === 'super8-border') {
    return (
      <>
        <span
          className={`${cornerClass} top-3 left-3 border-t border-l`}
          style={{ borderColor: color }}
        />
        <span
          className={`${cornerClass} top-3 right-3 border-t border-r`}
          style={{ borderColor: color }}
        />
        <span
          className={`${cornerClass} bottom-3 left-3 border-b border-l`}
          style={{ borderColor: color }}
        />
        <span
          className={`${cornerClass} bottom-3 right-3 border-b border-r`}
          style={{ borderColor: color }}
        />
      </>
    );
  }

  // Editorial gold-hairline & botanical inner inset border
  return (
    <div
      className="pointer-events-none absolute inset-2.5 sm:inset-3.5 rounded-sm"
      style={{ border: `1px solid ${theme.palette.border}` }}
      aria-hidden="true"
    />
  );
}

/**
 * Atmospheric overlays (film grain, light leak, vignette, midnight letterbox).
 */
export function ThemeOverlays({
  theme,
  filmGrain,
  lightLeak,
  showLetterbox,
}: {
  theme: ThemeConfig;
  filmGrain: boolean;
  lightLeak: boolean;
  showLetterbox: boolean;
}) {
  return (
    <>
      {filmGrain && <div className="film-grain-overlay absolute inset-0 z-20" aria-hidden="true" />}
      {lightLeak && <div className="light-leak-overlay absolute inset-0 z-20" aria-hidden="true" />}
      {theme.id === 'super8-nostalgia' && (
        <div
          className="pointer-events-none absolute inset-0 z-20"
          style={{
            boxShadow: 'inset 0 0 90px rgba(42, 24, 12, 0.32)',
          }}
          aria-hidden="true"
        />
      )}
      {showLetterbox && theme.id === 'midnight-cinema' && (
        <>
          <div
            className="pointer-events-none hidden sm:block absolute top-0 left-0 right-0 h-7 bg-black/85 z-20"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none hidden sm:block absolute bottom-0 left-0 right-0 h-7 bg-black/85 z-20"
            aria-hidden="true"
          />
        </>
      )}
    </>
  );
}
