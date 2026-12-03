import { type NextRequest, NextResponse } from "next/server";

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();
const MAX_BUCKETS = 2_000;

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

export function checkRateLimit(
  bucketName: string,
  ip: string,
  limit: number,
  windowMs = 60_000
): { allowed: boolean; remaining: number; resetSec: number } {
  const now = Date.now();
  const key = `${bucketName}:${ip}`;

  if (buckets.size > MAX_BUCKETS) {
    // Evict stale entries before unbounded growth
    for (const [k, entry] of buckets.entries()) {
      const fresh = entry.timestamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) {
        buckets.delete(k);
      } else {
        entry.timestamps = fresh;
      }
    }
  }

  const entry = buckets.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0] ?? now;
    const resetSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1_000));
    buckets.set(key, entry);
    return { allowed: false, remaining: 0, resetSec };
  }

  entry.timestamps.push(now);
  buckets.set(key, entry);
  return {
    allowed: true,
    remaining: Math.max(0, limit - entry.timestamps.length),
    resetSec: Math.ceil(windowMs / 1_000),
  };
}

export function rateLimitResponse(resetSec: number) {
  return NextResponse.json(
    {
      error: `Rate limit exceeded. Please wait ${resetSec}s before running another live audit.`,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(resetSec),
        "Cache-Control": "no-store",
      },
    }
  );
}

export function applyCacheHeaders<T>(
  response: NextResponse<T>,
  sMaxAgeSec: number,
  staleWhileRevalidateSec: number
): NextResponse<T> {
  response.headers.set(
    "Cache-Control",
    `public, s-maxage=${sMaxAgeSec}, stale-while-revalidate=${staleWhileRevalidateSec}`
  );
  return response;
}

export class TtlCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();
  private readonly maxEntries: number;

  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
  }

  get(key: string): T | undefined {
    const item = this.store.get(key);
    if (!item) return undefined;
    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return item.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}
