/**
 * Cinematic AudioEngine for the Wedding Movie Player.
 *
 * Manages an HTML5 <audio> element routed through a Web Audio API GainNode
 * for silky, click-free volume fades, with a clean fallback to `audio.volume`
 * interpolation if Web Audio is unavailable or restricted.
 *
 * Designed for strict mobile autoplay policies (iOS Safari / Chrome):
 * `unlockAndPlay()` must be invoked synchronously inside a user tap/click handler.
 */

const DUCK_MULTIPLIER = 0.35;
const DEFAULT_FADE_IN_MS = 1800;
const DUCK_FADE_MS = 1400;
const RESTORE_FADE_MS = 1000;
const PAUSE_FADE_MS = 280;
const MUTE_FADE_MS = 220;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class AudioEngine {
  private audio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private useWebAudio = false;
  private corsFallbackMode = false;

  private currentUrl: string | null = null;
  private targetVolume = 0.7;
  private currentVolume = 0;
  private muted = false;
  private ducked = false;
  private shouldPlay = false;
  private destroyed = false;

  private volumeRafId: number | null = null;
  private pauseTimeoutId: number | null = null;
  private metadataListener: (() => void) | null = null;
  private errorListener: (() => void) | null = null;

  private getEffectiveTargetVolume(): number {
    if (this.muted) return 0;
    const base = clamp(this.targetVolume, 0, 1);
    return this.ducked ? base * DUCK_MULTIPLIER : base;
  }

  private ensureAudioElement(): HTMLAudioElement {
    if (!this.audio) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      if (!this.corsFallbackMode) {
        el.crossOrigin = 'anonymous';
      }
      el.setAttribute('playsinline', 'true');
      this.audio = el;
    }
    return this.audio;
  }

  private initWebAudioGraph(el: HTMLAudioElement): void {
    if (this.corsFallbackMode || this.audioCtx || this.destroyed) return;
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) {
        this.useWebAudio = false;
        return;
      }
      const ctx = new AudioCtxCtor();
      const source = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      source.connect(gain);
      gain.connect(ctx.destination);

      this.audioCtx = ctx;
      this.sourceNode = source;
      this.gainNode = gain;
      this.useWebAudio = true;
      el.volume = 1;
    } catch {
      // Fallback gracefully to plain <audio> without crossOrigin + HTMLAudioElement.volume
      this.useWebAudio = false;
      this.corsFallbackMode = true;
      el.removeAttribute('crossorigin');
      el.crossOrigin = null;
    }
  }

  private cancelFallbackRamp(): void {
    if (this.volumeRafId !== null) {
      cancelAnimationFrame(this.volumeRafId);
      this.volumeRafId = null;
    }
  }

  private clearPauseTimer(): void {
    if (this.pauseTimeoutId !== null) {
      window.clearTimeout(this.pauseTimeoutId);
      this.pauseTimeoutId = null;
    }
  }

  private clearMetadataListener(): void {
    if (this.audio && this.metadataListener) {
      this.audio.removeEventListener('loadedmetadata', this.metadataListener);
      this.metadataListener = null;
    }
  }

  private clearErrorListener(): void {
    if (this.audio && this.errorListener) {
      this.audio.removeEventListener('error', this.errorListener);
      this.errorListener = null;
    }
  }

  private attachStartSeek(el: HTMLAudioElement, startSec: number): void {
    if (startSec <= 0) return;

    const seekToStart = () => {
      if (!this.audio || this.audio !== el) return;
      try {
        const dur = el.duration;
        if (Number.isFinite(dur) && dur > 1) {
          el.currentTime = clamp(startSec, 0, Math.max(0, dur - 0.5));
        } else {
          el.currentTime = startSec;
        }
      } catch {
        // Ignore seek errors on unbuffered streams
      }
    };

    if (el.readyState >= 1) {
      seekToStart();
    } else {
      this.clearMetadataListener();
      this.metadataListener = () => {
        seekToStart();
        this.clearMetadataListener();
      };
      el.addEventListener('loadedmetadata', this.metadataListener);
    }
  }

  private teardownAudioNodes(): void {
    this.cancelFallbackRamp();
    this.clearMetadataListener();
    this.clearErrorListener();

    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.removeAttribute('src');
        this.audio.load();
      } catch {
        // Ignore teardown errors
      }
      this.audio = null;
    }

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.sourceNode = null;
    }

    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {
        // Ignore
      }
      this.gainNode = null;
    }

    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private fallbackToPlainAudio(url: string, startSec: number, fadeInMs: number): Promise<void> {
    if (this.destroyed || !this.shouldPlay || this.corsFallbackMode) {
      return Promise.resolve();
    }

    this.corsFallbackMode = true;
    this.useWebAudio = false;
    this.teardownAudioNodes();

    const el = this.ensureAudioElement();
    this.currentUrl = url;
    el.src = url;
    el.load();

    this.attachStartSeek(el, startSec);
    el.muted = this.muted;
    this.applyImmediateGain(0);

    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      return playPromise
        .then(() => {
          if (this.destroyed || !this.shouldPlay) return;
          this.fadeTo(this.getEffectiveTargetVolume(), fadeInMs);
        })
        .catch(() => {
          // Keep player functional silently
        });
    }

    this.fadeTo(this.getEffectiveTargetVolume(), fadeInMs);
    return Promise.resolve();
  }

  private applyImmediateGain(vol: number): void {
    const safe = clamp(vol, 0, 1);
    this.currentVolume = safe;
    if (this.useWebAudio && this.gainNode && this.audioCtx) {
      const now = this.audioCtx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(safe, now);
    } else if (this.audio) {
      this.audio.volume = safe;
    }
  }

  /**
   * Synchronously unlocks Web Audio & HTML5 Audio inside a user gesture,
   * seeks to `startSec`, starts looping playback, and fades in to `targetVolume`.
   */
  public unlockAndPlay(
    url: string | null,
    startSec = 0,
    targetVolume = 0.7,
    fadeInMs = DEFAULT_FADE_IN_MS,
  ): Promise<void> {
    if (this.destroyed) return Promise.resolve();

    this.targetVolume = clamp(targetVolume, 0, 1);
    this.ducked = false;
    this.clearPauseTimer();

    if (!url) {
      this.currentUrl = null;
      this.shouldPlay = false;
      this.pause();
      return Promise.resolve();
    }

    this.shouldPlay = true;
    const urlChanged = this.currentUrl !== url;
    if (urlChanged && this.corsFallbackMode) {
      // New URL: reset CORS fallback so Web Audio can be attempted again
      this.corsFallbackMode = false;
      this.teardownAudioNodes();
    }

    const el = this.ensureAudioElement();

    // Initialize and resume AudioContext synchronously within the user gesture
    this.initWebAudioGraph(el);
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {
        // Ignore resume rejection if browser blocks it
      });
    }

    if (urlChanged) {
      this.clearMetadataListener();
      this.clearErrorListener();
      this.currentUrl = url;
      el.src = url;
      el.load();
    }

    if (!this.corsFallbackMode && el.crossOrigin === 'anonymous') {
      this.clearErrorListener();
      this.errorListener = () => {
        if (!this.destroyed && this.shouldPlay && this.currentUrl === url && !this.corsFallbackMode) {
          void this.fallbackToPlainAudio(url, startSec, fadeInMs);
        }
      };
      el.addEventListener('error', this.errorListener);
    }

    this.attachStartSeek(el, startSec);

    el.muted = this.muted;
    this.applyImmediateGain(0);

    // Call play() synchronously inside the tap handler
    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      return playPromise
        .then(() => {
          if (this.destroyed || !this.shouldPlay) return;
          this.fadeTo(this.getEffectiveTargetVolume(), fadeInMs);
        })
        .catch((err: unknown) => {
          const isAutoplayBlocked =
            err instanceof DOMException && err.name === 'NotAllowedError';
          if (!isAutoplayBlocked && !this.corsFallbackMode && el.crossOrigin === 'anonymous') {
            return this.fallbackToPlainAudio(url, startSec, fadeInMs);
          }
          // Autoplay was blocked or fallback also failed — keep player functional silently
        });
    }

    this.fadeTo(this.getEffectiveTargetVolume(), fadeInMs);
    return Promise.resolve();
  }

  /**
   * Smoothly ramps volume to `volume` (0..1) over `durationMs`.
   */
  public fadeTo(volume: number, durationMs = 600): void {
    if (this.destroyed || !this.audio) return;
    const target = clamp(volume, 0, 1);

    if (durationMs <= 16) {
      this.cancelFallbackRamp();
      this.applyImmediateGain(target);
      return;
    }

    if (this.useWebAudio && this.gainNode && this.audioCtx) {
      try {
        const now = this.audioCtx.currentTime;
        const current = this.gainNode.gain.value;
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(current, now);
        this.gainNode.gain.linearRampToValueAtTime(target, now + durationMs / 1000);
        this.currentVolume = target;
        return;
      } catch {
        // Fall through to rAF volume ramp
      }
    }

    this.cancelFallbackRamp();
    const startVol = this.audio.volume;
    const startTime = performance.now();

    const step = (now: number) => {
      if (this.destroyed || !this.audio) return;
      const t = clamp((now - startTime) / durationMs, 0, 1);
      const next = startVol + (target - startVol) * t;
      this.audio.volume = clamp(next, 0, 1);
      this.currentVolume = this.audio.volume;
      if (t < 1) {
        this.volumeRafId = requestAnimationFrame(step);
      } else {
        this.volumeRafId = null;
      }
    };
    this.volumeRafId = requestAnimationFrame(step);
  }

  public pause(): void {
    if (this.destroyed || !this.audio) return;
    this.shouldPlay = false;
    this.clearPauseTimer();

    if (this.audio.paused) return;

    this.fadeTo(0, PAUSE_FADE_MS);
    this.pauseTimeoutId = window.setTimeout(() => {
      this.pauseTimeoutId = null;
      if (!this.shouldPlay && this.audio && !this.audio.paused) {
        this.audio.pause();
      }
    }, PAUSE_FADE_MS + 30);
  }

  public resume(): void {
    if (this.destroyed || !this.audio || !this.currentUrl) return;
    this.shouldPlay = true;
    this.clearPauseTimer();

    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }

    if (this.audio.paused) {
      this.applyImmediateGain(0);
      void this.audio
        .play()
        .then(() => {
          if (this.destroyed || !this.shouldPlay) return;
          this.fadeTo(this.getEffectiveTargetVolume(), 500);
        })
        .catch(() => {});
    } else {
      this.fadeTo(this.getEffectiveTargetVolume(), 500);
    }
  }

  public setMuted(muted: boolean): void {
    if (this.destroyed) return;
    this.muted = muted;

    if (!this.audio) return;

    if (muted) {
      this.fadeTo(0, MUTE_FADE_MS);
      window.setTimeout(() => {
        if (this.muted && this.audio) {
          this.audio.muted = true;
        }
      }, MUTE_FADE_MS + 20);
    } else {
      this.audio.muted = false;
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      if (this.shouldPlay && this.audio.paused && this.currentUrl) {
        this.applyImmediateGain(0);
        void this.audio
          .play()
          .then(() => {
            if (!this.muted && this.shouldPlay) {
              this.fadeTo(this.getEffectiveTargetVolume(), MUTE_FADE_MS + 180);
            }
          })
          .catch(() => {});
      } else {
        this.fadeTo(this.getEffectiveTargetVolume(), MUTE_FADE_MS + 180);
      }
    }
  }

  public duckForFinale(): void {
    if (this.destroyed) return;
    this.ducked = true;
    if (!this.muted && this.shouldPlay) {
      this.fadeTo(this.getEffectiveTargetVolume(), DUCK_FADE_MS);
    }
  }

  public restoreFromDuck(): void {
    if (this.destroyed) return;
    this.ducked = false;
    if (!this.muted && this.shouldPlay) {
      this.fadeTo(this.getEffectiveTargetVolume(), RESTORE_FADE_MS);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isDucked(): boolean {
    return this.ducked;
  }

  public isPlaying(): boolean {
    return Boolean(this.audio && !this.audio.paused && this.shouldPlay);
  }

  public setTargetVolume(volume: number, durationMs = 200): void {
    if (this.destroyed) return;
    this.targetVolume = clamp(volume, 0, 1);
    if (!this.muted && this.shouldPlay && this.audio && !this.audio.paused) {
      this.fadeTo(this.getEffectiveTargetVolume(), durationMs);
    }
  }

  public getCurrentUrl(): string | null {
    return this.currentUrl;
  }

  public getCurrentVolume(): number {
    return this.currentVolume;
  }

  public destroy(): void {
    this.destroyed = true;
    this.shouldPlay = false;
    this.clearPauseTimer();
    this.teardownAudioNodes();
  }
}
