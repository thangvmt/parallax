import { NextRequest } from "next/server";
import type { PoolTradeItem } from "@/lib/coingecko-types";
import {
  CoinGeckoApiError,
  CoinGeckoConfigError,
  getSolanaPoolTradesRange,
  isCoinGeckoConfigured,
  RequestBudgetExceededError,
  toXrayTrace,
  UpstreamBudgetExceededError,
} from "@/lib/coingecko";
import { computeTickDelayReplay } from "@/lib/forensics";
import {
  acquireAuditSlot,
  checkRateLimit,
  checkSameOriginRequest,
  CoalescedCache,
  forbiddenOriginResponse,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { validatePoolTradesPayload } from "@/lib/schemas";
import { isValidSolanaAddress, isValidSolanaSignature } from "@/lib/solana";

export const maxDuration = 15;

const MAX_TICK_TAPE_PAGES = 5;

interface CachedTickTape {
  trades: PoolTradeItem[];
  truncated: boolean;
  windowIncomplete: boolean;
  pagesFetched: number;
  effectiveToSec: number;
  endpoint: string;
  fetchedAt: string;
  latencyMs: number;
}

let tickTapeCache = new CoalescedCache<CachedTickTape>(200);

export function resetTickTapeCacheForTests() {
  tickTapeCache = new CoalescedCache<CachedTickTape>(200);
}

function createTradeDedupeKey(item: PoolTradeItem, fallbackIdx: number): string {
  const id = typeof item.id === "string" ? item.id.trim() : "";
  if (id) return `id:${id}`;
  const attrs = item.attributes;
  return `${attrs?.tx_hash ?? "notx"}:${attrs?.block_timestamp ?? ""}:${attrs?.kind ?? ""}:${fallbackIdx}`;
}

export async function GET(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("tick-replay", getClientIp(request), 10);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  if (!isCoinGeckoConfigured()) {
    return noStoreJson(
      {
        error:
          "Tick-level +2s/+5s/+10s tape verification requires live COINGECKO_API_KEY (disabled in offline Zero-Key Demo Mode).",
        mode: "demo",
        demoMode: true,
      },
      503
    );
  }

  const wallet = request.nextUrl.searchParams.get("wallet")?.trim() ?? "";
  const pool = request.nextUrl.searchParams.get("pool")?.trim() ?? "";
  const token = request.nextUrl.searchParams.get("token")?.trim() ?? "";
  const txHash = request.nextUrl.searchParams.get("txHash")?.trim() ?? "";
  const rawKind = request.nextUrl.searchParams.get("kind")?.trim().toLowerCase() ?? "";
  const ts = Number(request.nextUrl.searchParams.get("ts")?.trim() ?? "");
  const walletPrice = Number(
    request.nextUrl.searchParams.get("walletPrice")?.trim() ?? ""
  );

  if (
    !isValidSolanaAddress(wallet) ||
    !isValidSolanaAddress(pool) ||
    !isValidSolanaAddress(token) ||
    !isValidSolanaSignature(txHash)
  ) {
    return noStoreJson(
      { error: "Invalid wallet, pool, token, or transaction signature." },
      400
    );
  }
  if (rawKind !== "buy" && rawKind !== "sell") {
    return noStoreJson({ error: "kind must be 'buy' or 'sell'." }, 400);
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !Number.isInteger(ts) ||
    ts > nowSec + 60 ||
    ts < nowSec - 180 * 86_400
  ) {
    return noStoreJson(
      { error: "Swap timestamp is out of supported 180-day window." },
      400
    );
  }
  if (!Number.isFinite(walletPrice) || walletPrice <= 0) {
    return noStoreJson({ error: "Invalid walletPrice." }, 400);
  }

  const releaseSlot = acquireAuditSlot();
  if (!releaseSlot) {
    const resp = noStoreJson(
      { error: "Tick tape verification capacity reached. Please retry shortly." },
      503
    );
    resp.headers.set("Retry-After", "3");
    return resp;
  }

  try {
    const effectiveToSec = Math.min(ts + 45, nowSec - 5);
    const fromSec = Math.min(ts - 2, effectiveToSec - 1);
    const tapeCacheKey = `${pool}:${fromSec}:${effectiveToSec}`;

    const tape = await tickTapeCache.getOrRun(tapeCacheKey, async () => {
      const deadlineMs = Date.now() + 9_000;
      const seenTrades = new Map<string, PoolTradeItem>();
      const seenCursors = new Set<string>();
      let cursor: string | null = null;
      let pagesFetched = 0;
      let truncated = false;
      let totalLatencyMs = 0;
      let endpoint = "";
      let fetchedAt = new Date().toISOString();

      for (let page = 1; page <= MAX_TICK_TAPE_PAGES; page++) {
        let tradesRes: Awaited<ReturnType<typeof getSolanaPoolTradesRange>>;
        try {
          tradesRes = await getSolanaPoolTradesRange(pool, fromSec, effectiveToSec, {
            deadlineMs,
            allowRetry: false,
            perPage: 300,
            cursor,
          });
        } catch (err) {
          if (page === 1) throw err;
          truncated = true;
          break;
        }

        const validated = validatePoolTradesPayload(tradesRes.data);
        if (!validated) {
          if (page === 1) {
            throw new Error("CoinGecko pool trades/range returned invalid payload.");
          }
          truncated = true;
          break;
        }

        pagesFetched += 1;
        totalLatencyMs += tradesRes.latencyMs;
        if (!endpoint) endpoint = tradesRes.endpoint;
        fetchedAt = tradesRes.fetchedAt;

        validated.data.forEach((item, idx) => {
          const dKey = createTradeDedupeKey(item, pagesFetched * 1000 + idx);
          if (!seenTrades.has(dKey)) {
            seenTrades.set(dKey, item);
          }
        });

        const nextCursor = validated.meta?.next_cursor ?? null;
        if (!nextCursor) {
          truncated = false;
          break;
        }
        if (
          seenCursors.has(nextCursor) ||
          page >= MAX_TICK_TAPE_PAGES ||
          deadlineMs - Date.now() < 1_500
        ) {
          truncated = true;
          break;
        }
        seenCursors.add(nextCursor);
        cursor = nextCursor;
      }

      const trades = Array.from(seenTrades.values());
      const windowIncomplete = effectiveToSec < ts + 25;
      const partial = truncated || windowIncomplete;

      return {
        cacheable: !partial,
        ttlMs: partial ? 0 : 600_000,
        value: {
          trades,
          truncated,
          windowIncomplete,
          pagesFetched,
          effectiveToSec,
          endpoint,
          fetchedAt,
          latencyMs: totalLatencyMs,
        },
      };
    });

    const replay = computeTickDelayReplay({
      txHash,
      swapTimestampSec: ts,
      kind: rawKind,
      tokenAddress: token,
      walletAddress: wallet,
      walletPriceUsd: walletPrice,
      poolTrades: tape.trades,
      poolAddress: pool,
      truncated: tape.truncated,
      windowIncomplete: tape.windowIncomplete,
      effectiveToSec: tape.effectiveToSec,
      pagesFetched: tape.pagesFetched,
    });

    const partialSuffix = replay.partial ? " · PARTIAL" : "";
    const xray = toXrayTrace(
      `Tick-Level Tape Replay (+2s/+5s/+10s · ${tape.trades.length} swaps, ${tape.pagesFetched}p${partialSuffix})`,
      "https://docs.coingecko.com/reference/pool-trades-contract-address",
      {
        endpoint: tape.endpoint,
        fetchedAt: tape.fetchedAt,
        latencyMs: tape.latencyMs,
      },
      `${replay.poolTradesScanned} external pool trades scanned around tx`
    );

    return noStoreJson(
      {
        replay,
        xray,
        mode: "live",
        demoMode: false,
      },
      200
    );
  } catch (err) {
    if (err instanceof UpstreamBudgetExceededError) {
      const resp = noStoreJson({ error: err.message }, 429);
      resp.headers.set("Retry-After", String(err.resetSec));
      return resp;
    }
    if (
      err instanceof RequestBudgetExceededError ||
      (err instanceof CoinGeckoApiError && err.status === 429)
    ) {
      return noStoreJson(
        { error: "Upstream CoinGecko rate budget reached. Please retry shortly." },
        503
      );
    }
    if (err instanceof CoinGeckoConfigError) {
      return noStoreJson({ error: err.message }, 503);
    }
    return noStoreJson(
      { error: "Failed to verify second-level pool trade tape for this swap." },
      502
    );
  } finally {
    releaseSlot();
  }
}
