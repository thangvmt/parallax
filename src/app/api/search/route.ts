import { NextRequest, NextResponse } from "next/server";
import {
  type ApiXrayTrace,
  CoinGeckoApiError,
  CoinGeckoConfigError,
  RequestBudgetExceededError,
  UpstreamBudgetExceededError,
  getSolanaTokenOverview,
  isCoinGeckoConfigured,
  searchSolanaPools,
  toXrayTrace,
} from "@/lib/coingecko";
import {
  CANONICAL_VERIFIED_MINTS_BY_QUERY,
  type SearchTokenItem,
  getVerifiedAssetLabel,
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
import {
  classifyTokenCohort,
  getSnapshotTokenSearchItem,
  searchDemoSnapshotTokens,
} from "@/lib/reality-index";
import {
  validateMegafilterPayload,
  validateTokenOverviewPayload,
} from "@/lib/schemas";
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

function isValidSharedSearchPayload(value: unknown): value is SearchCachePayload {
  if (!value || typeof value !== "object") return false;
  const v = value as SearchCachePayload;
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

const searchCache = new CoalescedCache<SearchCachePayload>(200, {
  sharedNamespace: "search:v3",
  sharedTtlSec: 120,
  validateShared: isValidSharedSearchPayload,
});
const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/i;

function isSkewedLiquidity(reserveUsd: number, h24VolumeUsd: number): boolean {
  return reserveUsd >= 1_000_000 && h24VolumeUsd < reserveUsd * 0.01;
}

function poolRankScore(item: SearchTokenItem): number {
  const effectiveLiq = Math.min(
    item.reserveUsd,
    Math.max(item.h24VolumeUsd * 20, 25_000)
  );
  return item.h24VolumeUsd * 10 + effectiveLiq;
}

export async function GET(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    await recordUsageMetric(request, { route: "search", outcome: "blocked_403" });
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("search", getClientIp(request), 45);
  if (!rl.allowed) {
    await recordUsageMetric(request, { route: "search", outcome: "rate_limited" });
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

  if (EVM_ADDRESS_RE.test(cleanQ)) {
    return noStoreJson(
      {
        error:
          "This is an EVM (0x) address. Parallax audits Solana token mints & wallets only.",
        items: [],
        query: cleanQ,
        mode: configured ? "live" : "demo",
        demoMode: !configured,
      },
      400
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
  const usageMetric = recordUsageMetric(request, {
    route: "search",
    outcome: "ok",
    target: cleanQ,
  });

  try {
    const result = await searchCache.getOrRun(cacheKey, async () => {
      const deadlineMs = Date.now() + 9_000;
      const res = await searchSolanaPools(cleanQ, {
        deadlineMs,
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
          verifiedAssetLabel: getVerifiedAssetLabel(tokenAddress),
          skewedLiquidity: isSkewedLiquidity(reserveUsd, h24VolumeUsd),
          matchingPoolCount: 1,
        };

        const existing = byMint.get(tokenAddress);
        if (!existing) {
          byMint.set(tokenAddress, candidate);
        } else {
          const preferCandidate =
            Boolean(existing.skewedLiquidity) !== Boolean(candidate.skewedLiquidity)
              ? !candidate.skewedLiquidity
              : poolRankScore(candidate) > poolRankScore(existing);
          const best = preferCandidate ? candidate : existing;
          byMint.set(tokenAddress, {
            ...best,
            matchingPoolCount: existing.matchingPoolCount + 1,
          });
        }
      }

      const xray: ApiXrayTrace[] = [
        toXrayTrace(
          "Solana Pool Search",
          "https://docs.coingecko.com/reference/search-pools",
          res
        ),
      ];

      // Ensure canonical verified Solana mints (e.g. Wormhole HYPE, WETH, WSOL) aren't buried by spoofed CLMM pools
      const canonicalRefs =
        CANONICAL_VERIFIED_MINTS_BY_QUERY[cleanQ.toUpperCase()] ?? [];
      const missingCanonical = canonicalRefs
        .filter((ref) => !byMint.has(ref.mint))
        .slice(0, 2);

      if (missingCanonical.length > 0 && deadlineMs - Date.now() >= 2_500) {
        const overviewResults = await Promise.allSettled(
          missingCanonical.map((ref) =>
            getSolanaTokenOverview(ref.mint, {
              deadlineMs,
              allowRetry: false,
            })
          )
        );

        overviewResults.forEach((ovRes, idx) => {
          const ref = missingCanonical[idx];
          if (ovRes.status === "fulfilled") {
            const ov = validateTokenOverviewPayload(ovRes.value.data);
            if (ov) {
              const attrs = ov.data.attributes;
              const primaryPool = ov.included?.[0];
              const reserveUsd = Math.max(
                0,
                parseNum(
                  primaryPool?.attributes?.reserve_in_usd ??
                    attrs.total_reserve_in_usd
                )
              );
              const h24VolumeUsd = Math.max(
                0,
                parseNum(
                  attrs.volume_usd?.h24 ??
                    primaryPool?.attributes?.volume_usd?.h24
                )
              );
              const sym =
                sanitizeDisplayText(attrs.symbol, ref.symbol, 20).replace(
                  /^\$+/,
                  ""
                ) || ref.symbol;
              byMint.set(ref.mint, {
                tokenAddress: ref.mint,
                poolAddress:
                  typeof primaryPool?.attributes?.address === "string"
                    ? primaryPool.attributes.address
                    : "",
                symbol: sym,
                name: sanitizeDisplayText(attrs.name, ref.name, 48),
                dex: sanitizeDisplayText(
                  primaryPool?.relationships?.dex?.data?.id,
                  "solana",
                  24
                ),
                priceUsd: Math.max(
                  0,
                  parseNum(
                    attrs.price_usd ??
                      primaryPool?.attributes?.base_token_price_usd
                  )
                ),
                reserveUsd,
                h24VolumeUsd,
                poolCreatedAt:
                  typeof primaryPool?.attributes?.pool_created_at === "string"
                    ? primaryPool.attributes.pool_created_at
                    : null,
                imageUrl: sanitizeImageUrl(attrs.image_url),
                cohortTag: classifyTokenCohort(sym, ref.mint),
                verifiedAssetLabel:
                  getVerifiedAssetLabel(ref.mint) ?? ref.label,
                skewedLiquidity: false,
                matchingPoolCount: Math.max(1, ov.included?.length ?? 1),
              });
              xray.push(
                toXrayTrace(
                  `Canonical Mint Check (${ref.symbol})`,
                  "https://docs.coingecko.com/reference/token-data-contract-address",
                  ovRes.value
                )
              );
              return;
            }
          }
          const snapItem = getSnapshotTokenSearchItem(ref.mint);
          if (snapItem) {
            byMint.set(ref.mint, snapItem);
          }
        });
      }

      const normQ = cleanQ.toLowerCase();
      const items = Array.from(byMint.values())
        .sort((a, b) => {
          const skewedDiff =
            (a.skewedLiquidity ? 1 : 0) - (b.skewedLiquidity ? 1 : 0);
          if (skewedDiff !== 0) return skewedDiff;

          const verifiedDiff =
            (b.verifiedAssetLabel ? 1 : 0) - (a.verifiedAssetLabel ? 1 : 0);
          if (verifiedDiff !== 0) return verifiedDiff;

          const exactDiff =
            (b.symbol.toLowerCase() === normQ ? 1 : 0) -
            (a.symbol.toLowerCase() === normQ ? 1 : 0);
          if (exactDiff !== 0) return exactDiff;

          if (b.h24VolumeUsd !== a.h24VolumeUsd) {
            return b.h24VolumeUsd - a.h24VolumeUsd;
          }
          return poolRankScore(b) - poolRankScore(a);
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
            xray,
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
  } finally {
    await usageMetric;
  }
}
