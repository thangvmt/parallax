import { NextRequest } from "next/server";
import {
  CoinGeckoApiError,
  CoinGeckoConfigError,
  getSolanaPoolTradesRange,
  isCoinGeckoConfigured,
  RequestBudgetExceededError,
  toXrayTrace,
  UpstreamBudgetExceededError,
} from "@/lib/coingecko";
import { computeTickDelayReplay, type TickReplayResult } from "@/lib/forensics";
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

const tickReplayCache = new CoalescedCache<{
  replay: TickReplayResult;
  endpoint: string;
  fetchedAt: string;
  latencyMs: number;
  pooledCount: number;
}>(200);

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
    const cacheKey = `${pool}:${txHash}:${rawKind}:${walletPrice}`;
    const entry = await tickReplayCache.getOrRun(cacheKey, async () => {
      const deadlineMs = Date.now() + 9_000;
      const tradesRes = await getSolanaPoolTradesRange(pool, ts - 2, ts + 45, {
        deadlineMs,
        allowRetry: false,
      });
      const validated = validatePoolTradesPayload(tradesRes.data);
      if (!validated) {
        throw new Error("CoinGecko pool trades/range returned invalid payload.");
      }

      const replay = computeTickDelayReplay({
        txHash,
        swapTimestampSec: ts,
        kind: rawKind,
        tokenAddress: token,
        walletAddress: wallet,
        walletPriceUsd: walletPrice,
        poolTrades: validated.data,
        poolAddress: pool,
      });

      return {
        cacheable: true,
        ttlMs: 600_000,
        value: {
          replay,
          endpoint: tradesRes.endpoint,
          fetchedAt: tradesRes.fetchedAt,
          latencyMs: tradesRes.latencyMs,
          pooledCount: validated.data.length,
        },
      };
    });

    const xray = toXrayTrace(
      `Tick-Level Tape Replay (+2s/+5s/+10s · ${entry.pooledCount} swaps)`,
      "https://docs.coingecko.com/reference/pool-trades-contract-address",
      {
        endpoint: entry.endpoint,
        fetchedAt: entry.fetchedAt,
        latencyMs: entry.latencyMs,
      },
      `${entry.replay.poolTradesScanned} external pool trades scanned around tx`
    );

    return noStoreJson(
      {
        replay: entry.replay,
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
