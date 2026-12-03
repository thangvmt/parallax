import { NextRequest, NextResponse } from "next/server";
import { CoinGeckoApiError, getSolanaTokenOverview } from "@/lib/coingecko";
import {
  CoalescedCache,
  applyCacheHeaders,
  checkRateLimit,
  consumeUpstreamBudget,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { inspectSolanaAccount, isValidSolanaAddress } from "@/lib/solana";

export const maxDuration = 15;

interface ResolveResult {
  kind: "token" | "wallet";
  degraded: boolean;
}

const resolveCache = new CoalescedCache<ResolveResult>(500);

export async function GET(request: NextRequest) {
  const rl = checkRateLimit("resolve", getClientIp(request), 30);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isValidSolanaAddress(address)) {
    return noStoreJson(
      { error: "Please enter a valid Solana token mint or wallet address." },
      400
    );
  }

  const result = await resolveCache.getOrRun(address, async () => {
    const deadlineMs = Date.now() + 10_000;
    const inspection = await inspectSolanaAccount(
      address,
      Math.min(deadlineMs, Date.now() + 3_500)
    );

    if (inspection.kind === "mint") {
      return {
        cacheable: true,
        ttlMs: 120_000,
        value: { kind: "token", degraded: false },
      };
    }
    if (inspection.kind === "wallet") {
      return {
        cacheable: true,
        ttlMs: 120_000,
        value: { kind: "wallet", degraded: false },
      };
    }

    if (inspection.rpcErrored) {
      return {
        cacheable: false,
        ttlMs: 0,
        value: { kind: "wallet", degraded: true },
      };
    }

    const canFallbackToCg =
      deadlineMs - Date.now() >= 2_500 && consumeUpstreamBudget(1).allowed;
    if (canFallbackToCg) {
      try {
        const tokenRes = await getSolanaTokenOverview(address, {
          deadlineMs,
          allowRetry: false,
        });
        if (tokenRes.data?.data?.attributes?.address) {
          return {
            cacheable: true,
            ttlMs: 120_000,
            value: { kind: "token", degraded: false },
          };
        }
      } catch (err) {
        const transient = !(
          err instanceof CoinGeckoApiError &&
          (err.status === 400 || err.status === 404 || err.status === 422)
        );
        if (transient) {
          return {
            cacheable: false,
            ttlMs: 0,
            value: { kind: "wallet", degraded: true },
          };
        }
      }
    } else {
      return {
        cacheable: false,
        ttlMs: 0,
        value: { kind: "wallet", degraded: true },
      };
    }

    return {
      cacheable: true,
      ttlMs: 120_000,
      value: { kind: "wallet", degraded: false },
    };
  });

  if (result.degraded) {
    return noStoreJson({ address, kind: result.kind, degraded: true }, 200);
  }

  return applyCacheHeaders(
    NextResponse.json({ address, kind: result.kind }),
    300,
    600
  );
}
