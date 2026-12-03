import { NextRequest, NextResponse } from "next/server";
import {
  type ApiXrayTrace,
  CoinGeckoApiError,
  CoinGeckoConfigError,
  RequestBudgetExceededError,
  UpstreamBudgetExceededError,
  isCoinGeckoConfigured,
  searchSolanaPools,
  toXrayTrace,
} from "@/lib/coingecko";
import {
  type SearchTokenItem,
  parseNum,
  sanitizeDisplayText,
  sanitizeImageUrl,
} from "@/lib/forensics";
import {
  CoalescedCache,
  applyCacheHeaders,
  checkRateLimit,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
} from "@/lib/rate-limit";
import {
  classifyTokenCohort,
  searchDemoSnapshotTokens,
} from "@/lib/reality-index";
import { validateMegafilterPayload } from "@/lib/schemas";
import { isValidSolanaAddress } from "@/lib/solana";

export type { SearchTokenItem } from "@/lib/forensics";

export const maxDuration = 15;

interface SearchCachePayload {
  status: number;
  retryAfter?: number;
  cacheable: boolean;
  body:
    | {
        items: SearchTokenItem[];
        query: string;
        mode: "live";
        demoMode: false;
        xray: ApiXrayTrace[];
      }
    | { error: string };
}

const searchCache = new CoalescedCache<SearchCachePayload>(200);

export async function GET(request: NextRequest) {
  const rl = checkRateLimit("search", getClientIp(request), 45);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  const rawQ = request.nextUrl.searchParams.get("q") ?? "";
  const cleanQ = rawQ.trim().replace(/^\$+/, "").slice(0, 64).trim();
  const configured = isCoinGeckoConfigured();

  if (cleanQ.length < 1) {
    return noStoreJson(
      {
        items: [],
        query: "",
        mode: configured ? "live" : "demo",
        demoMode: !configured,
      },
      200
    );
  }

  if (!configured) {
    const items = searchDemoSnapshotTokens(cleanQ);
    return noStoreJson(
      {
        items,
        query: cleanQ,
        mode: "demo",
        demoMode: true,
      },
      200
    );
  }

  const cacheKey = cleanQ.toLowerCase();

  try {
    const result = await searchCache.getOrRun(cacheKey, async () => {
      const res = await searchSolanaPools(cleanQ, {
        deadlineMs: Date.now() + 8_000,
        allowRetry: false,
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
              error: "Upstream Solana search returned an invalid schema.",
            },
          },
        };
      }

      const includedMap = new Map<string, Record<string, unknown>>();
      for (const item of validated.included ?? []) {
        includedMap.set(item.id, item.attributes ?? {});
      }

      const byMint = new Map<string, SearchTokenItem>();

      for (const pool of validated.data) {
        const rawBaseId = pool.relationships?.base_token?.data?.id;
        const baseId = typeof rawBaseId === "string" ? rawBaseId : "";
        if (!baseId.startsWith("solana_")) {
          continue;
        }
        const tokenAddress = baseId.replace(/^solana_/, "");
        if (!isValidSolanaAddress(tokenAddress)) {
          continue;
        }

        const tokenAttrs = includedMap.get(baseId);
        const rawPoolName = sanitizeDisplayText(
          pool.attributes.name,
          "TOKEN / SOL",
          48
        );
        const guessedSymbol = sanitizeDisplayText(
          rawPoolName.split("/")[0],
          "TOKEN",
          20
        );
        const rawSymbol = sanitizeDisplayText(
          tokenAttrs?.symbol,
          guessedSymbol,
          20
        );
        const symbol = rawSymbol.replace(/^\$+/, "") || guessedSymbol;
        const name = sanitizeDisplayText(tokenAttrs?.name, symbol, 48);
        const imageUrl = sanitizeImageUrl(tokenAttrs?.image_url);
        const reserveUsd = Math.max(
          0,
          parseNum(pool.attributes.reserve_in_usd)
        );
        const h24VolumeUsd = Math.max(
          0,
          parseNum(pool.attributes.volume_usd?.h24)
        );
        const candidate: SearchTokenItem = {
          tokenAddress,
          poolAddress:
            typeof pool.attributes.address === "string"
              ? pool.attributes.address
              : "",
          symbol,
          name,
          dex: sanitizeDisplayText(
            pool.relationships?.dex?.data?.id,
            "solana",
            24
          ),
          priceUsd: Math.max(
            0,
            parseNum(pool.attributes.base_token_price_usd)
          ),
          reserveUsd,
          h24VolumeUsd,
          poolCreatedAt:
            typeof pool.attributes.pool_created_at === "string"
              ? pool.attributes.pool_created_at
              : null,
          imageUrl,
          cohortTag: classifyTokenCohort(symbol, tokenAddress),
          matchingPoolCount: 1,
        };

        const existing = byMint.get(tokenAddress);
        if (!existing) {
          byMint.set(tokenAddress, candidate);
        } else {
          const best =
            candidate.reserveUsd + candidate.h24VolumeUsd >
            existing.reserveUsd + existing.h24VolumeUsd
              ? candidate
              : existing;
          byMint.set(tokenAddress, {
            ...best,
            matchingPoolCount: existing.matchingPoolCount + 1,
          });
        }
      }

      const normQ = cleanQ.toLowerCase();
      const items = Array.from(byMint.values())
        .sort((a, b) => {
          const aExact = a.symbol.toLowerCase() === normQ ? 1 : 0;
          const bExact = b.symbol.toLowerCase() === normQ ? 1 : 0;
          if (aExact !== bExact) return bExact - aExact;
          return (
            b.reserveUsd + b.h24VolumeUsd - (a.reserveUsd + a.h24VolumeUsd)
          );
        })
        .slice(0, 8);

      const cacheable = items.length > 0;
      return {
        cacheable,
        ttlMs: cacheable ? 45_000 : 0,
        value: {
          status: 200,
          cacheable,
          body: {
            items,
            query: cleanQ,
            mode: "live",
            demoMode: false,
            xray: [
              toXrayTrace(
                "Solana Pool Search",
                "https://docs.coingecko.com/reference/search-pools",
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

    return applyCacheHeaders(NextResponse.json(result.body), 30, 60);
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
        { error: "Solana search timed out. Please retry." },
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
        { error: "Upstream Solana search is temporarily unavailable." },
        502
      );
    }
    return noStoreJson(
      { error: "Failed to search Solana tokens." },
      500
    );
  }
}
