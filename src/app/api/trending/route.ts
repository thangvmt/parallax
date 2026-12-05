import { NextRequest, NextResponse } from "next/server";
import {
  type ApiXrayTrace,
  CoinGeckoApiError,
  CoinGeckoConfigError,
  RequestBudgetExceededError,
  UpstreamBudgetExceededError,
  getSolanaMegafilterPools,
  isCoinGeckoConfigured,
  toXrayTrace,
} from "@/lib/coingecko";
import {
  parseNum,
  sanitizeDisplayText,
  sanitizeImageUrl,
} from "@/lib/forensics";
import {
  CoalescedCache,
  applyCacheHeaders,
  checkRateLimit,
  checkSameOriginRequest,
  forbiddenOriginResponse,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
  recordUsageMetric,
} from "@/lib/rate-limit";
import { getDemoTrending } from "@/lib/reality-index";
import { validateMegafilterPayload } from "@/lib/schemas";

export const maxDuration = 30;

export interface TrendingPoolToken {
  tokenAddress: string;
  poolAddress: string;
  symbol: string;
  name: string;
  poolName: string;
  dex: string;
  priceUsd: number;
  h24VolumeUsd: number;
  reserveUsd: number;
  h24ChangePct: number;
  imageUrl: string | null;
}

interface TrendingCachePayload {
  status: number;
  retryAfter?: number;
  cacheable: boolean;
  body: { items: TrendingPoolToken[]; xray: ApiXrayTrace[] } | { error: string };
}

function isValidSharedTrendingPayload(
  value: unknown
): value is TrendingCachePayload {
  if (!value || typeof value !== "object") return false;
  const v = value as TrendingCachePayload;
  return (
    v.status === 200 &&
    v.cacheable === true &&
    Boolean(
      v.body &&
        typeof v.body === "object" &&
        "items" in v.body &&
        Array.isArray(v.body.items)
    )
  );
}

const trendingCache = new CoalescedCache<TrendingCachePayload>(10, {
  sharedNamespace: "trending:v2",
  sharedTtlSec: 90,
  validateShared: isValidSharedTrendingPayload,
});

export async function GET(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    await recordUsageMetric(request, { route: "trending", outcome: "blocked_403" });
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("trending", getClientIp(request), 60);
  if (!rl.allowed) {
    await recordUsageMetric(request, { route: "trending", outcome: "rate_limited" });
    return rateLimitResponse(rl.resetSec);
  }

  if (!isCoinGeckoConfigured()) {
    return noStoreJson({ ...getDemoTrending(), mode: "demo", demoMode: true }, 200);
  }

  const usageMetric = recordUsageMetric(request, {
    route: "trending",
    outcome: "ok",
  });

  try {
    const result = await trendingCache.getOrRun("trending", async () => {
      const res = await getSolanaMegafilterPools(undefined, {
        deadlineMs: Date.now() + 20_000,
      });

      const validated = validateMegafilterPayload(res.data);
      if (!validated) {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            status: 502,
            cacheable: false,
            body: {
              error: "Upstream Solana market data returned an invalid schema.",
            },
          },
        };
      }

      const includedMap = new Map<string, Record<string, unknown>>();
      for (const item of validated.included ?? []) {
        includedMap.set(item.id, item.attributes ?? {});
      }

      const seenTokens = new Set<string>();
      const items: TrendingPoolToken[] = [];

      for (const pool of validated.data) {
        const rawBaseId = pool.relationships?.base_token?.data?.id;
        const baseId = typeof rawBaseId === "string" ? rawBaseId : "";
        const tokenAddress = baseId.replace(/^solana_/, "");
        if (!tokenAddress || seenTokens.has(tokenAddress)) {
          continue;
        }
        seenTokens.add(tokenAddress);

        const tokenAttrs = includedMap.get(baseId);
        const rawPoolName = sanitizeDisplayText(
          pool.attributes.name,
          "TOKEN / SOL",
          48
        );
        const guessedSymbol = sanitizeDisplayText(
          rawPoolName.split("/")[0],
          "TOKEN",
          16
        );
        const symbol = sanitizeDisplayText(
          tokenAttrs?.symbol,
          guessedSymbol,
          16
        );
        const name = sanitizeDisplayText(tokenAttrs?.name, symbol, 48);
        const imageUrl = sanitizeImageUrl(tokenAttrs?.image_url);

        items.push({
          tokenAddress,
          poolAddress:
            typeof pool.attributes.address === "string"
              ? pool.attributes.address
              : "",
          symbol,
          name,
          poolName: rawPoolName,
          dex: sanitizeDisplayText(
            pool.relationships?.dex?.data?.id,
            "solana",
            24
          ),
          priceUsd: Math.max(0, parseNum(pool.attributes.base_token_price_usd)),
          h24VolumeUsd: Math.max(0, parseNum(pool.attributes.volume_usd?.h24)),
          reserveUsd: Math.max(0, parseNum(pool.attributes.reserve_in_usd)),
          h24ChangePct: parseNum(pool.attributes.price_change_percentage?.h24),
          imageUrl,
        });

        if (items.length >= 8) {
          break;
        }
      }

      const cacheable = items.length > 0;
      return {
        cacheable,
        ttlMs: cacheable ? 45_000 : 0,
        value: {
          status: 200,
          cacheable,
          body: {
            items,
            mode: "live",
            demoMode: false,
            xray: [
              toXrayTrace(
                "Solana Megafilter Pools",
                "https://docs.coingecko.com/reference/pools-megafilter",
                res
              ),
            ],
          },
        },
      };
    });

    if (result.status !== 200) {
      const resp = noStoreJson(result.body, result.status);
      if (result.retryAfter) {
        resp.headers.set("Retry-After", String(result.retryAfter));
      }
      return resp;
    }

    if (!result.cacheable) {
      return noStoreJson(result.body, 200);
    }

    return applyCacheHeaders(NextResponse.json(result.body), 60, 300);
  } catch (err) {
    if (err instanceof CoinGeckoConfigError) {
      return noStoreJson({ error: err.message }, 503);
    }
    if (err instanceof UpstreamBudgetExceededError) {
      const resp = noStoreJson({ error: err.message }, 429);
      resp.headers.set("Retry-After", String(err.resetSec));
      return resp;
    }
    if (err instanceof RequestBudgetExceededError) {
      return noStoreJson(
        { error: "Upstream market data request timed out. Please retry." },
        504
      );
    }
    if (err instanceof CoinGeckoApiError) {
      if (err.status === 429) {
        return noStoreJson(
          {
            error:
              "Rate limited by upstream market data provider. Please retry shortly.",
          },
          429
        );
      }
      return noStoreJson(
        { error: "Upstream Solana market data is temporarily unavailable." },
        502
      );
    }
    return noStoreJson(
      { error: "Failed to load trending Solana pools." },
      500
    );
  } finally {
    await usageMetric;
  }
}
