/**
 * Monotonic requestAnimationFrame timeline clock for the 4-Act Wedding Movie.
 *
 * Scene sequence:
 *   gate -> opening (4000ms) -> slide[0..N-1] (slide.durationMs || default) -> finale
 *
 * Automatically pauses when `document.visibilityState === 'hidden'` and resumes
 * cleanly when the tab becomes visible again (unless the user explicitly paused).
 */

export const OPENING_DURATION_MS = 4000;

export type TimelineScene =
  | { kind: 'gate' }
  | { kind: 'opening'; durationMs: number }
  | { kind: 'slide'; slideIndex: number; durationMs: number }
  | { kind: 'finale' };

export interface TimelineSnapshot {
  scene: TimelineScene;
  /** Absolute index across all scenes: 0 = gate, 1 = opening, 2..N+1 = slides, N+2 = finale */
  sceneIndex: number;
  /** Number of timed movie scenes (1 opening + N slides) */
  totalTimedScenes: number;
  /** -1 for gate, 0 for opening, 1..N for slides, totalTimedScenes for finale */
  timedSceneIndex: number;
  /** Elapsed ms in the current timed scene */
  elapsedMs: number;
  /** Total duration ms of the current timed scene (0 for gate/finale) */
  durationMs: number;
  /** 0..1 progress within the current timed scene */
  progress: number;
  isPlaying: boolean;
  wasAutoPaused: boolean;
}

export type TimelineListener = (snapshot: TimelineSnapshot) => void;

export interface TimelineOptions {
  slideDurationsMs: number[];
  openingDurationMs?: number;
  onVisibilityPauseChange?: (hiddenPaused: boolean) => void;
}

export class TimelineEngine {
  private scenes: TimelineScene[] = [];
  private openingDurationMs: number;
  private sceneIndex = 0;
  private elapsedMs = 0;
  private isPlaying = false;
  private wasAutoPaused = false;
  private lastTickTime: number | null = null;
  private rafId: number | null = null;
  private listeners = new Set<TimelineListener>();
  private onVisibilityPauseChange?: (hiddenPaused: boolean) => void;
  private destroyed = false;

  constructor(options: TimelineOptions) {
    this.openingDurationMs = options.openingDurationMs ?? OPENING_DURATION_MS;
    this.onVisibilityPauseChange = options.onVisibilityPauseChange;
    this.scenes = this.buildScenes(options.slideDurationsMs);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private buildScenes(slideDurationsMs: number[]): TimelineScene[] {
    const list: TimelineScene[] = [
      { kind: 'gate' },
      { kind: 'opening', durationMs: this.openingDurationMs },
    ];
    slideDurationsMs.forEach((durationMs, slideIndex) => {
      list.push({
        kind: 'slide',
        slideIndex,
        durationMs: Math.max(2000, durationMs),
      });
    });
    list.push({ kind: 'finale' });
    return list;
  }

  private handleVisibilityChange = () => {
    if (this.destroyed) return;
    if (document.visibilityState === 'hidden') {
      if (this.isPlaying) {
        this.wasAutoPaused = true;
        this.isPlaying = false;
        this.stopLoop();
        this.emit();
        this.onVisibilityPauseChange?.(true);
      }
    } else if (document.visibilityState === 'visible') {
      if (this.wasAutoPaused) {
        this.wasAutoPaused = false;
        const current = this.scenes[this.sceneIndex];
        if (current && (current.kind === 'opening' || current.kind === 'slide')) {
          this.isPlaying = true;
          this.lastTickTime = performance.now();
          this.startLoop();
        }
        this.emit();
        this.onVisibilityPauseChange?.(false);
      }
    }
  };

  private getCurrentDurationMs(): number {
    const current = this.scenes[this.sceneIndex];
    if (!current) return 0;
    if (current.kind === 'opening' || current.kind === 'slide') {
      return current.durationMs;
    }
    return 0;
  }

  private startLoop(): void {
    if (this.rafId !== null || this.destroyed) return;
    this.lastTickTime = performance.now();
    const tick = (now: number) => {
      if (this.destroyed || !this.isPlaying) {
        this.rafId = null;
        return;
      }

      const delta = this.lastTickTime !== null ? Math.max(0, Math.min(250, now - this.lastTickTime)) : 0;
      this.lastTickTime = now;

      const current = this.scenes[this.sceneIndex];
      if (!current || current.kind === 'gate' || current.kind === 'finale') {
        this.isPlaying = false;
        this.rafId = null;
        this.emit();
        return;
      }

      this.elapsedMs += delta;

      if (this.elapsedMs >= current.durationMs) {
        const nextIndex = this.sceneIndex + 1;
        if (nextIndex < this.scenes.length) {
          this.sceneIndex = nextIndex;
          this.elapsedMs = 0;
          const nextScene = this.scenes[this.sceneIndex];
          if (nextScene.kind === 'finale') {
            this.isPlaying = false;
            this.rafId = null;
            this.emit();
            return;
          }
        } else {
          this.isPlaying = false;
          this.rafId = null;
          this.emit();
          return;
        }
      }

      this.emit();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTickTime = null;
  }

  public getSnapshot(): TimelineSnapshot {
    const scene = this.scenes[this.sceneIndex] ?? { kind: 'gate' };
    const totalTimedScenes = Math.max(1, this.scenes.length - 2); // exclude gate & finale
    let timedSceneIndex = -1;
    if (scene.kind === 'opening') {
      timedSceneIndex = 0;
    } else if (scene.kind === 'slide') {
      timedSceneIndex = scene.slideIndex + 1;
    } else if (scene.kind === 'finale') {
      timedSceneIndex = totalTimedScenes;
    }

    const durationMs = this.getCurrentDurationMs();
    const progress =
      durationMs > 0 ? Math.min(1, Math.max(0, this.elapsedMs / durationMs)) : scene.kind === 'finale' ? 1 : 0;

    return {
      scene,
      sceneIndex: this.sceneIndex,
      totalTimedScenes,
      timedSceneIndex,
      elapsedMs: this.elapsedMs,
      durationMs,
      progress,
      isPlaying: this.isPlaying,
      wasAutoPaused: this.wasAutoPaused,
    };
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  public subscribe(listener: TimelineListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public play(): void {
    if (this.destroyed) return;
    this.wasAutoPaused = false;
    const current = this.scenes[this.sceneIndex];

    if (!current || current.kind === 'gate' || current.kind === 'finale') {
      this.sceneIndex = 1; // opening
      this.elapsedMs = 0;
    }

    this.isPlaying = true;
    this.startLoop();
    this.emit();
  }

  public pause(): void {
    if (this.destroyed) return;
    this.wasAutoPaused = false;
    this.isPlaying = false;
    this.stopLoop();
    this.emit();
  }

  public togglePlayPause(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public nextScene(): void {
    if (this.destroyed) return;
    const nextIndex = Math.min(this.scenes.length - 1, this.sceneIndex + 1);
    if (nextIndex === this.sceneIndex) return;

    this.sceneIndex = nextIndex;
    this.elapsedMs = 0;

    const next = this.scenes[this.sceneIndex];
    if (next.kind === 'finale') {
      this.isPlaying = false;
      this.stopLoop();
    } else if (this.isPlaying) {
      this.lastTickTime = performance.now();
    }
    this.emit();
  }

  public prevScene(): void {
    if (this.destroyed) return;
    // Stay inside movie acts (min index 1 = opening) once past the gate
    const minIndex = this.sceneIndex > 0 ? 1 : 0;
    const prevIndex = Math.max(minIndex, this.sceneIndex - 1);

    this.sceneIndex = prevIndex;
    this.elapsedMs = 0;

    const target = this.scenes[this.sceneIndex];
    if (target.kind === 'opening' || target.kind === 'slide') {
      if (this.isPlaying) {
        this.lastTickTime = performance.now();
        this.startLoop();
      }
    }
    this.emit();
  }

  public skipToFinale(): void {
    if (this.destroyed) return;
    this.wasAutoPaused = false;
    this.sceneIndex = this.scenes.length - 1;
    this.elapsedMs = 0;
    this.isPlaying = false;
    this.stopLoop();
    this.emit();
  }

  public replay(): void {
    if (this.destroyed) return;
    this.wasAutoPaused = false;
    this.sceneIndex = 1; // Act 1: Opening Title
    this.elapsedMs = 0;
    this.isPlaying = true;
    this.startLoop();
    this.emit();
  }

  public updateSlides(slideDurationsMs: number[]): void {
    if (this.destroyed) return;
    const prevScene = this.scenes[this.sceneIndex];
    this.scenes = this.buildScenes(slideDurationsMs);

    if (prevScene?.kind === 'finale') {
      this.sceneIndex = this.scenes.length - 1;
    } else if (this.sceneIndex >= this.scenes.length) {
      this.sceneIndex = this.scenes.length - 1;
    }
    this.emit();
  }

  public destroy(): void {
    this.destroyed = true;
    this.stopLoop();
    this.listeners.clear();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }
}
