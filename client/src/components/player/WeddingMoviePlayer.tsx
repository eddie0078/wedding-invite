import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { PublicInvitation } from '@wedding/shared';
import { getTheme } from '@wedding/shared';
import { AudioEngine } from '../../lib/audioEngine';
import { PreloadManager } from '../../lib/preloadManager';
import { TimelineEngine, type TimelineSnapshot } from '../../lib/timelineEngine';
import { CurtainGate } from './CurtainGate';
import { InvitationFinale } from './InvitationFinale';
import { OpeningTitle } from './OpeningTitle';
import { PhotoStage } from './PhotoStage';
import { PlayerControls } from './PlayerControls';
import { RsvpModal } from './RsvpModal';
import { resolveInvitationAudioUrl, ThemeOverlays } from './ThemeOrnaments';

export interface WeddingMoviePlayerProps {
  invitation: PublicInvitation;
  /**
   * When true: fills its parent container (`h-full w-full relative overflow-hidden`)
   * instead of full-viewport height, disables global keyboard hijack, and skips real RSVP POSTs.
   */
  previewMode?: boolean;
}

const CONTROLS_HIDE_DELAY_MS = 3200;

export function WeddingMoviePlayer({
  invitation,
  previewMode = false,
}: WeddingMoviePlayerProps) {
  const theme = useMemo(() => getTheme(invitation.themeId), [invitation.themeId]);
  const sortedSlides = useMemo(
    () => [...(invitation.slides ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
    [invitation.slides],
  );
  const audioUrl = useMemo(() => resolveInvitationAudioUrl(invitation), [invitation]);
  const hasAudio = Boolean(audioUrl);

  const slideDurations = useMemo(
    () => sortedSlides.map((s) => s.durationMs ?? invitation.slideDurationMs ?? 5500),
    [sortedSlides, invitation.slideDurationMs],
  );

  // Refs for imperative playback engines
  const audioRef = useRef<AudioEngine | null>(null);
  const preloadRef = useRef<PreloadManager | null>(null);
  const timelineRef = useRef<TimelineEngine | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [isMuted, setIsMuted] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<TimelineSnapshot>({
    scene: { kind: 'gate' },
    sceneIndex: 0,
    totalTimedScenes: Math.max(1, 1 + sortedSlides.length),
    timedSceneIndex: -1,
    elapsedMs: 0,
    durationMs: 0,
    progress: 0,
    isPlaying: false,
    wasAutoPaused: false,
  });

  // Keep latest muted state accessible in visibility callback
  const mutedRef = useRef(isMuted);
  mutedRef.current = isMuted;

  // Initialize engines once per mount
  useEffect(() => {
    const audio = new AudioEngine();
    const preload = new PreloadManager();
    const timeline = new TimelineEngine({
      slideDurationsMs: slideDurations,
      onVisibilityPauseChange: (hiddenPaused) => {
        if (hiddenPaused) {
          audio.pause();
        } else if (!mutedRef.current) {
          audio.resume();
        }
      },
    });

    audioRef.current = audio;
    preloadRef.current = preload;
    timelineRef.current = timeline;

    const unsub = timeline.subscribe((nextSnap) => {
      setSnapshot(nextSnap);
    });

    return () => {
      unsub();
      timeline.destroy();
      audio.destroy();
      preload.clear();
      timelineRef.current = null;
      audioRef.current = null;
      preloadRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync updated slides/durations (important for live previewMode edits)
  useEffect(() => {
    timelineRef.current?.updateSlides(slideDurations);
  }, [slideDurations]);

  // Preload the first 2 slides immediately behind Act 0
  useEffect(() => {
    if (sortedSlides.length > 0) {
      void preloadRef.current?.preloadInitial(sortedSlides, 2, 2500);
    }
  }, [sortedSlides]);

  // Maintain 3-slide lookahead during Act 2 & duck audio on Act 3
  useEffect(() => {
    if (snapshot.scene.kind === 'slide') {
      preloadRef.current?.ensureLookahead(sortedSlides, snapshot.scene.slideIndex, 3);
    } else if (snapshot.scene.kind === 'finale') {
      audioRef.current?.duckForFinale();
    }
  }, [snapshot.scene, sortedSlides]);

  // Sync live soundtrack changes (Silent mode, track switches, and volume sliders in Studio preview)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audioUrl) {
      void audio.unlockAndPlay(null);
      return;
    }

    const targetVolume = invitation.audioVolume ?? 0.7;
    if (audio.isPlaying() && audio.getCurrentUrl() !== audioUrl) {
      void audio.unlockAndPlay(audioUrl, invitation.audioStartSec ?? 0, targetVolume, 600);
    } else {
      audio.setTargetVolume(targetVolume);
    }
  }, [audioUrl, invitation.audioVolume, invitation.audioStartSec]);

  // Auto-hide controls after inactivity during active movie scenes
  const bumpControlsVisibility = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, CONTROLS_HIDE_DELAY_MS);
  }, []);

  useEffect(() => {
    if (snapshot.scene.kind === 'opening' || snapshot.scene.kind === 'slide') {
      bumpControlsVisibility();
    }
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [snapshot.scene.kind, bumpControlsVisibility]);

  // Act 0 Tap Handler — MUST unlock audio synchronously inside click/tap!
  const handleOpenInvitation = useCallback(
    (startMuted: boolean) => {
      setIsMuted(startMuted);
      const audio = audioRef.current;
      if (audio) {
        audio.setMuted(startMuted);
        if (audioUrl) {
          void audio.unlockAndPlay(
            audioUrl,
            invitation.audioStartSec ?? 0,
            invitation.audioVolume ?? 0.7,
            1800,
          );
        }
      }
      timelineRef.current?.play();
      bumpControlsVisibility();
    },
    [audioUrl, invitation.audioStartSec, invitation.audioVolume, bumpControlsVisibility],
  );

  const handleTogglePlay = useCallback(() => {
    const timeline = timelineRef.current;
    const audio = audioRef.current;
    if (!timeline) return;

    if (snapshot.isPlaying) {
      timeline.pause();
      audio?.pause();
    } else {
      timeline.play();
      if (!mutedRef.current) {
        audio?.resume();
      }
    }
    bumpControlsVisibility();
  }, [snapshot.isPlaying, bumpControlsVisibility]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !mutedRef.current;
    setIsMuted(nextMuted);
    audioRef.current?.setMuted(nextMuted);
    bumpControlsVisibility();
  }, [bumpControlsVisibility]);

  const handleNextScene = useCallback(() => {
    timelineRef.current?.nextScene();
    bumpControlsVisibility();
  }, [bumpControlsVisibility]);

  const handlePrevScene = useCallback(() => {
    timelineRef.current?.prevScene();
    bumpControlsVisibility();
  }, [bumpControlsVisibility]);

  const handleSkipToFinale = useCallback(() => {
    timelineRef.current?.skipToFinale();
    audioRef.current?.duckForFinale();
  }, []);

  const handleReplay = useCallback(() => {
    setRsvpOpen(false);
    const audio = audioRef.current;
    if (audio && audioUrl) {
      audio.restoreFromDuck();
      if (!mutedRef.current) {
        if (!audio.isPlaying()) {
          void audio.unlockAndPlay(
            audioUrl,
            invitation.audioStartSec ?? 0,
            invitation.audioVolume ?? 0.7,
            1200,
          );
        } else {
          audio.resume();
        }
      }
    }
    timelineRef.current?.replay();
    bumpControlsVisibility();
  }, [audioUrl, invitation.audioStartSec, invitation.audioVolume, bumpControlsVisibility]);

  // Keyboard shortcuts (full-page guest mode, when RSVP modal is closed)
  useEffect(() => {
    if (previewMode || rsvpOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (snapshot.scene.kind === 'gate') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'ArrowRight' && snapshot.scene.kind !== 'finale') {
        e.preventDefault();
        handleNextScene();
      } else if (e.code === 'ArrowLeft' && snapshot.scene.kind !== 'finale') {
        e.preventDefault();
        handlePrevScene();
      } else if (e.code === 'Space' && (snapshot.scene.kind === 'opening' || snapshot.scene.kind === 'slide')) {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'KeyM' && hasAudio) {
        e.preventDefault();
        handleToggleMute();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    previewMode,
    rsvpOpen,
    snapshot.scene.kind,
    hasAudio,
    handleNextScene,
    handlePrevScene,
    handleTogglePlay,
    handleToggleMute,
  ]);

  const inMovieActs = snapshot.scene.kind === 'opening' || snapshot.scene.kind === 'slide';

  return (
    <div
      className={
        previewMode
          ? 'relative h-full w-full overflow-hidden'
          : 'relative h-[100dvh] w-full overflow-hidden'
      }
      style={{
        backgroundColor: theme.palette.bg,
        color: theme.palette.text,
        fontFamily: theme.fonts.body,
      }}
      onMouseMove={inMovieActs ? bumpControlsVisibility : undefined}
      onTouchStart={inMovieActs ? bumpControlsVisibility : undefined}
    >
      {/* Atmospheric theme overlays (film grain, light leak, super8 vignette, midnight letterbox) */}
      <ThemeOverlays
        theme={theme}
        filmGrain={invitation.filmGrain}
        lightLeak={invitation.lightLeak}
        showLetterbox={inMovieActs}
      />

      {/* Act 0 — Curtain / Wax Seal Autoplay Gate */}
      <AnimatePresence>
        {snapshot.scene.kind === 'gate' && (
          <CurtainGate
            invitation={invitation}
            theme={theme}
            hasAudio={hasAudio}
            previewMode={previewMode}
            onOpen={handleOpenInvitation}
          />
        )}
      </AnimatePresence>

      {/* Act 1 — Opening Title Card */}
      <AnimatePresence>
        {snapshot.scene.kind === 'opening' && (
          <OpeningTitle
            invitation={invitation}
            theme={theme}
            previewMode={previewMode}
            onTogglePlay={handleTogglePlay}
            onNext={handleNextScene}
          />
        )}
      </AnimatePresence>

      {/* Act 2 — Pre-Wedding Photo Montage */}
      {snapshot.scene.kind === 'slide' && (
        <PhotoStage
          slides={sortedSlides}
          currentIndex={snapshot.scene.slideIndex}
          defaultDurationMs={invitation.slideDurationMs ?? 5500}
          theme={theme}
          transitionStyle={invitation.transitionStyle || theme.defaultTransition}
          isPlaying={snapshot.isPlaying}
          previewMode={previewMode}
          onPrev={handlePrevScene}
          onNext={handleNextScene}
          onTogglePlay={handleTogglePlay}
        />
      )}

      {/* Floating Cinema Chrome during Act 1 & Act 2 */}
      {inMovieActs && (
        <PlayerControls
          totalSegments={snapshot.totalTimedScenes}
          activeSegmentIndex={Math.max(0, snapshot.timedSceneIndex)}
          segmentProgress={snapshot.progress}
          isPlaying={snapshot.isPlaying}
          isMuted={isMuted}
          hasAudio={hasAudio}
          visible={controlsVisible}
          theme={theme}
          previewMode={previewMode}
          onTogglePlay={handleTogglePlay}
          onToggleMute={handleToggleMute}
          onSkipToFinale={handleSkipToFinale}
        />
      )}

      {/* Act 3 — Formal Wedding Invitation Finale */}
      <AnimatePresence>
        {snapshot.scene.kind === 'finale' && (
          <InvitationFinale
            invitation={invitation}
            theme={theme}
            isMuted={isMuted}
            hasAudio={hasAudio}
            previewMode={previewMode}
            onToggleMute={handleToggleMute}
            onReplay={handleReplay}
            onOpenRsvp={() => setRsvpOpen(true)}
          />
        )}
      </AnimatePresence>

      {/* Guest RSVP Modal */}
      <RsvpModal
        open={rsvpOpen}
        invitation={invitation}
        theme={theme}
        previewMode={previewMode}
        onClose={() => setRsvpOpen(false)}
      />
    </div>
  );
}
