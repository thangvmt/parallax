import { NextRequest, NextResponse } from "next/server";
import {
  type ApiXrayTrace,
  CoinGeckoApiError,
  CoinGeckoConfigError,
  RequestBudgetExceededError,
  UpstreamBudgetExceededError,
  getSolanaPoolTrades,
  getRwaAssetData,
  getSolanaTokenInfo,
  getSolanaTokenOverview,
  getSolanaTopHolders,
  getSolanaTopTraders,
  isCoinGeckoConfigured,
  searchSolanaPools,
  toXrayTrace,
} from "@/lib/coingecko";
import {
  RWA_ID_BY_SOLANA_MINT,
  type TokenAuditResult,
  buildRwaBenchmarkSummary,
  summarizeTokenAudit,
} from "@/lib/forensics";
import {
  CoalescedCache,
  acquireAuditSlot,
  applyCacheHeaders,
  checkRateLimit,
  checkSameOriginRequest,
  forbiddenOriginResponse,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
  recordUsageMetric,
} from "@/lib/rate-limit";
import { getDemoTokenAudit } from "@/lib/reality-index";
import {
  validateMegafilterPayload,
  validatePoolTradesPayload,
  validateRwaAssetPayload,
  validateTokenInfoPayload,
  validateTokenOverviewPayload,
  validateTopHoldersPayload,
  validateTopTradersPayload,
} from "@/lib/schemas";
import {
  getBatchSplAtaBalances,
  inspectSolanaAccount,
  isValidSolanaAddress,
} from "@/lib/solana";

export const maxDuration = 30;

interface CachedTokenPayload {
  status: number;
  retryAfter?: number;
  cacheable: boolean;
  body: { audit: TokenAuditResult; xray: ApiXrayTrace[] } | { error: string };
}

function isValidSharedTokenPayload(value: unknown): value is CachedTokenPayload {
  if (!value || typeof value !== "object") return false;
  const v = value as CachedTokenPayload;
  return (
    v.status === 200 &&
    v.cacheable === true &&
    Boolean(v.body && typeof v.body === "object" && "audit" in v.body)
  );
}

const tokenCache = new CoalescedCache<CachedTokenPayload>(150, {
  sharedNamespace: "token:v10",
  sharedTtlSec: 120,
  validateShared: isValidSharedTokenPayload,
});

function isNotFoundLikeError(reason: unknown): boolean {
  return (
    reason instanceof CoinGeckoApiError &&
    (reason.status === 400 || reason.status === 404 || reason.status === 422)
  );
}

export async function GET(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("audit-token", getClientIp(request), 20);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isValidSolanaAddress(address)) {
    return noStoreJson({ error: "Invalid Solana token address." }, 400);
  }
  const sourceParam = request.nextUrl.searchParams.get("source")?.trim() ?? "";
  if (!isCoinGeckoConfigured() || sourceParam === "snapshot") {
    const demo = getDemoTokenAudit(address);
    if (demo) {
      return noStoreJson({ ...demo, mode: "demo", demoMode: true }, 200);
    }
    if (sourceParam === "snapshot") {
      return noStoreJson(
        {
          error:
            "No verified snapshot found for this token mint. Switch to live audit to query CoinGecko.",
          code: "snapshot_unavailable",
          mode: "demo",
          demoMode: true,
        },
        404
      );
    }
    if (!isCoinGeckoConfigured()) {
      return noStoreJson(
        {
          error:
            "Running in Zero-Key Demo Mode (30 indexed tokens available offline). Add COINGECKO_API_KEY to .env.local to audit any arbitrary Solana token live.",
          mode: "demo",
          demoMode: true,
        },
        503
      );
    }
  }

  let metricOutcome: "ok" | "error" = "error";

  try {
    const result = await tokenCache.getOrRun(address, async () => {
      const releaseSlot = acquireAuditSlot();
      if (!releaseSlot) {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            status: 503,
            retryAfter: 3,
            cacheable: false,
            body: {
              error: "Audit capacity reached. Please retry in a few seconds.",
            },
          },
        };
      }

      try {
        const deadlineMs = Date.now() + 23_000;
        const rpcDeadline = Math.min(deadlineMs, Date.now() + 4_000);
        const encodedAddr = encodeURIComponent(address);
        const rwaId = RWA_ID_BY_SOLANA_MINT[address] ?? null;

        const [overviewRes, infoRes, holdersRes, tradersRes, rpcRes, rwaRes] =
          await Promise.allSettled([
            getSolanaTokenOverview(address, { deadlineMs }),
            getSolanaTokenInfo(address, { deadlineMs }),
            getSolanaTopHolders(address, 20, { deadlineMs }),
            getSolanaTopTraders(address, 20, { deadlineMs }),
            inspectSolanaAccount(address, rpcDeadline),
            rwaId
              ? getRwaAssetData(rwaId, { deadlineMs, allowRetry: false })
              : Promise.resolve(null),
          ]);

        const xray: ApiXrayTrace[] = [];
        const missingSources: string[] = [];
        let degraded = false;

        let tokenOverview = null;
        if (overviewRes.status === "fulfilled") {
          tokenOverview = validateTokenOverviewPayload(overviewRes.value.data);
          if (tokenOverview) {
            xray.push(
              toXrayTrace(
                "Token Market & Top Pools",
                "https://docs.coingecko.com/reference/token-data-contract-address",
                overviewRes.value
              )
            );
          } else {
            degraded = true;
            missingSources.push("Token Market Overview (invalid schema)");
            xray.push({
              label: "Token Market & Top Pools",
              endpoint: overviewRes.value.endpoint,
              latencyMs: overviewRes.value.latencyMs,
              fetchedAt: overviewRes.value.fetchedAt,
              docsUrl:
                "https://docs.coingecko.com/reference/token-data-contract-address",
              ok: false,
              note: "Upstream returned incomplete schema.",
            });
          }
        } else {
          degraded = true;
          missingSources.push("Token Market Overview");
        }

        let tokenInfo = null;
        if (infoRes.status === "fulfilled") {
          tokenInfo = validateTokenInfoPayload(infoRes.value.data);
          if (tokenInfo) {
            xray.push(
              toXrayTrace(
                "Token Security & GT Score",
                "https://docs.coingecko.com/reference/token-info-contract-address",
                infoRes.value
              )
            );
          } else {
            degraded = true;
            missingSources.push("Token Info (invalid schema)");
            xray.push({
              label: "Token Security & GT Score",
              endpoint: infoRes.value.endpoint,
              latencyMs: infoRes.value.latencyMs,
              fetchedAt: infoRes.value.fetchedAt,
              docsUrl:
                "https://docs.coingecko.com/reference/token-info-contract-address",
              ok: false,
              note: "Upstream returned incomplete schema.",
            });
          }
        } else {
          degraded = true;
          missingSources.push("Token Info");
        }

        if (!tokenOverview && !tokenInfo) {
          const coreResults = [overviewRes, infoRes];
          const anyConfigErr = coreResults.some(
            (r) =>
              r.status === "rejected" &&
              r.reason instanceof CoinGeckoConfigError
          );
          if (anyConfigErr) {
            return {
              cacheable: false,
              ttlMs: 0,
              value: {
                status: 503,
                cacheable: false,
                body: { error: "CoinGecko API configuration error on server." },
              },
            };
          }

          const budgetErr = coreResults.find(
            (r) =>
              r.status === "rejected" &&
              r.reason instanceof UpstreamBudgetExceededError
          );
          if (budgetErr && budgetErr.status === "rejected") {
            const err = budgetErr.reason as UpstreamBudgetExceededError;
            return {
              cacheable: false,
              ttlMs: 0,
              value: {
                status: 429,
                retryAfter: err.resetSec,
                cacheable: false,
                body: { error: err.message },
              },
            };
          }

          const bothNotFound =
            overviewRes.status === "rejected" &&
            infoRes.status === "rejected" &&
            isNotFoundLikeError(overviewRes.reason) &&
            isNotFoundLikeError(infoRes.reason);

          if (!bothNotFound) {
            const anyBudgetOrThrottle = coreResults.some(
              (r) =>
                r.status === "rejected" &&
                (r.reason instanceof RequestBudgetExceededError ||
                  (r.reason instanceof CoinGeckoApiError &&
                    r.reason.status === 429))
            );
            return {
              cacheable: false,
              ttlMs: 0,
              value: {
                status: anyBudgetOrThrottle ? 503 : 502,
                cacheable: false,
                body: {
                  error:
                    "Upstream Solana token data is temporarily unavailable. Please try again shortly.",
                },
              },
            };
          }

          return {
            cacheable: false,
            ttlMs: 0,
            value: {
              status: 404,
              cacheable: false,
              body: {
                error:
                  "Token metadata was not found on Solana. If this is a user wallet address, switch to Wallet Audit mode.",
              },
            },
          };
        }

        let topHolders = null;
        if (holdersRes.status === "fulfilled") {
          topHolders = validateTopHoldersPayload(holdersRes.value.data);
          if (topHolders) {
            xray.push(
              toXrayTrace(
                "Top Holders Concentration",
                "https://docs.coingecko.com/reference/top-token-holders-token-address",
                holdersRes.value
              )
            );
          } else {
            degraded = true;
            missingSources.push("Top Holders (invalid schema)");
            xray.push({
              label: "Top Holders Concentration",
              endpoint: holdersRes.value.endpoint,
              latencyMs: holdersRes.value.latencyMs,
              fetchedAt: holdersRes.value.fetchedAt,
              docsUrl:
                "https://docs.coingecko.com/reference/top-token-holders-token-address",
              ok: false,
              note: "Upstream returned incomplete schema.",
            });
          }
        } else {
          degraded = true;
          missingSources.push("Top Holders");
        }

        let topTraders = null;
        let topTradersUnavailableReason: string | null = null;
        if (tradersRes.status === "fulfilled") {
          topTraders = validateTopTradersPayload(tradersRes.value.data);
          if (topTraders) {
            xray.push(
              toXrayTrace(
                "Top Traders Leaderboard",
                "https://docs.coingecko.com/reference/top-token-traders-token-address",
                tradersRes.value
              )
            );
          } else {
            degraded = true;
            missingSources.push("Top Traders (invalid schema)");
            topTradersUnavailableReason =
              "Top Traders upstream payload returned an incomplete structure.";
            xray.push({
              label: "Top Traders Leaderboard",
              endpoint: tradersRes.value.endpoint,
              latencyMs: tradersRes.value.latencyMs,
              fetchedAt: tradersRes.value.fetchedAt,
              docsUrl:
                "https://docs.coingecko.com/reference/top-token-traders-token-address",
              ok: false,
              note: topTradersUnavailableReason,
            });
          }
        } else {
          const reason = tradersRes.reason;
          const status = reason instanceof CoinGeckoApiError ? reason.status : 0;
          const expectedExclusion =
            status === 400 || status === 404 || status === 422;
          if (!expectedExclusion) {
            degraded = true;
            missingSources.push("Top Traders");
          }
          topTradersUnavailableReason = expectedExclusion
            ? "CoinGecko Top Traders covers tokens created after Sep 1, 2023 and excludes stablecoins and wrapped SOL."
            : "Top Traders data is temporarily unavailable for this token.";
          xray.push({
            label: "Top Traders Leaderboard",
            endpoint: `/onchain/networks/solana/tokens/${encodedAddr}/top_traders`,
            latencyMs: 0,
            fetchedAt: new Date().toISOString(),
            docsUrl:
              "https://docs.coingecko.com/reference/top-token-traders-token-address",
            ok: false,
            note: topTradersUnavailableReason,
          });
        }

        const primaryPoolAddr =
          tokenOverview?.included?.[0]?.attributes?.address ?? null;
        const resolvedSymbol = (
          tokenOverview?.data?.attributes?.symbol ||
          tokenInfo?.data?.attributes?.symbol ||
          ""
        ).trim();

        const traderOwners = Array.isArray(topTraders?.data?.attributes?.traders)
          ? topTraders.data.attributes.traders
              .map((t) => (typeof t?.address === "string" ? t.address : ""))
              .filter(Boolean)
          : [];
        const mintTokenProgramId =
          rpcRes.status === "fulfilled" && rpcRes.value.kind === "mint"
            ? rpcRes.value.tokenProgramId
            : undefined;

        let poolTrades = null;
        let searchPools = null;
        let rpcBalancesByOwner: Record<string, number> | null = null;
        const canQuerySearch =
          resolvedSymbol.length >= 2 && resolvedSymbol.toUpperCase() !== "UNKNOWN";

        if (deadlineMs - Date.now() >= 3_500) {
          const [poolTradesRes, searchRes, ataRes] = await Promise.allSettled([
            primaryPoolAddr
              ? getSolanaPoolTrades(primaryPoolAddr, {
                  deadlineMs,
                  allowRetry: false,
                })
              : Promise.resolve(null),
            canQuerySearch
              ? searchSolanaPools(resolvedSymbol, {
                  deadlineMs,
                  allowRetry: false,
                })
              : Promise.resolve(null),
            traderOwners.length > 0
              ? getBatchSplAtaBalances({
                  owners: traderOwners,
                  mintAddress: address,
                  tokenProgramId: mintTokenProgramId,
                  deadlineMs,
                })
              : Promise.resolve(null),
          ]);

          if (poolTradesRes.status === "fulfilled" && poolTradesRes.value) {
            poolTrades = validatePoolTradesPayload(poolTradesRes.value.data);
            if (poolTrades) {
              xray.push(
                toXrayTrace(
                  "Pool Recent Trades (Maker-Bot Check)",
                  "https://docs.coingecko.com/reference/pool-trades-contract-address",
                  poolTradesRes.value
                )
              );
            } else {
              missingSources.push("Pool Recent Trades (invalid schema)");
              degraded = true;
            }
          } else if (primaryPoolAddr) {
            missingSources.push("Pool Recent Trades");
            degraded = true;
          }

          if (searchRes.status === "fulfilled" && searchRes.value) {
            searchPools = validateMegafilterPayload(searchRes.value.data);
            if (searchPools) {
              xray.push(
                toXrayTrace(
                  "Solana Pool Search (Clone Check)",
                  "https://docs.coingecko.com/reference/search-pools",
                  searchRes.value
                )
              );
            } else {
              missingSources.push("Pool Clone Search (invalid schema)");
              degraded = true;
            }
          } else if (canQuerySearch) {
            missingSources.push("Pool Clone Search");
            degraded = true;
          }

          if (ataRes.status === "fulfilled" && ataRes.value) {
            if (!ataRes.value.rpcErrored) {
              rpcBalancesByOwner = ataRes.value.balancesByOwner;
              xray.push({
                label: `Solana RPC ATA Holdings (${traderOwners.length} traders)`,
                endpoint: "Solana RPC getMultipleAccounts (derived ATAs)",
                latencyMs: ataRes.value.latencyMs,
                fetchedAt: new Date().toISOString(),
                docsUrl: "https://solana.com/docs/rpc/http/getmultipleaccounts",
                ok: true,
              });
            } else {
              missingSources.push("Solana RPC Holdings");
              degraded = true;
              xray.push({
                label: "Solana RPC ATA Holdings",
                endpoint: "Solana RPC getMultipleAccounts (derived ATAs)",
                latencyMs: ataRes.value.latencyMs,
                fetchedAt: new Date().toISOString(),
                docsUrl: "https://solana.com/docs/rpc/http/getmultipleaccounts",
                ok: false,
                note: "RPC ATA balance lookup failed or timed out.",
              });
            }
          } else if (traderOwners.length > 0) {
            missingSources.push("Solana RPC Holdings");
            degraded = true;
          }
        } else {
          degraded = true;
          missingSources.push("Phase 2 Deep Checks (latency budget)");
        }

        const rpcErrored =
          rpcRes.status === "rejected" || Boolean(rpcRes.value.rpcErrored);
        const rpcMintCheck =
          rpcRes.status === "fulfilled" && rpcRes.value.kind === "mint"
            ? {
                mintAuthorityPresent: rpcRes.value.mintAuthorityPresent,
                freezeAuthorityPresent: rpcRes.value.freezeAuthorityPresent,
                tokenProgramId: rpcRes.value.tokenProgramId,
                tokenExtensions: rpcRes.value.tokenExtensions ?? null,
              }
            : undefined;
        const mintDecimals =
          rpcRes.status === "fulfilled" &&
          rpcRes.value.kind === "mint" &&
          typeof rpcRes.value.decimals === "number"
            ? rpcRes.value.decimals
            : typeof tokenOverview?.data?.attributes?.decimals === "number"
              ? tokenOverview.data.attributes.decimals
              : null;

        const fetchedAt = new Date().toISOString();
        const audit = summarizeTokenAudit({
          tokenAddress: address,
          tokenOverview,
          tokenInfo,
          topHolders,
          topTraders,
          topTradersUnavailableReason,
          degraded,
          missingSources,
          rpcMintCheck,
          rpcBalancesByOwner,
          primaryPoolCreatedAt:
            tokenOverview?.included?.[0]?.attributes?.pool_created_at ?? null,
          coingeckoCoinId: tokenInfo?.data?.attributes?.coingecko_coin_id ?? null,
          fetchedAt,
          poolTrades,
          searchPools,
        });
        audit.safety.tokenDecimals = mintDecimals;

        let rwaFailed = false;
        if (rwaId) {
          if (rwaRes.status === "fulfilled" && rwaRes.value) {
            const validatedRwa = validateRwaAssetPayload(rwaRes.value.data);
            if (validatedRwa) {
              audit.rwaBenchmark = buildRwaBenchmarkSummary(
                validatedRwa,
                audit.priceUsd,
                audit.safety.tokenExtensions?.scaledUiAmountMultiplier ?? null
              );
              audit.rwaBenchmarkUnavailable = false;
              xray.push(
                toXrayTrace(
                  "RWA Global Benchmark & Perps",
                  "https://docs.coingecko.com/reference/rwas-id",
                  rwaRes.value
                )
              );
            } else {
              audit.rwaBenchmark = null;
              audit.rwaBenchmarkUnavailable = true;
              rwaFailed = true;
              xray.push({
                label: "RWA Global Benchmark & Perps",
                endpoint: rwaRes.value.endpoint,
                latencyMs: rwaRes.value.latencyMs,
                fetchedAt: rwaRes.value.fetchedAt,
                docsUrl: "https://docs.coingecko.com/reference/rwas-id",
                ok: false,
                note: "Optional RWA benchmark returned incomplete schema.",
              });
            }
          } else {
            audit.rwaBenchmark = null;
            audit.rwaBenchmarkUnavailable = true;
            rwaFailed = true;
            xray.push({
              label: "RWA Global Benchmark & Perps",
              endpoint: `/rwas/${encodeURIComponent(rwaId)}`,
              latencyMs: 0,
              fetchedAt: new Date().toISOString(),
              docsUrl: "https://docs.coingecko.com/reference/rwas-id",
              ok: false,
              note: "Optional RWA benchmark temporarily unavailable (fail-open).",
            });
          }
        }

        // Do not CDN-cache unverified mint/freeze authority when RPC fallback errored
        if (
          rpcErrored &&
          (audit.safety.mintAuthority === "unknown" ||
            audit.safety.freezeAuthority === "unknown")
        ) {
          degraded = true;
          missingSources.push("Solana RPC Mint Authority");
          audit.degraded = true;
          audit.missingSources = missingSources;
        }

        const cacheable = !degraded && !rwaFailed;
        return {
          cacheable,
          ttlMs: cacheable ? 60_000 : 0,
          value: {
            status: 200,
            cacheable,
            body: { audit, xray, mode: "live", demoMode: false },
          },
        };
      } finally {
        releaseSlot();
      }
    });

    if (result.status !== 200) {
      const resp = noStoreJson(result.body, result.status);
      if (result.retryAfter) {
        resp.headers.set("Retry-After", String(result.retryAfter));
      }
      return resp;
    }

    metricOutcome = "ok";
    if (!result.cacheable) {
      return noStoreJson(result.body, 200);
    }

    return applyCacheHeaders(NextResponse.json(result.body), 120, 600);
  } catch (err) {
    if (err instanceof CoinGeckoConfigError) {
      return noStoreJson({ error: err.message }, 503);
    }
    return noStoreJson(
      { error: "Unexpected error while auditing Solana token." },
      500
    );
  } finally {
    await recordUsageMetric(request, {
      route: "audit_token",
      outcome: metricOutcome,
      ...(metricOutcome === "ok" ? { target: address } : {}),
    });
  }
}
