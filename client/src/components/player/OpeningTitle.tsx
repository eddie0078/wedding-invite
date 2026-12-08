import { motion, useReducedMotion } from 'motion/react';
import type { PublicInvitation, ThemeConfig } from '@wedding/shared';
import {
  formatShortDateStamp,
  formatWeddingDate,
  getCoverImageUrl,
  ThemeCornerFrames,
  ThemeDivider,
} from './ThemeOrnaments';

export interface OpeningTitleProps {
  invitation: PublicInvitation;
  theme: ThemeConfig;
  previewMode?: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
}

export function OpeningTitle({
  invitation,
  theme,
  previewMode = false,
  onTogglePlay,
  onNext,
}: OpeningTitleProps) {
  const prefersReducedMotion = useReducedMotion();
  const coverUrl = getCoverImageUrl(invitation);
  const formattedDate =
    theme.id === 'super8-nostalgia'
      ? formatShortDateStamp(invitation.weddingDate)
      : formatWeddingDate(invitation.weddingDate);

  const isDarkStage = theme.isDark || theme.id === 'midnight-cinema';
  const stageBg = isDarkStage ? theme.palette.bg : '#14110F';
  const textPrimary = '#FAF6EE';
  const textSecondary = 'rgba(244, 239, 230, 0.78)';

  return (
    <motion.div
      key="act-1-opening"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] } }}
      transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-0 z-10 flex items-center justify-center overflow-hidden select-none"
      style={{
        backgroundColor: stageBg,
        color: textPrimary,
        fontFamily: theme.fonts.body,
      }}
    >
      {/* Whisper of cover image behind the title card */}
      {coverUrl && (
        <img
          src={coverUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover opacity-20 ambient-breathe"
          style={{ filter: 'blur(26px) saturate(0.85)' }}
        />
      )}

      {/* Spotlight radial glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 48%, ${theme.palette.accent}1E 0%, rgba(10,9,8,0.82) 72%)`,
        }}
        aria-hidden="true"
      />

      <ThemeCornerFrames theme={theme} />

      {/* Tap zones: center toggles play/pause, right advances to first slide */}
      <button
        type="button"
        aria-label="Toggle pause"
        onClick={onTogglePlay}
        className="absolute inset-y-0 left-0 w-3/4 z-10 cursor-pointer focus:outline-none"
      />
      <button
        type="button"
        aria-label="Next scene"
        onClick={onNext}
        className="absolute inset-y-0 right-0 w-1/4 z-10 cursor-pointer focus:outline-none"
      />

      {/* Staggered Editorial Title Card */}
      <div
        className={`pointer-events-none relative z-20 flex flex-col items-center text-center px-6 max-w-2xl ${
          previewMode ? 'gap-3' : 'gap-5 sm:gap-6'
        }`}
      >
        {/* 1. Host Line */}
        <motion.p
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="text-[11px] sm:text-xs uppercase tracking-[0.32em]"
          style={{
            color: textSecondary,
            fontFamily: theme.fonts.mono ?? theme.fonts.body,
          }}
        >
          {invitation.hostLine || 'Together with their families'}
        </motion.p>

        {/* 2. Couple Names */}
        <motion.h1
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 1.05, delay: 0.85, ease: [0.22, 1, 0.36, 1] }}
          className={`${
            previewMode ? 'text-3xl sm:text-5xl' : 'text-5xl sm:text-7xl'
          } font-normal leading-[1.08] tracking-wide`}
          style={{ fontFamily: theme.fonts.display }}
        >
          <span className="block sm:inline">{invitation.partner1Name}</span>
          <span
            className="block sm:inline sm:mx-4 my-1 sm:my-0 italic font-light text-[0.78em]"
            style={{ color: theme.palette.accent }}
          >
            &amp;
          </span>
          <span className="block sm:inline">{invitation.partner2Name}</span>
        </motion.h1>

        {/* 3. Ornament Divider */}
        <motion.div
          initial={{ opacity: 0, scaleX: 0.6 }}
          animate={{ opacity: 1, scaleX: 1 }}
          transition={{ duration: 0.85, delay: 1.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <ThemeDivider theme={theme} />
        </motion.div>

        {/* 4. Wedding Date & Tagline */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 2.0, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-2"
        >
          {formattedDate && (
            <p
              className="text-xs sm:text-sm uppercase tracking-[0.26em]"
              style={{
                color: theme.palette.accent,
                fontFamily: theme.fonts.mono ?? theme.fonts.body,
              }}
            >
              {formattedDate}
            </p>
          )}
          {invitation.tagline && (
            <p
              className={`${
                previewMode ? 'text-sm' : 'text-base sm:text-xl'
              } italic font-light max-w-lg mx-auto leading-relaxed`}
              style={{
                color: textSecondary,
                fontFamily: theme.fonts.display,
              }}
            >
              &ldquo;{invitation.tagline}&rdquo;
            </p>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
}
