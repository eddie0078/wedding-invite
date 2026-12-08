import { ArrowDown, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import type { ThemeConfig } from '@wedding/shared';

export interface PlayerControlsProps {
  totalSegments: number;
  activeSegmentIndex: number; // 0 = opening, 1..N = slides
  segmentProgress: number; // 0..1
  isPlaying: boolean;
  isMuted: boolean;
  hasAudio: boolean;
  visible: boolean;
  theme: ThemeConfig;
  previewMode?: boolean;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSkipToFinale: () => void;
}

export function PlayerControls({
  totalSegments,
  activeSegmentIndex,
  segmentProgress,
  isPlaying,
  isMuted,
  hasAudio,
  visible,
  theme,
  previewMode = false,
  onTogglePlay,
  onToggleMute,
  onSkipToFinale,
}: PlayerControlsProps) {
  const showChrome = visible || !isPlaying;
  const slideTotal = Math.max(0, totalSegments - 1);
  const currentSlideDisplay = activeSegmentIndex > 0 ? activeSegmentIndex : null;

  return (
    <>
      {/* Top Hairline Segmented Progress Bar */}
      <motion.div
        initial={false}
        animate={{ opacity: showChrome ? 1 : 0.38 }}
        transition={{ duration: 0.35 }}
        className="pointer-events-none absolute inset-x-0 top-0 z-30 px-3 sm:px-6 pt-3 sm:pt-4"
        style={{ paddingTop: 'calc(0.75rem + var(--safe-top))' }}
      >
        <div className="mx-auto flex max-w-4xl items-center gap-1.5">
          {Array.from({ length: totalSegments }).map((_, idx) => {
            const fillPct =
              idx < activeSegmentIndex
                ? 100
                : idx === activeSegmentIndex
                  ? Math.min(100, Math.max(0, segmentProgress * 100))
                  : 0;
            return (
              <div
                key={idx}
                className="h-[2px] flex-1 overflow-hidden rounded-full bg-white/25"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-75 ease-linear"
                  style={{
                    width: `${fillPct}%`,
                    backgroundColor: theme.palette.accent,
                  }}
                />
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* Center subtle Paused indicator when paused */}
      {!isPlaying && (
        <div className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/45 text-white/90 backdrop-blur-md border border-white/15 shadow-lg">
            <Play className="h-6 w-6 ml-0.5" />
          </div>
        </div>
      )}

      {/* Bottom Floating Cinema Chrome */}
      <motion.div
        initial={false}
        animate={{
          opacity: showChrome ? 1 : 0,
          y: showChrome ? 0 : 8,
        }}
        transition={{ duration: 0.3 }}
        className={`absolute inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 px-3 sm:px-6 ${
          previewMode ? 'pb-3' : 'pb-4 sm:pb-6'
        } ${showChrome ? 'pointer-events-auto' : 'pointer-events-none'}`}
        style={{ paddingBottom: previewMode ? '0.75rem' : 'calc(1rem + var(--safe-bottom))' }}
      >
        {/* Left Controls: Play/Pause + Mute + Slide Counter */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/45 text-[#FAF6EE] backdrop-blur-md transition-colors hover:bg-black/65 cursor-pointer"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>

          {hasAudio && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute music' : 'Mute music'}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/45 text-[#FAF6EE] backdrop-blur-md transition-colors hover:bg-black/65 cursor-pointer"
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          )}

          {currentSlideDisplay !== null && slideTotal > 0 && (
            <span
              className="hidden sm:inline-flex items-center rounded-full border border-white/10 bg-black/35 px-3 py-1 text-[11px] tracking-[0.16em] text-white/75 backdrop-blur-md"
              style={theme.fonts.mono ? { fontFamily: theme.fonts.mono } : undefined}
            >
              {currentSlideDisplay} / {slideTotal}
            </span>
          )}
        </div>

        {/* Right Control: Skip to Invitation pill */}
        <button
          type="button"
          onClick={onSkipToFinale}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/50 px-3.5 py-2 text-[11px] sm:text-xs font-medium tracking-[0.12em] uppercase text-[#FAF6EE] backdrop-blur-md transition-all hover:bg-black/70 cursor-pointer"
        >
          <span>Skip to Invitation</span>
          <ArrowDown className="h-3.5 w-3.5" style={{ color: theme.palette.accent }} />
        </button>
      </motion.div>
    </>
  );
}
