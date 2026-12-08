import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Heart,
  MapPin,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { PublicInvitation, ThemeConfig } from '@wedding/shared';
import { api } from '../../lib/api';
import {
  buildGoogleCalendarUrl,
  buildVenueMapsUrl,
  formatWeddingDate,
  getCoupleMonogram,
  parseWeddingTargetDate,
  ThemeCornerFrames,
  ThemeDivider,
} from './ThemeOrnaments';

export interface InvitationFinaleProps {
  invitation: PublicInvitation;
  theme: ThemeConfig;
  isMuted: boolean;
  hasAudio: boolean;
  previewMode?: boolean;
  onToggleMute: () => void;
  onReplay: () => void;
  onOpenRsvp: () => void;
}

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
  isToday: boolean;
}

function computeCountdown(target: Date | null): CountdownParts | null {
  if (!target) return null;
  const diff = target.getTime() - Date.now();
  if (diff <= 0) {
    const isToday = Math.abs(diff) < 24 * 60 * 60 * 1000;
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true, isToday };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, isPast: false, isToday: false };
}

export function InvitationFinale({
  invitation,
  theme,
  isMuted,
  hasAudio,
  previewMode = false,
  onToggleMute,
  onReplay,
  onOpenRsvp,
}: InvitationFinaleProps) {
  const prefersReducedMotion = useReducedMotion();
  const [copiedAddress, setCopiedAddress] = useState(false);

  const targetDate = useMemo(
    () => parseWeddingTargetDate(invitation.weddingDate, invitation.weddingTime),
    [invitation.weddingDate, invitation.weddingTime],
  );
  const [countdown, setCountdown] = useState<CountdownParts | null>(() =>
    computeCountdown(targetDate),
  );

  useEffect(() => {
    setCountdown(computeCountdown(targetDate));
    if (!targetDate) return;
    const id = window.setInterval(() => {
      setCountdown(computeCountdown(targetDate));
    }, 1000);
    return () => window.clearInterval(id);
  }, [targetDate]);

  const monogram = getCoupleMonogram(invitation);
  const formattedDate = formatWeddingDate(invitation.weddingDate);
  const mapsUrl = buildVenueMapsUrl(
    invitation.venueName,
    invitation.venueAddress,
    invitation.venueMapUrl,
  );
  const googleCalUrl = useMemo(() => buildGoogleCalendarUrl(invitation), [invitation]);
  const icsUrl = api.getCalendarIcsUrl(invitation.slug);

  const handleCopyAddress = async () => {
    const text = [invitation.venueName, invitation.venueAddress].filter(Boolean).join(', ');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAddress(true);
      window.setTimeout(() => setCopiedAddress(false), 2200);
    } catch {
      // Fallback copy via temporary input
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedAddress(true);
        window.setTimeout(() => setCopiedAddress(false), 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <motion.div
      key="act-3-finale"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
      className={`absolute inset-0 z-20 overflow-y-auto ${theme.cardStyle.textureClass}`}
      style={{
        backgroundColor: theme.palette.bg,
        color: theme.palette.text,
        fontFamily: theme.fonts.body,
      }}
    >
      {/* Sticky Top Utility Bar: Replay Movie + Persistent Audio Toggle */}
      <div
        className="sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6 py-3 backdrop-blur-md border-b"
        style={{
          backgroundColor: theme.isDark ? 'rgba(13,13,16,0.78)' : 'rgba(250,247,242,0.82)',
          borderColor: theme.palette.border,
          paddingTop: previewMode ? '0.6rem' : 'calc(0.65rem + var(--safe-top))',
        }}
      >
        <button
          type="button"
          onClick={onReplay}
          className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11px] uppercase tracking-[0.16em] transition-opacity hover:opacity-80 cursor-pointer"
          style={{
            borderColor: theme.palette.border,
            color: theme.palette.text,
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" style={{ color: theme.palette.accent }} />
          <span>Replay Movie</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenRsvp}
            className="rounded-full px-4 py-1.5 text-[11px] uppercase tracking-[0.18em] font-medium transition-opacity hover:opacity-90 cursor-pointer"
            style={{
              backgroundColor: theme.palette.accent,
              color: theme.isDark ? '#0D0D10' : '#FFFFFF',
            }}
          >
            RSVP
          </button>

          {hasAudio && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute music' : 'Mute music'}
              className="flex h-8 w-8 items-center justify-center rounded-full border transition-opacity hover:opacity-80 cursor-pointer"
              style={{
                borderColor: theme.palette.border,
                color: theme.palette.text,
              }}
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Main Formal Invitation Card Container */}
      <div
        className={`mx-auto w-full max-w-2xl ${
          previewMode ? 'px-3 py-5' : 'px-4 sm:px-6 py-8 sm:py-14'
        }`}
        style={{ paddingBottom: previewMode ? '2rem' : 'calc(3rem + var(--safe-bottom))' }}
      >
        <motion.article
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="relative rounded-sm shadow-[0_24px_70px_rgba(0,0,0,0.12)] overflow-hidden"
          style={{
            backgroundColor: theme.palette.surface,
            border: theme.cardStyle.borderStyle,
          }}
        >
          <ThemeCornerFrames theme={theme} />

          <div className={`relative z-10 flex flex-col items-center text-center ${previewMode ? 'px-5 py-8 gap-6' : 'px-6 sm:px-14 py-12 sm:py-16 gap-8'}`}>
            {/* 1. Embossed Monogram Medallion */}
            <div
              className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full border"
              style={{
                borderColor: theme.palette.accent,
                backgroundColor: theme.palette.accentSoft,
              }}
            >
              <span
                className="text-xl sm:text-2xl tracking-widest"
                style={{ fontFamily: theme.fonts.display, color: theme.palette.accent }}
              >
                {monogram}
              </span>
            </div>

            {/* 2. Formal Invitation Wording */}
            <div className="space-y-2.5 max-w-md">
              <p
                className="text-[11px] sm:text-xs uppercase tracking-[0.28em]"
                style={{
                  color: theme.palette.textMuted,
                  fontFamily: theme.fonts.mono ?? theme.fonts.body,
                }}
              >
                {invitation.hostLine || 'Together with their families'}
              </p>
              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: theme.palette.textMuted }}>
                cordially invite you to celebrate the marriage of
              </p>
            </div>

            {/* 3. Couple Names */}
            <div className="space-y-2">
              <h1
                className={`${
                  previewMode ? 'text-4xl' : 'text-4xl sm:text-6xl'
                } font-normal leading-[1.08] tracking-wide`}
                style={{ fontFamily: theme.fonts.display }}
              >
                <span className="block sm:inline">{invitation.partner1Name}</span>
                <span
                  className="block sm:inline sm:mx-3 my-0.5 sm:my-0 italic font-light text-[0.78em]"
                  style={{ color: theme.palette.accent }}
                >
                  &amp;
                </span>
                <span className="block sm:inline">{invitation.partner2Name}</span>
              </h1>
              {invitation.tagline && (
                <p
                  className="pt-1 text-base sm:text-lg italic font-light max-w-md mx-auto"
                  style={{ fontFamily: theme.fonts.display, color: theme.palette.textMuted }}
                >
                  &ldquo;{invitation.tagline}&rdquo;
                </p>
              )}
            </div>

            <ThemeDivider theme={theme} />

            {/* 4. Wedding Date, Time & Live Countdown */}
            {(formattedDate || invitation.weddingTime) && (
              <div className="w-full space-y-5">
                <div className="space-y-1.5">
                  {formattedDate && (
                    <p
                      className="text-xl sm:text-2xl font-normal tracking-wide"
                      style={{ fontFamily: theme.fonts.display }}
                    >
                      {formattedDate}
                    </p>
                  )}
                  {(invitation.weddingTime || invitation.timezone) && (
                    <p
                      className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm tracking-[0.14em] uppercase"
                      style={{
                        color: theme.palette.accent,
                        fontFamily: theme.fonts.mono ?? theme.fonts.body,
                      }}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {[invitation.weddingTime, invitation.timezone].filter(Boolean).join(' · ')}
                      </span>
                    </p>
                  )}
                </div>

                {/* Live Countdown Timer */}
                {countdown && (
                  <div
                    className="mx-auto max-w-md rounded-sm border px-4 py-4"
                    style={{
                      borderColor: theme.palette.border,
                      backgroundColor: theme.palette.accentSoft,
                    }}
                  >
                    {countdown.isPast ? (
                      <p
                        className="text-sm uppercase tracking-[0.2em]"
                        style={{ color: theme.palette.accent }}
                      >
                        {countdown.isToday ? 'Today is the Day!' : 'Happily Ever After'}
                      </p>
                    ) : (
                      <div className="grid grid-cols-4 gap-2 text-center">
                        {[
                          { label: 'Days', value: countdown.days },
                          { label: 'Hours', value: countdown.hours },
                          { label: 'Mins', value: countdown.minutes },
                          { label: 'Secs', value: countdown.seconds },
                        ].map((unit) => (
                          <div key={unit.label} className="flex flex-col items-center">
                            <span
                              className="text-2xl sm:text-3xl font-normal tabular-nums leading-none"
                              style={{
                                fontFamily: theme.fonts.mono ?? theme.fonts.display,
                                color: theme.palette.text,
                              }}
                            >
                              {String(unit.value).padStart(2, '0')}
                            </span>
                            <span
                              className="mt-1.5 text-[10px] uppercase tracking-[0.2em]"
                              style={{ color: theme.palette.textMuted }}
                            >
                              {unit.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 5. Venue Section with One-Tap Maps & Copy Address */}
            {(invitation.venueName || invitation.venueAddress) && (
              <div className="w-full space-y-3 pt-1">
                <p
                  className="text-[11px] uppercase tracking-[0.26em]"
                  style={{ color: theme.palette.accent }}
                >
                  Venue
                </p>
                {invitation.venueName && (
                  <h2
                    className="text-2xl sm:text-3xl font-normal"
                    style={{ fontFamily: theme.fonts.display }}
                  >
                    {invitation.venueName}
                  </h2>
                )}
                {invitation.venueAddress && (
                  <p className="text-sm max-w-sm mx-auto leading-relaxed" style={{ color: theme.palette.textMuted }}>
                    {invitation.venueAddress}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs uppercase tracking-[0.14em] transition-opacity hover:opacity-80"
                    style={{
                      borderColor: theme.palette.border,
                      color: theme.palette.text,
                    }}
                  >
                    <MapPin className="h-3.5 w-3.5" style={{ color: theme.palette.accent }} />
                    <span>Open in Maps</span>
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </a>

                  <button
                    type="button"
                    onClick={handleCopyAddress}
                    className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs uppercase tracking-[0.14em] transition-opacity hover:opacity-80 cursor-pointer"
                    style={{
                      borderColor: theme.palette.border,
                      color: theme.palette.text,
                    }}
                  >
                    {copiedAddress ? (
                      <>
                        <Check className="h-3.5 w-3.5" style={{ color: theme.palette.accent }} />
                        <span>Address Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" style={{ color: theme.palette.accent }} />
                        <span>Copy Address</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* 6. Event Schedule Timeline */}
            {invitation.schedule && invitation.schedule.length > 0 && (
              <div className="w-full space-y-5 pt-2">
                <ThemeDivider theme={theme} />
                <p
                  className="text-[11px] uppercase tracking-[0.26em]"
                  style={{ color: theme.palette.accent }}
                >
                  Order of Events
                </p>

                <div className="mx-auto max-w-md space-y-4 text-left">
                  {invitation.schedule.map((ev, idx) => (
                    <div
                      key={ev.id || idx}
                      className="relative flex gap-4 pb-4 last:pb-0"
                    >
                      {/* Vertical timeline line */}
                      {idx < invitation.schedule.length - 1 && (
                        <span
                          className="absolute left-[7px] top-5 bottom-0 w-px"
                          style={{ backgroundColor: theme.palette.border }}
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className="mt-1.5 h-3.5 w-3.5 shrink-0 rounded-full border-2"
                        style={{
                          borderColor: theme.palette.accent,
                          backgroundColor: theme.palette.surface,
                        }}
                        aria-hidden="true"
                      />
                      <div className="flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3
                            className="text-lg sm:text-xl font-normal"
                            style={{ fontFamily: theme.fonts.display }}
                          >
                            {ev.title}
                          </h3>
                          {ev.time && (
                            <span
                              className="text-xs uppercase tracking-[0.14em]"
                              style={{
                                color: theme.palette.accent,
                                fontFamily: theme.fonts.mono ?? theme.fonts.body,
                              }}
                            >
                              {ev.time}
                            </span>
                          )}
                        </div>
                        {ev.venueName && (
                          <p className="text-xs sm:text-sm font-medium">{ev.venueName}</p>
                        )}
                        {ev.address && (
                          <p className="text-xs" style={{ color: theme.palette.textMuted }}>
                            {ev.address}
                          </p>
                        )}
                        {ev.notes && (
                          <p className="text-xs italic pt-0.5" style={{ color: theme.palette.textMuted }}>
                            {ev.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7. Dress Code & RSVP Deadline */}
            {(invitation.dressCode || invitation.rsvpDeadline) && (
              <div
                className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-sm border p-4 text-center"
                style={{ borderColor: theme.palette.border }}
              >
                {invitation.dressCode && (
                  <div className="space-y-1">
                    <p
                      className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-[0.24em]"
                      style={{ color: theme.palette.accent }}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Dress Code</span>
                    </p>
                    <p className="text-sm">{invitation.dressCode}</p>
                  </div>
                )}
                {invitation.rsvpDeadline && (
                  <div className="space-y-1">
                    <p
                      className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-[0.24em]"
                      style={{ color: theme.palette.accent }}
                    >
                      <Heart className="h-3 w-3" />
                      <span>RSVP By</span>
                    </p>
                    <p className="text-sm">{invitation.rsvpDeadline}</p>
                  </div>
                )}
              </div>
            )}

            {/* 8. Story Note */}
            {invitation.storyNote && (
              <div className="w-full max-w-lg space-y-2 pt-1">
                <p
                  className="text-[11px] uppercase tracking-[0.26em]"
                  style={{ color: theme.palette.accent }}
                >
                  A Note from Us
                </p>
                <p
                  className="text-base sm:text-lg italic leading-relaxed"
                  style={{
                    fontFamily: theme.fonts.display,
                    color: theme.palette.textMuted,
                  }}
                >
                  {invitation.storyNote}
                </p>
              </div>
            )}

            <ThemeDivider theme={theme} />

            {/* 9. Primary Action Bar: RSVP, Add to Calendar (.ics + Google), Replay */}
            <div className="w-full flex flex-col items-center gap-4 pt-1">
              <button
                type="button"
                onClick={onOpenRsvp}
                className="w-full sm:w-auto min-w-[220px] inline-flex items-center justify-center gap-2 rounded-full px-8 py-3.5 text-xs sm:text-sm uppercase tracking-[0.22em] font-medium shadow-md transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                style={{
                  backgroundColor: theme.palette.accent,
                  color: theme.isDark ? '#0D0D10' : '#FFFFFF',
                }}
              >
                <Heart className="h-4 w-4" />
                <span>RSVP Now</span>
              </button>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <a
                  href={icsUrl}
                  download={`${invitation.slug}.ics`}
                  className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs uppercase tracking-[0.14em] transition-opacity hover:opacity-80"
                  style={{
                    borderColor: theme.palette.border,
                    color: theme.palette.text,
                  }}
                >
                  <Calendar className="h-3.5 w-3.5" style={{ color: theme.palette.accent }} />
                  <span>Add to Calendar (.ics)</span>
                </a>

                <a
                  href={googleCalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs uppercase tracking-[0.14em] transition-opacity hover:opacity-80"
                  style={{
                    borderColor: theme.palette.border,
                    color: theme.palette.text,
                  }}
                >
                  <CalendarPlus className="h-3.5 w-3.5" style={{ color: theme.palette.accent }} />
                  <span>Google Calendar</span>
                </a>

                <button
                  type="button"
                  onClick={onReplay}
                  className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs uppercase tracking-[0.14em] transition-opacity hover:opacity-80 cursor-pointer"
                  style={{
                    borderColor: theme.palette.border,
                    color: theme.palette.textMuted,
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Replay Movie</span>
                </button>
              </div>
            </div>
          </div>
        </motion.article>

        {/* Quiet signature footer */}
        <p
          className="mt-6 text-center text-[11px] uppercase tracking-[0.26em] opacity-55"
          style={{ color: theme.palette.textMuted }}
        >
          Crafted with Lumière
        </p>
      </div>
    </motion.div>
  );
}
