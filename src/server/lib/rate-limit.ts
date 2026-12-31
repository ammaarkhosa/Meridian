import "server-only";

type BucketEntry = {
  timestamps: number[];
};

export type RateLimitResult = {
  ok: boolean;
  limit: number;
  remaining: number;
  retryAfterSec: number;
};

const globalStore = globalThis as unknown as {
  __meridianRateLimitBuckets?: Map<string, BucketEntry>;
  __meridianRateLimitLastSweep?: number;
};

function getBuckets(): Map<string, BucketEntry> {
  if (!globalStore.__meridianRateLimitBuckets) {
    globalStore.__meridianRateLimitBuckets = new Map();
  }
  return globalStore.__meridianRateLimitBuckets;
}

function sweepStaleBuckets(now: number, maxWindowMs: number) {
  const lastSweep = globalStore.__meridianRateLimitLastSweep ?? 0;
  if (now - lastSweep < 60_000) return;
  globalStore.__meridianRateLimitLastSweep = now;

  const buckets = getBuckets();
  if (buckets.size < 200) return;

  for (const [key, entry] of buckets.entries()) {
    const latest = entry.timestamps[entry.timestamps.length - 1] ?? 0;
    if (now - latest > maxWindowMs) {
      buckets.delete(key);
    }
  }
}

/**
 * Sliding-window rate limiter scoped per route bucket + user/IP identifier.
 * Guards serverless endpoints against abuse, scraping, and brute-force bursts.
 */
export function checkRateLimit(params: {
  bucket: string;
  identifier: string;
  limit: number;
  windowMs: number;
}): RateLimitResult {
  const now = Date.now();
  const windowStart = now - params.windowMs;
  const key = `${params.bucket}:${params.identifier}`;
  const buckets = getBuckets();

  sweepStaleBuckets(now, Math.max(params.windowMs, 15 * 60_000));

  const existing = buckets.get(key);
  const recent = existing ? existing.timestamps.filter((ts) => ts > windowStart) : [];

  if (recent.length >= params.limit) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + params.windowMs - now) / 1000));
    buckets.set(key, { timestamps: recent });
    return {
      ok: false,
      limit: params.limit,
      remaining: 0,
      retryAfterSec,
    };
  }

  recent.push(now);
  buckets.set(key, { timestamps: recent });

  return {
    ok: true,
    limit: params.limit,
    remaining: Math.max(0, params.limit - recent.length),
    retryAfterSec: 0,
  };
}

export function getClientIdentifier(request: Request, fallback = "anonymous"): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first && first.length <= 64) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 64) return realIp;
  return fallback;
}
