import { Volume2, VolumeX } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { PublicInvitation, ThemeConfig } from '@wedding/shared';
import {
  formatWeddingDate,
  getCoupleMonogram,
  getCoverImageUrl,
  ThemeDivider,
} from './ThemeOrnaments';

export interface CurtainGateProps {
  invitation: PublicInvitation;
  theme: ThemeConfig;
  hasAudio: boolean;
  previewMode?: boolean;
  onOpen: (startMuted: boolean) => void;
}

export function CurtainGate({
  invitation,
  theme,
  hasAudio,
  previewMode = false,
  onOpen,
}: CurtainGateProps) {
  const prefersReducedMotion = useReducedMotion();
  const coverUrl = getCoverImageUrl(invitation);
  const monogram = getCoupleMonogram(invitation);
  const formattedDate = formatWeddingDate(invitation.weddingDate);

  return (
    <motion.div
      key="act-0-gate"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={
        prefersReducedMotion
          ? { opacity: 0, transition: { duration: 0.5 } }
          : { opacity: 0, scale: 1.04, transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] } }
      }
      className="absolute inset-0 z-30 flex flex-col items-center justify-center overflow-hidden select-none"
      style={{
        backgroundColor: '#0E0C0B',
        fontFamily: theme.fonts.body,
      }}
    >
      {/* Softly blurred, gently breathing cover photo backdrop */}
      {coverUrl ? (
        <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
          <img
            src={coverUrl}
            alt=""
            className="h-full w-full object-cover ambient-breathe"
            style={{
              filter: 'blur(20px) brightness(0.45) saturate(1.1)',
              transform: 'scale(1.12)',
            }}
          />
        </div>
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 35%, ${theme.palette.accent}33 0%, #110F0E 70%)`,
          }}
          aria-hidden="true"
        />
      )}

      {/* Atmospheric gradient scrim & vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(14,12,11,0.28) 0%, rgba(10,9,8,0.78) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Delicate outer border frame */}
      <div
        className="pointer-events-none absolute inset-4 sm:inset-7 rounded-sm"
        style={{ border: `1px solid ${theme.palette.accent}40` }}
        aria-hidden="true"
      />

      {/* Foreground Content */}
      <div
        className={`relative z-10 flex flex-col items-center text-center px-6 max-w-xl ${
          previewMode ? 'gap-4 py-4' : 'gap-6 py-10'
        }`}
      >
        {/* Host line / Invitation Eyebrow */}
        <motion.p
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1 }}
          className="text-[11px] sm:text-xs uppercase tracking-[0.28em] text-[#F4EFE6]/80"
          style={theme.fonts.mono ? { fontFamily: theme.fonts.mono } : undefined}
        >
          {invitation.hostLine || 'You Are Cordially Invited'}
        </motion.p>

        {/* Couple Names */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-1"
        >
          <h1
            className={`${
              previewMode ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-6xl'
            } font-normal tracking-wide text-[#FAF6EE] leading-tight`}
            style={{ fontFamily: theme.fonts.display }}
          >
            <span>{invitation.partner1Name}</span>
            <span
              className="mx-3 italic font-light"
              style={{ color: theme.palette.accent }}
            >
              &amp;
            </span>
            <span>{invitation.partner2Name}</span>
          </h1>
          {formattedDate && (
            <p className="pt-1.5 text-xs sm:text-sm tracking-[0.18em] uppercase text-[#F4EFE6]/75">
              {formattedDate}
            </p>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.35 }}
        >
          <ThemeDivider theme={theme} />
        </motion.div>

        {/* Tactile Wax Seal CTA */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center gap-4 pt-2"
        >
          <button
            type="button"
            onClick={() => onOpen(false)}
            className="group relative flex flex-col items-center focus:outline-none cursor-pointer"
            aria-label="Tap to Open Invitation"
          >
            {/* Soft outer pulse ring */}
            <span
              className="absolute -inset-3 rounded-full opacity-35 blur-md transition-opacity duration-500 group-hover:opacity-65"
              style={{ backgroundColor: theme.palette.accent }}
              aria-hidden="true"
            />
            {/* Embossed Wax Seal Medallion */}
            <span
              className={`relative flex items-center justify-center rounded-full shadow-2xl transition-transform duration-300 group-hover:scale-105 group-active:scale-95 ${
                previewMode ? 'h-20 w-20' : 'h-24 w-24 sm:h-28 sm:w-28'
              }`}
              style={{
                background: `radial-gradient(circle at 32% 28%, ${theme.palette.accent} 0%, #8C6A32 62%, #59411D 100%)`,
                boxShadow:
                  '0 14px 36px rgba(0,0,0,0.55), inset 0 2px 5px rgba(255,255,255,0.38), inset 0 -4px 10px rgba(0,0,0,0.42)',
              }}
            >
              {/* Inner debossed ring */}
              <span
                className="flex h-[82%] w-[82%] items-center justify-center rounded-full border"
                style={{
                  borderColor: 'rgba(255, 248, 232, 0.45)',
                  boxShadow: 'inset 0 1px 4px rgba(0,0,0,0.35)',
                }}
              >
                <span
                  className={`${
                    previewMode ? 'text-lg' : 'text-xl sm:text-2xl'
                  } tracking-widest text-[#FFF9EE] drop-shadow-sm`}
                  style={{ fontFamily: theme.fonts.display }}
                >
                  {monogram}
                </span>
              </span>
            </span>

            {/* CTA Label */}
            <span
              className="mt-4 inline-flex items-center gap-2 rounded-full border px-5 py-2 text-xs sm:text-sm tracking-[0.2em] uppercase text-[#FAF6EE] backdrop-blur-md transition-all duration-300 group-hover:bg-white/15"
              style={{
                borderColor: `${theme.palette.accent}80`,
                backgroundColor: 'rgba(20, 17, 15, 0.48)',
              }}
            >
              Tap to Open Invitation
            </span>
          </button>

          {/* Audio hint + Silent fallback */}
          <div className="flex flex-col items-center gap-2 pt-0.5">
            {hasAudio && (
              <p className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs tracking-wider text-[#F4EFE6]/65">
                <Volume2 className="h-3.5 w-3.5" style={{ color: theme.palette.accent }} />
                <span>Best experienced with sound</span>
              </p>
            )}
            {hasAudio && (
              <button
                type="button"
                onClick={() => onOpen(true)}
                className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.14em] uppercase text-[#F4EFE6]/50 underline decoration-[#F4EFE6]/25 underline-offset-4 transition-colors hover:text-[#F4EFE6]/85 cursor-pointer"
              >
                <VolumeX className="h-3 w-3" />
                <span>Open silently</span>
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
