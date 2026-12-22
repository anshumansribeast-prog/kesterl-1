import type { NextFunction, Request, Response } from 'express';

interface WindowBucket {
  timestamps: number[];
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  keyFn?: (req: Request) => string;
}

const allBuckets = new Map<string, WindowBucket>();

// Periodically evict stale keys every 5 minutes without keeping the event loop alive
const cleanupTimer = setInterval(() => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [key, bucket] of allBuckets.entries()) {
    const fresh = bucket.timestamps.filter((t) => t > cutoff);
    if (fresh.length === 0) {
      allBuckets.delete(key);
    } else {
      bucket.timestamps = fresh;
    }
  }
}, 5 * 60 * 1000);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

export function createRateLimiter(options: RateLimiterOptions) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const rawKey = options.keyFn
      ? options.keyFn(req)
      : req.ip || req.socket.remoteAddress || 'unknown';
    const bucketKey = `${options.keyPrefix}:${rawKey}`;

    const bucket = allBuckets.get(bucketKey) ?? { timestamps: [] };
    const windowStart = now - options.windowMs;
    bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart);

    if (bucket.timestamps.length >= options.maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec}s before trying again.`,
        retryAfterSec,
      });
      return;
    }

    bucket.timestamps.push(now);
    allBuckets.set(bucketKey, bucket);
    next();
  };
}

export function checkRateLimitManual(key: string, windowMs: number, maxRequests: number): boolean {
  const now = Date.now();
  const bucket = allBuckets.get(key) ?? { timestamps: [] };
  const windowStart = now - windowMs;
  bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart);
  if (bucket.timestamps.length >= maxRequests) {
    return false;
  }
  bucket.timestamps.push(now);
  allBuckets.set(key, bucket);
  return true;
}

export function resetRateLimitsForTests(): void {
  allBuckets.clear();
}
