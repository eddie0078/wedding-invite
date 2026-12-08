import type { Request, RequestHandler } from 'express';

export interface RateLimitOptions {
  /** Sliding window size in milliseconds */
  windowMs: number;
  /** Maximum number of requests allowed per key within windowMs */
  max: number;
  /** Namespace prefix to separate rate limit buckets across routes */
  keyPrefix?: string;
  /** Custom JSON error message returned on HTTP 429 */
  message?: string;
  /** Explicitly enable/disable limiter; defaults to disabled when NODE_ENV=test or RATE_LIMIT_DISABLED=true */
  enabled?: boolean;
  /** Optional custom client identifier function */
  keyGenerator?: (req: Request) => string;
}

export function isRateLimitEnabled(explicit?: boolean): boolean {
  if (explicit !== undefined) return explicit;
  if (process.env.RATE_LIMIT_DISABLED === 'true' || process.env.RATE_LIMIT_DISABLED === '1') {
    return false;
  }
  if (process.env.NODE_ENV === 'test') {
    return false;
  }
  return true;
}

export function parsePositiveIntEnv(envName: string, fallback: number): number {
  const raw = process.env[envName];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Zero-dependency in-memory sliding-window rate limiter middleware.
 * Respects Express `trust proxy` via `req.ip`.
 */
export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  const {
    windowMs,
    max,
    keyPrefix = 'rl',
    message = 'Too many requests, please try again later.',
    enabled,
    keyGenerator,
  } = options;

  const hits = new Map<string, number[]>();

  // Periodically evict stale entries so memory stays bounded in long-running processes
  const cleanupIntervalMs = Math.max(windowMs, 60_000);
  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, active);
      }
    }
  }, cleanupIntervalMs);
  cleanupTimer.unref();

  return (req, res, next) => {
    if (!isRateLimitEnabled(enabled)) {
      next();
      return;
    }

    const clientId = keyGenerator
      ? keyGenerator(req)
      : req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${clientId}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    const existing = hits.get(key);
    const active = existing ? existing.filter((ts) => ts > cutoff) : [];

    if (active.length >= max) {
      const oldestInWindow = active[0] ?? now;
      const resetAtMs = oldestInWindow + windowMs;
      const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - now) / 1000));

      hits.set(key, active);
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(resetAtMs / 1000)));
      res.status(429).json({ error: message });
      return;
    }

    active.push(now);
    hits.set(key, active);

    const remaining = Math.max(0, max - active.length);
    const resetAtMs = (active[0] ?? now) + windowMs;
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(resetAtMs / 1000)));

    next();
  };
}
