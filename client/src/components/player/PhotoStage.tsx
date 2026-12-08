import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { MotionPreset, Slide, ThemeConfig, TransitionStyle } from '@wedding/shared';

export interface PhotoStageProps {
  slides: Slide[];
  currentIndex: number;
  defaultDurationMs: number;
  theme: ThemeConfig;
  transitionStyle: TransitionStyle;
  isPlaying: boolean;
  previewMode?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
}

const AUTO_MOTION_SEQUENCE: Exclude<MotionPreset, 'auto'>[] = [
  'zoom-in',
  'pan-right',
  'zoom-out',
  'pan-left',
];

function resolveMotionClass(preset: MotionPreset, index: number): string {
  const effective =
    preset === 'auto' ? AUTO_MOTION_SEQUENCE[index % AUTO_MOTION_SEQUENCE.length] : preset;
  return `kb-${effective}`;
}

function getSlideVariants(transitionStyle: TransitionStyle, reducedMotion: boolean) {
  if (reducedMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1, transition: { duration: 0.65, ease: 'easeOut' as const } },
      exit: { opacity: 0, transition: { duration: 0.55, ease: 'easeIn' as const } },
    };
  }

  if (transitionStyle === 'dip-to-black') {
    return {
      initial: { opacity: 0, filter: 'brightness(0.2)' },
      animate: {
        opacity: 1,
        filter: 'brightness(1)',
        transition: { duration: 1.05, ease: [0.22, 1, 0.36, 1] as const },
      },
      exit: {
        opacity: 0,
        filter: 'brightness(0.15)',
        transition: { duration: 0.8, ease: [0.4, 0, 1, 1] as const },
      },
    };
  }

  if (transitionStyle === 'blur-dissolve') {
    return {
      initial: { opacity: 0, filter: 'blur(16px)', scale: 1.02 },
      animate: {
        opacity: 1,
        filter: 'blur(0px)',
        scale: 1,
        transition: { duration: 1.2, ease: [0.22, 1, 0.36, 1] as const },
      },
      exit: {
        opacity: 0,
        filter: 'blur(14px)',
        transition: { duration: 1.05, ease: [0.22, 1, 0.36, 1] as const },
      },
    };
  }

  // Default: silky crossfade
  return {
    initial: { opacity: 0 },
    animate: {
      opacity: 1,
      transition: { duration: 1.15, ease: [0.22, 1, 0.36, 1] as const },
    },
    exit: {
      opacity: 0,
      transition: { duration: 1.05, ease: [0.22, 1, 0.36, 1] as const },
    },
  };
}

export function PhotoStage({
  slides,
  currentIndex,
  defaultDurationMs,
  theme,
  transitionStyle,
  isPlaying,
  previewMode = false,
  onPrev,
  onNext,
  onTogglePlay,
}: PhotoStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 1280, height: 720 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    update();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const slide = slides[currentIndex];
  if (!slide) return null;

  const durationMs = slide.durationMs ?? defaultDurationMs;
  const focalX = Math.min(1, Math.max(0, slide.focalX ?? 0.5));
  const focalY = Math.min(1, Math.max(0, slide.focalY ?? 0.5));
  const focalPosition = `${(focalX * 100).toFixed(1)}% ${(focalY * 100).toFixed(1)}%`;

  const viewportAspect = stageSize.width / Math.max(1, stageSize.height);
  const photoAspect =
    slide.width > 0 && slide.height > 0 ? slide.width / slide.height : 1.5;
  const aspectDivergence = Math.max(
    photoAspect / Math.max(0.1, viewportAspect),
    viewportAspect / Math.max(0.1, photoAspect),
  );
  const useDualLayer = aspectDivergence > 1.36;

  const kbClass = prefersReducedMotion
    ? ''
    : `${resolveMotionClass(slide.motionPreset, currentIndex)}${!isPlaying ? ' kb-paused' : ''}`;

  const variants = getSlideVariants(transitionStyle, prefersReducedMotion);

  // Compute exact framed foreground dimensions for dual-layer mode so Ken Burns stays cleanly cropped
  const frameStyle = (() => {
    if (!useDualLayer) return undefined;
    const maxW = stageSize.width * (stageSize.width < 640 ? 0.92 : 0.84);
    const maxH = stageSize.height * (stageSize.width < 640 ? 0.72 : 0.78);
    let w = maxW;
    let h = w / photoAspect;
    if (h > maxH) {
      h = maxH;
      w = h * photoAspect;
    }
    return {
      width: `${Math.round(w)}px`,
      height: `${Math.round(h)}px`,
    };
  })();

  return (
    <div
      ref={stageRef}
      className="absolute inset-0 z-10 overflow-hidden bg-[#0A0908] select-none"
      style={{ fontFamily: theme.fonts.body }}
    >
      <AnimatePresence mode={transitionStyle === 'dip-to-black' ? 'wait' : 'sync'} initial={true}>
        <motion.div
          key={`${slide.id}-${currentIndex}`}
          variants={variants}
          initial="initial"
          animate="animate"
          exit="exit"
          className="absolute inset-0 overflow-hidden"
        >
          {useDualLayer ? (
            /* Smart Dual-Layer Framing: blurred ambient fill + framed foreground */
            <div className="relative h-full w-full flex items-center justify-center overflow-hidden">
              {/* Ambient Blurred Backdrop */}
              <img
                src={slide.imageFullUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-cover"
                style={{
                  objectPosition: focalPosition,
                  filter: 'blur(30px) brightness(0.42) saturate(1.18)',
                  transform: 'scale(1.16)',
                }}
              />

              {/* Framed Foreground Photo with Ken Burns inside the frame */}
              <div
                className="relative overflow-hidden rounded-[2px] shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
                style={{
                  ...frameStyle,
                  border: `1px solid ${theme.palette.accent}4D`,
                  marginBottom: slide.caption || slide.dateLabel ? (previewMode ? '2.2rem' : '3.5rem') : 0,
                }}
              >
                <img
                  src={slide.imageFullUrl}
                  alt={slide.caption || `Wedding moment ${currentIndex + 1}`}
                  className={`h-full w-full object-cover ${kbClass}`}
                  style={
                    {
                      objectPosition: focalPosition,
                      transformOrigin: focalPosition,
                      '--kb-duration': `${durationMs + 1100}ms`,
                    } as React.CSSProperties
                  }
                />
              </div>
            </div>
          ) : (
            /* Full-bleed Ken Burns Stage when photo & viewport aspect ratios align */
            <div className="relative h-full w-full overflow-hidden">
              <img
                src={slide.imageFullUrl}
                alt={slide.caption || `Wedding moment ${currentIndex + 1}`}
                className={`h-full w-full object-cover ${kbClass}`}
                style={
                  {
                    objectPosition: focalPosition,
                    transformOrigin: focalPosition,
                    '--kb-duration': `${durationMs + 1100}ms`,
                  } as React.CSSProperties
                }
              />
            </div>
          )}

          {/* Soft cinematic vignette & lower-third gradient scrim */}
          <div className="cinema-vignette absolute inset-0" aria-hidden="true" />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%]"
            style={{
              background:
                'linear-gradient(180deg, rgba(10,9,8,0) 0%, rgba(10,9,8,0.45) 52%, rgba(10,9,8,0.82) 100%)',
            }}
            aria-hidden="true"
          />

          {/* Poetic Lower-Third Caption & Date/Location Label */}
          {(slide.caption || slide.dateLabel) && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.35 } }}
              transition={{ duration: 0.85, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className={`pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center text-center px-6 ${
                previewMode ? 'bottom-12' : 'bottom-16 sm:bottom-20'
              }`}
              style={{ paddingBottom: 'var(--safe-bottom)' }}
            >
              {slide.dateLabel && (
                <span
                  className="mb-1.5 inline-block text-[10px] sm:text-xs uppercase tracking-[0.26em] drop-shadow"
                  style={{
                    color: theme.palette.accent,
                    fontFamily: theme.fonts.mono ?? theme.fonts.body,
                  }}
                >
                  {slide.dateLabel}
                </span>
              )}
              {slide.caption && (
                <p
                  className={`${
                    previewMode ? 'text-base sm:text-lg max-w-sm' : 'text-xl sm:text-3xl max-w-2xl'
                  } font-normal italic text-[#FAF6EE] leading-snug drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)]`}
                  style={{ fontFamily: theme.fonts.display }}
                >
                  {slide.caption}
                </p>
              )}
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Interactive Tap Zones: Left 25% Prev | Center 50% Pause/Play | Right 25% Next */}
      <button
        type="button"
        aria-label="Previous slide"
        onClick={onPrev}
        className="group absolute inset-y-0 left-0 w-1/4 z-20 flex items-center justify-start pl-3 sm:pl-5 cursor-pointer focus:outline-none"
      >
        <span className="hidden sm:flex h-10 w-10 items-center justify-center rounded-full bg-black/30 text-white/75 backdrop-blur-sm opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <ChevronLeft className="h-5 w-5" />
        </span>
      </button>

      <button
        type="button"
        aria-label={isPlaying ? 'Pause movie' : 'Resume movie'}
        onClick={onTogglePlay}
        className="absolute inset-y-0 left-1/4 w-1/2 z-20 cursor-pointer focus:outline-none"
      />

      <button
        type="button"
        aria-label="Next slide"
        onClick={onNext}
        className="group absolute inset-y-0 right-0 w-1/4 z-20 flex items-center justify-end pr-3 sm:pr-5 cursor-pointer focus:outline-none"
      >
        <span className="hidden sm:flex h-10 w-10 items-center justify-center rounded-full bg-black/30 text-white/75 backdrop-blur-sm opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <ChevronRight className="h-5 w-5" />
        </span>
      </button>
    </div>
  );
}
