import { createHash, createHmac } from "node:crypto";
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

export class UpstreamBudgetExceededError extends Error {
  readonly resetSec: number;

  constructor(
    resetSec = 10,
    message = `Shared API budget reached. Please wait ${resetSec}s and retry.`
  ) {
    super(message);
    this.name = "UpstreamBudgetExceededError";
    this.resetSec = resetSec;
  }
}

export interface SharedBudgetResult {
  allowed: boolean;
  remaining: number;
  resetSec: number;
  backend: "redis" | "local" | "redis_error" | "unconfigured_fail_closed";
}

function readPositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function isDisallowedPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "::" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd")
  ) {
    return true;
  }

  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }

  return false;
}

export function validateUpstashRestUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid UPSTASH_REDIS_REST_URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("UPSTASH_REDIS_REST_URL must use https://.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error(
      "UPSTASH_REDIS_REST_URL must not contain credentials, query params, or fragments."
    );
  }
  if (isDisallowedPrivateHost(parsed.hostname)) {
    throw new Error("UPSTASH_REDIS_REST_URL host is not permitted.");
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.origin}${cleanPath}`;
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
    for (const [k, item] of buckets.entries()) {
      const fresh = item.timestamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) {
        buckets.delete(k);
      } else {
        item.timestamps = fresh;
      }
    }
    while (buckets.size >= MAX_BUCKETS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  }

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

export function getUpstashCredentials(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim() ||
    "";
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim() ||
    "";
  if (!url || !token) {
    return null;
  }
  return { url, token };
}

export function isSharedBudgetConfigured(): boolean {
  return Boolean(getUpstashCredentials());
}

export async function consumeSharedUpstreamBudget(
  cost = 1,
  maxPerMin = readPositiveIntEnv("COINGECKO_BUDGET_PER_MIN", 180),
  deadlineMs?: number
): Promise<SharedBudgetResult> {
  const safeCost = Math.max(1, Math.round(cost));
  const upstashCreds = getUpstashCredentials();
  const requireShared = process.env.PARALLAX_REQUIRE_SHARED_BUDGET === "true";

  if (upstashCreds) {
    const { url: upstashUrlRaw, token: upstashToken } = upstashCreds;
    try {
      const cleanUrl = validateUpstashRestUrl(upstashUrlRaw);
      const remainingMs =
        deadlineMs !== undefined ? deadlineMs - Date.now() : 1_500;
      if (remainingMs < 500) {
        if (requireShared) {
          return {
            allowed: false,
            remaining: 0,
            resetSec: 5,
            backend: "redis_error",
          };
        }
        return {
          ...consumeUpstreamBudget(safeCost, maxPerMin),
          backend: "local",
        };
      }

      const timeoutMs = Math.min(1_500, remainingMs);
      const minuteBucket = Math.floor(Date.now() / 60_000);
      const key = `parallax:cg:min:${minuteBucket}`;
      const resetSec = Math.max(1, 60 - (Math.floor(Date.now() / 1_000) % 60));

      const res = await fetch(`${cleanUrl}/multi-exec`, {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        headers: {
          authorization: `Bearer ${upstashToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify([
          ["INCRBY", key, safeCost],
          ["EXPIRE", key, 65, "NX"],
        ]),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.ok) {
        const json = (await res.json()) as unknown;
        if (Array.isArray(json) && json.length >= 2) {
          const first = json[0] as { result?: unknown; error?: unknown } | null;
          const second = json[1] as { result?: unknown; error?: unknown } | null;
          const count = Number(first?.result);
          const expireResult = Number(second?.result);
          const firstOk = Boolean(
            first && !first.error && Number.isFinite(count) && count >= safeCost
          );
          const secondOk = Boolean(
            second &&
              !second.error &&
              (expireResult === 0 || expireResult === 1)
          );
          if (firstOk && secondOk) {
            return {
              allowed: count <= maxPerMin,
              remaining: Math.max(0, maxPerMin - count),
              resetSec,
              backend: "redis",
            };
          }
        }
      }
    } catch {
      // Handled below via fail-closed flag or local fallback
    }

    if (requireShared) {
      return {
        allowed: false,
        remaining: 0,
        resetSec: 5,
        backend: "redis_error",
      };
    }
    return {
      ...consumeUpstreamBudget(safeCost, maxPerMin),
      backend: "local",
    };
  }

  if (requireShared) {
    return {
      allowed: false,
      remaining: 0,
      resetSec: 5,
      backend: "unconfigured_fail_closed",
    };
  }

  return {
    ...consumeUpstreamBudget(safeCost, maxPerMin),
    backend: "local",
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

function extractHttpHost(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.host.toLowerCase();
  } catch {
    return null;
  }
}

function isLocalHostValue(host: string): boolean {
  return (
    host === "localhost" ||
    host.startsWith("localhost:") ||
    host === "127.0.0.1" ||
    host.startsWith("127.0.0.1:") ||
    host === "[::1]" ||
    host.startsWith("[::1]:") ||
    host === "::1"
  );
}

export function checkSameOriginRequest(
  request: NextRequest,
  options?: { enforce?: boolean }
): { allowed: boolean; reason?: string } {
  const shouldEnforce =
    options?.enforce ??
    ((process.env.VERCEL === "1" || process.env.NODE_ENV === "production") &&
      process.env.PARALLAX_ALLOW_DIRECT_API !== "true");
  if (!shouldEnforce) {
    return { allowed: true };
  }

  const expectedHosts = new Set<string>();
  const xForwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (xForwardedHost) expectedHosts.add(xForwardedHost);

  const hostHeader = request.headers.get("host")?.trim().toLowerCase();
  if (hostHeader) expectedHosts.add(hostHeader);

  const nextHost = request.nextUrl?.host?.trim().toLowerCase();
  if (nextHost) expectedHosts.add(nextHost);

  const extraHosts = process.env.PARALLAX_ALLOWED_HOSTS;
  if (extraHosts) {
    for (const entry of extraHosts.split(",")) {
      const cleaned = entry.trim().toLowerCase();
      if (cleaned) expectedHosts.add(cleaned);
    }
  }

  if (process.env.VERCEL !== "1") {
    for (const candidate of [nextHost, hostHeader]) {
      if (candidate && isLocalHostValue(candidate)) {
        return { allowed: true };
      }
    }
  }

  const origin = request.headers.get("origin")?.trim() ?? "";
  const referer = request.headers.get("referer")?.trim() ?? "";
  const secFetchSite =
    request.headers.get("sec-fetch-site")?.trim().toLowerCase() ?? "";

  if (origin) {
    const originHost = extractHttpHost(origin);
    if (!originHost || !expectedHosts.has(originHost)) {
      return { allowed: false, reason: "origin_mismatch" };
    }
  }

  if (referer) {
    const refererHost = extractHttpHost(referer);
    if (!refererHost || !expectedHosts.has(refererHost)) {
      return { allowed: false, reason: "referer_mismatch" };
    }
  }

  if (secFetchSite && secFetchSite !== "same-origin") {
    return { allowed: false, reason: "sec_fetch_site_blocked" };
  }

  const hasProof =
    secFetchSite === "same-origin" || Boolean(origin) || Boolean(referer);
  if (!hasProof) {
    return { allowed: false, reason: "missing_origin_proof" };
  }

  return { allowed: true };
}

export function forbiddenOriginResponse() {
  return noStoreJson(
    { error: "Direct API access is restricted to the Parallax web app." },
    403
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
  const browserMaxAge = Math.max(0, Math.min(60, Math.round(sMaxAgeSec)));
  const swr = Math.max(0, Math.round(staleWhileRevalidateSec));
  response.headers.set(
    "Cache-Control",
    `private, max-age=${browserMaxAge}, stale-while-revalidate=${swr}`
  );
  response.headers.set("Vary", "Origin, Referer, Sec-Fetch-Site");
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

export interface CoalescedCacheOptions<T> {
  sharedNamespace?: string;
  sharedTtlSec?: number;
  maxSharedBytes?: number;
  validateShared?: (value: unknown) => value is T;
}

export interface CoalescedCacheLoadResult<T> {
  value: T;
  cacheable: boolean;
  ttlMs: number;
  shareInRedis?: boolean;
}

export class CoalescedCache<T> {
  private readonly cache: TtlCache<T>;
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly maxInFlight = 200;
  private readonly sharedNamespace?: string;
  private readonly sharedTtlSec: number;
  private readonly maxSharedBytes: number;
  private readonly validateShared?: (value: unknown) => value is T;

  constructor(maxEntries = 200, options?: CoalescedCacheOptions<T>) {
    this.cache = new TtlCache<T>(maxEntries);
    this.sharedNamespace = options?.sharedNamespace;
    this.sharedTtlSec = options?.sharedTtlSec ?? 120;
    this.maxSharedBytes = options?.maxSharedBytes ?? 220_000;
    this.validateShared = options?.validateShared;
  }

  private getRedisKey(key: string): string | null {
    if (!this.sharedNamespace) return null;
    const digest = createHash("sha256").update(key).digest("hex").slice(0, 32);
    return `parallax:cache:${this.sharedNamespace}:${digest}`;
  }

  private async readSharedRedis(key: string): Promise<T | undefined> {
    const redisKey = this.getRedisKey(key);
    const creds = getUpstashCredentials();
    if (!redisKey || !creds) {
      return undefined;
    }

    try {
      const cleanUrl = validateUpstashRestUrl(creds.url);
      const res = await fetch(cleanUrl, {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        headers: {
          authorization: `Bearer ${creds.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(["GET", redisKey]),
        signal: AbortSignal.timeout(900),
      });
      if (!res.ok) return undefined;
      const json = (await res.json()) as { result?: unknown; error?: unknown } | null;
      if (!json || json.error || typeof json.result !== "string") {
        return undefined;
      }
      const parsed: unknown = JSON.parse(json.result);
      if (this.validateShared && !this.validateShared(parsed)) {
        return undefined;
      }
      return parsed as T;
    } catch {
      return undefined;
    }
  }

  private async writeSharedRedis(key: string, value: T, ttlSec: number): Promise<void> {
    const redisKey = this.getRedisKey(key);
    const creds = getUpstashCredentials();
    if (!redisKey || !creds || ttlSec <= 0) {
      return;
    }

    try {
      const serialized = JSON.stringify(value);
      if (!serialized || Buffer.byteLength(serialized, "utf8") > this.maxSharedBytes) {
        return;
      }
      const cleanUrl = validateUpstashRestUrl(creds.url);
      await fetch(cleanUrl, {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        headers: {
          authorization: `Bearer ${creds.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(["SET", redisKey, serialized, "EX", Math.max(10, Math.round(ttlSec))]),
        signal: AbortSignal.timeout(900),
      });
    } catch {
      // L2 write errors must never break the live response path
    }
  }

  async getOrRun(
    key: string,
    loader: () => Promise<CoalescedCacheLoadResult<T>>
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
        const sharedHit = await this.readSharedRedis(key);
        if (sharedHit !== undefined) {
          this.cache.set(key, sharedHit, Math.min(this.sharedTtlSec * 1_000, 45_000));
          return sharedHit;
        }

        const res = await loader();
        if (res.cacheable && res.ttlMs > 0) {
          this.cache.set(key, res.value, res.ttlMs);
          if (res.shareInRedis ?? true) {
            await this.writeSharedRedis(key, res.value, this.sharedTtlSec);
          }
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

export type UsageMetricRoute =
  | "audit_wallet"
  | "audit_token"
  | "quote"
  | "resolve"
  | "search"
  | "solana_execution"
  | "simulate"
  | "tick_replay"
  | "trending"
  | "tx_verify"
  | "unmask";

export type UsageMetricOutcome = "ok" | "error" | "blocked_403" | "rate_limited";

export interface UsageMetricEvent {
  route: UsageMetricRoute;
  outcome: UsageMetricOutcome;
  target?: string;
}

const STATS_TTL_SEC = 2_592_000;
const COUNTRY_CODE_RE = /^[A-Z]{2}$/;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]+/g;

export async function recordUsageMetric(
  request: NextRequest,
  event: UsageMetricEvent
): Promise<void> {
  const creds = getUpstashCredentials();
  if (!creds) {
    return;
  }

  try {
    const cleanUrl = validateUpstashRestUrl(creds.url);
    const nowIso = new Date().toISOString();
    const day = nowIso.slice(0, 10);
    const hmacKey = process.env.USAGE_METRIC_SALT?.trim() || creds.token;
    const visitorHash = createHmac("sha256", hmacKey)
      .update(`${day}:${getClientIp(request)}`)
      .digest("hex")
      .slice(0, 12);
    const rawCountry =
      request.headers.get("x-vercel-ip-country")?.trim().toUpperCase() ?? "";
    const country = COUNTRY_CODE_RE.test(rawCountry) ? rawCountry : "XX";

    const rawTarget =
      event.outcome === "ok" && typeof event.target === "string"
        ? event.target.replace(CONTROL_CHARS_RE, " ").trim().slice(0, 64)
        : "";
    const safeTarget = rawTarget.length > 0 ? rawTarget : undefined;

    const dailyKey = `parallax:stats:daily:${day}`;
    const visitorsKey = `parallax:stats:visitors:${day}`;
    const recentKey = "parallax:stats:recent";

    const commands: Array<Array<string | number>> = [
      ["HINCRBY", dailyKey, "total", 1],
      ["HINCRBY", dailyKey, `route:${event.route}`, 1],
      ["HINCRBY", dailyKey, `outcome:${event.outcome}`, 1],
      ["HINCRBY", dailyKey, `country:${country}`, 1],
      ["EXPIRE", dailyKey, STATS_TTL_SEC],
      ["PFADD", visitorsKey, visitorHash],
      ["EXPIRE", visitorsKey, STATS_TTL_SEC],
    ];

    if (safeTarget) {
      const targetsKey = `parallax:stats:targets:${day}`;
      commands.push(
        ["ZINCRBY", targetsKey, 1, `${event.route}:${safeTarget}`],
        ["EXPIRE", targetsKey, STATS_TTL_SEC]
      );
    }

    commands.push(
      [
        "LPUSH",
        recentKey,
        JSON.stringify({
          ts: nowIso,
          route: event.route,
          outcome: event.outcome,
          country,
          visitor: visitorHash.slice(0, 8),
        }),
      ],
      ["LTRIM", recentKey, 0, 99],
      ["EXPIRE", recentKey, STATS_TTL_SEC]
    );

    await fetch(`${cleanUrl}/pipeline`, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: {
        authorization: `Bearer ${creds.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(600),
    });
  } catch {
    // Telemetry must never break live routes
  }
}
