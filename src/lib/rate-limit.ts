import { type NextRequest, NextResponse } from "next/server";

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();
const MAX_BUCKETS = 2_000;

interface BudgetRecord {
  ts: number;
  cost: number;
}

const upstreamBudgetWindow: BudgetRecord[] = [];
let activeAuditSlots = 0;

function readPositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function getClientIp(request: NextRequest): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) {
    const first = vercelIp.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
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

  const existing = buckets.get(key);
  const entry: BucketEntry = existing ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);

  if (!existing && buckets.size >= MAX_BUCKETS) {
    // Sweep expired buckets first
    for (const [k, item] of buckets.entries()) {
      const fresh = item.timestamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) {
        buckets.delete(k);
      } else {
        item.timestamps = fresh;
      }
    }
    // Enforce hard cap via LRU eviction if still full
    while (buckets.size >= MAX_BUCKETS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  }

  // Refresh LRU order on access
  if (existing) {
    buckets.delete(key);
  }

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

export function getRateLimitBucketCount(): number {
  return buckets.size;
}

export function resetRateLimitStateForTests(): void {
  buckets.clear();
  upstreamBudgetWindow.length = 0;
  activeAuditSlots = 0;
}

export function consumeUpstreamBudget(
  cost = 1,
  maxPerMin = readPositiveIntEnv("COINGECKO_BUDGET_PER_MIN", 180),
  windowMs = 60_000
): { allowed: boolean; remaining: number; resetSec: number } {
  const now = Date.now();
  const safeCost = Math.max(0, Math.round(cost));

  while (
    upstreamBudgetWindow.length > 0 &&
    now - upstreamBudgetWindow[0].ts >= windowMs
  ) {
    upstreamBudgetWindow.shift();
  }

  const used = upstreamBudgetWindow.reduce((sum, rec) => sum + rec.cost, 0);
  if (used + safeCost > maxPerMin) {
    const oldestTs = upstreamBudgetWindow[0]?.ts ?? now;
    const resetSec = Math.max(1, Math.ceil((oldestTs + windowMs - now) / 1_000));
    return {
      allowed: false,
      remaining: Math.max(0, maxPerMin - used),
      resetSec,
    };
  }

  if (safeCost > 0) {
    upstreamBudgetWindow.push({ ts: now, cost: safeCost });
  }
  return {
    allowed: true,
    remaining: Math.max(0, maxPerMin - used - safeCost),
    resetSec: Math.ceil(windowMs / 1_000),
  };
}

export function acquireAuditSlot(
  maxConcurrent = readPositiveIntEnv("PARALLAX_MAX_CONCURRENT_AUDITS", 12)
): (() => void) | null {
  if (activeAuditSlots >= maxConcurrent) {
    return null;
  }
  activeAuditSlots += 1;
  let released = false;
  return () => {
    if (!released) {
      released = true;
      activeAuditSlots = Math.max(0, activeAuditSlots - 1);
    }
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

export function noStoreJson<T>(body: T, status = 200): NextResponse<T> {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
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
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

export class CoalescedCache<T> {
  private readonly cache: TtlCache<T>;
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly maxInFlight = 200;

  constructor(maxEntries = 200) {
    this.cache = new TtlCache<T>(maxEntries);
  }

  async getOrRun(
    key: string,
    loader: () => Promise<{ value: T; cacheable: boolean; ttlMs: number }>
  ): Promise<T> {
    const cached = this.cache.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const existing = this.inFlight.get(key);
    if (existing) {
      return existing;
    }

    const runPromise = (async () => {
      try {
        const res = await loader();
        if (res.cacheable && res.ttlMs > 0) {
          this.cache.set(key, res.value, res.ttlMs);
        }
        return res.value;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    if (this.inFlight.size < this.maxInFlight) {
      this.inFlight.set(key, runPromise);
    }
    return runPromise;
  }
}
