import type { Slide } from '@wedding/shared';

/**
 * Stutter-free image preloader with `img.decode()` and timeout safety.
 *
 * Preloads the first 2 slides behind Act 0 (Curtain Gate) and maintains
 * a 3-slide lookahead window during Act 2 playback.
 */
export class PreloadManager {
  private inflight = new Map<string, Promise<void>>();
  private decoded = new Set<string>();
  private images = new Map<string, HTMLImageElement>();

  /**
   * Loads and decodes a single image URL with a hard timeout so slow or broken
   * network responses never stall the movie timeline.
   */
  public preloadUrl(url: string, timeoutMs = 2500): Promise<void> {
    if (!url) return Promise.resolve();
    if (this.decoded.has(url)) return Promise.resolve();

    const existing = this.inflight.get(url);
    if (existing) return existing;

    const loadPromise = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.inflight.delete(url);
        resolve();
      };

      const timer = window.setTimeout(done, timeoutMs);

      const img = new Image();
      img.decoding = 'async';
      this.images.set(url, img);

      const finishDecode = () => {
        if (typeof img.decode === 'function') {
          img
            .decode()
            .then(() => {
              this.decoded.add(url);
              done();
            })
            .catch(() => {
              // Decode may reject for SVGs or already-decoded images; still mark ready
              this.decoded.add(url);
              done();
            });
        } else {
          this.decoded.add(url);
          done();
        }
      };

      img.onload = finishDecode;
      img.onerror = done;
      img.src = url;

      if (img.complete && img.naturalWidth > 0) {
        finishDecode();
      }
    });

    this.inflight.set(url, loadPromise);
    return loadPromise;
  }

  /**
   * Preloads the first `count` slides (default 2) behind Act 0.
   */
  public preloadInitial(slides: Slide[], count = 2, timeoutMs = 2500): Promise<void> {
    const urls = slides
      .slice(0, count)
      .map((s) => s.imageFullUrl)
      .filter(Boolean);
    if (urls.length === 0) return Promise.resolve();
    return Promise.all(urls.map((u) => this.preloadUrl(u, timeoutMs))).then(() => undefined);
  }

  /**
   * Maintains a lookahead window (default 3 upcoming slides) starting at `currentSlideIndex`.
   */
  public ensureLookahead(slides: Slide[], currentSlideIndex: number, windowSize = 3): void {
    const start = Math.max(0, currentSlideIndex);
    const end = Math.min(slides.length, start + windowSize + 1);
    for (let i = start; i < end; i += 1) {
      const url = slides[i]?.imageFullUrl;
      if (url && !this.decoded.has(url)) {
        void this.preloadUrl(url, 4000);
      }
    }
  }

  public isLoaded(url: string): boolean {
    return this.decoded.has(url);
  }

  public clear(): void {
    this.inflight.clear();
    this.decoded.clear();
    this.images.clear();
  }
}
