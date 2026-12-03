import { NextRequest, NextResponse } from "next/server";
import {
  type ApiXrayTrace,
  CoinGeckoApiError,
  CoinGeckoConfigError,
  RequestBudgetExceededError,
  getSolanaPoolOhlcv,
  getSolanaWalletBalances,
  getSolanaWalletPnl,
  getSolanaWalletTrades,
  getSolanaWalletTransfers,
  isCoinGeckoConfigured,
  toXrayTrace,
} from "@/lib/coingecko";
import {
  type OhlcvPoolData,
  type SourceStatus,
  type WalletAuditResult,
  simulateWalletCopyLatency,
} from "@/lib/forensics";
import {
  CoalescedCache,
  acquireAuditSlot,
  applyCacheHeaders,
  checkRateLimit,
  consumeUpstreamBudget,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { isValidSolanaAddress } from "@/lib/solana";

export const maxDuration = 30;

interface CachedWalletPayload {
  status: number;
  retryAfter?: number;
  cacheable: boolean;
  body: { audit: WalletAuditResult; xray: ApiXrayTrace[] } | { error: string };
}

const walletCache = new CoalescedCache<CachedWalletPayload>(150);

function classifyRejection(reason: unknown): {
  status: SourceStatus;
  transientStatus: number;
  note: string;
} {
  if (reason instanceof RequestBudgetExceededError) {
    return {
      status: "skipped_budget",
      transientStatus: 504,
      note: "Skipped to preserve route latency budget.",
    };
  }
  if (reason instanceof CoinGeckoApiError) {
    return {
      status: "error",
      transientStatus: reason.status,
      note:
        reason.status === 429
          ? "Upstream rate limit encountered."
          : `Upstream error (${reason.status}).`,
    };
  }
  return {
    status: "error",
    transientStatus: 502,
    note: "Upstream request failed.",
  };
}

export async function GET(request: NextRequest) {
  const rl = checkRateLimit("audit-wallet", getClientIp(request), 15);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isValidSolanaAddress(address)) {
    return noStoreJson({ error: "Invalid Solana wallet address." }, 400);
  }
  if (!isCoinGeckoConfigured()) {
    return noStoreJson(
      { error: "COINGECKO_API_KEY is not configured on the server." },
      503
    );
  }

  try {
    const result = await walletCache.getOrRun(address, async () => {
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
              error:
                "Audit capacity reached. Please retry in a few seconds.",
            },
          },
        };
      }

      try {
        const coreBudget = consumeUpstreamBudget(4);
        if (!coreBudget.allowed) {
          return {
            cacheable: false,
            ttlMs: 0,
            value: {
              status: 429,
              retryAfter: coreBudget.resetSec,
              cacheable: false,
              body: {
                error: `Shared API budget reached. Please wait ${coreBudget.resetSec}s and retry.`,
              },
            },
          };
        }

        const deadlineMs = Date.now() + 23_000;
        const phase1Deadline = Math.min(deadlineMs, Date.now() + 14_000);
        const encodedAddr = encodeURIComponent(address);

        const [pnlRes, tradesRes, transfersRes, balancesRes] =
          await Promise.allSettled([
            getSolanaWalletPnl(address, 30, { deadlineMs: phase1Deadline }),
            getSolanaWalletTrades(address, { deadlineMs: phase1Deadline }),
            getSolanaWalletTransfers(address, { deadlineMs: phase1Deadline }),
            getSolanaWalletBalances(address, { deadlineMs: phase1Deadline }),
          ]);

        const xray: ApiXrayTrace[] = [];

        let pnlStatus: SourceStatus = "ok";
        const walletPnl =
          pnlRes.status === "fulfilled" ? pnlRes.value.data : null;
        if (pnlRes.status === "fulfilled") {
          xray.push(
            toXrayTrace(
              "Wallet Lifetime PnL",
              "https://docs.coingecko.com/reference/wallet-pnl",
              pnlRes.value
            )
          );
        } else {
          const info = classifyRejection(pnlRes.reason);
          pnlStatus = info.status;
          xray.push({
            label: "Wallet Lifetime PnL",
            endpoint: `/onchain/wallets/${encodedAddr}/pnl`,
            latencyMs: 0,
            fetchedAt: new Date().toISOString(),
            docsUrl: "https://docs.coingecko.com/reference/wallet-pnl",
            ok: false,
            note: info.note,
          });
        }

        let tradesStatus: SourceStatus = "ok";
        const walletTrades =
          tradesRes.status === "fulfilled" ? tradesRes.value.data : null;
        if (tradesRes.status === "fulfilled") {
          xray.push(
            toXrayTrace(
              "Wallet DEX Trades",
              "https://docs.coingecko.com/reference/wallet-trades",
              tradesRes.value
            )
          );
        } else {
          const info = classifyRejection(tradesRes.reason);
          tradesStatus = info.status;
          xray.push({
            label: "Wallet DEX Trades",
            endpoint: `/onchain/networks/solana/wallets/${encodedAddr}/trades`,
            latencyMs: 0,
            fetchedAt: new Date().toISOString(),
            docsUrl: "https://docs.coingecko.com/reference/wallet-trades",
            ok: false,
            note: info.note,
          });
        }

        let transfersStatus: SourceStatus = "ok";
        const walletTransfers =
          transfersRes.status === "fulfilled" ? transfersRes.value.data : null;
        if (transfersRes.status === "fulfilled") {
          xray.push(
            toXrayTrace(
              "Wallet Token Transfers",
              "https://docs.coingecko.com/reference/wallet-token-transfers",
              transfersRes.value
            )
          );
        } else {
          const info = classifyRejection(transfersRes.reason);
          transfersStatus = info.status;
          xray.push({
            label: "Wallet Token Transfers",
            endpoint: `/onchain/networks/solana/wallets/${encodedAddr}/transfers`,
            latencyMs: 0,
            fetchedAt: new Date().toISOString(),
            docsUrl:
              "https://docs.coingecko.com/reference/wallet-token-transfers",
            ok: false,
            note: info.note,
          });
        }

        let balancesStatus: SourceStatus = "ok";
        const walletBalances =
          balancesRes.status === "fulfilled" ? balancesRes.value.data : null;
        if (balancesRes.status === "fulfilled") {
          xray.push(
            toXrayTrace(
              "Wallet Token Balances",
              "https://docs.coingecko.com/reference/wallet-token-balances",
              balancesRes.value
            )
          );
        } else {
          const info = classifyRejection(balancesRes.reason);
          balancesStatus = info.status;
          xray.push({
            label: "Wallet Token Balances",
            endpoint: `/onchain/wallets/${encodedAddr}/balances`,
            latencyMs: 0,
            fetchedAt: new Date().toISOString(),
            docsUrl:
              "https://docs.coingecko.com/reference/wallet-token-balances",
            ok: false,
            note: info.note,
          });
        }

        const statuses = [
          pnlStatus,
          tradesStatus,
          transfersStatus,
          balancesStatus,
        ];
        if (statuses.every((s) => s !== "ok")) {
          const anyConfigErr = [pnlRes, tradesRes, transfersRes, balancesRes].some(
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
          const anyThrottledOrBudget = [
            pnlRes,
            tradesRes,
            transfersRes,
            balancesRes,
          ].some(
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
              status: anyThrottledOrBudget ? 503 : 502,
              cacheable: false,
              body: {
                error:
                  "Upstream Solana wallet data is temporarily unavailable. Please try again shortly.",
              },
            },
          };
        }

        // Fetch historical 1m OHLCV anchored around each pool's latest trade timestamp (up to 4 pools)
        const poolWindowTargets = new Map<string, number>();
        const rawTrades = Array.isArray(walletTrades?.data)
          ? walletTrades.data
          : [];
        for (const t of rawTrades) {
          const a = t?.attributes;
          if (!a || a.is_anomalous || !a.pool_address) continue;
          const epochSec = Math.floor(Date.parse(a.block_timestamp) / 1_000);
          if (!Number.isFinite(epochSec)) continue;
          const existing = poolWindowTargets.get(a.pool_address);
          if (existing === undefined) {
            if (poolWindowTargets.size >= 4) continue;
            poolWindowTargets.set(a.pool_address, epochSec);
          } else if (epochSec > existing) {
            poolWindowTargets.set(a.pool_address, epochSec);
          }
        }

        const ohlcvByPool: Record<string, OhlcvPoolData> = {};
        const targetEntries = Array.from(poolWindowTargets.entries());
        let ohlcvSucceeded = 0;
        let ohlcvSkippedBudget = false;

        if (targetEntries.length > 0) {
          const remainingBudgetMs = deadlineMs - Date.now();
          const hasTime = remainingBudgetMs >= 4_500;
          const ohlcvBudget = hasTime
            ? consumeUpstreamBudget(targetEntries.length)
            : { allowed: false, remaining: 0, resetSec: 5 };

          if (hasTime && ohlcvBudget.allowed) {
            const ohlcvResults = await Promise.allSettled(
              targetEntries.map(([pool, latestEpoch]) =>
                getSolanaPoolOhlcv(pool, "minute", 1, 100, {
                  beforeTimestamp: latestEpoch + 600,
                  includeEmptyIntervals: true,
                  deadlineMs,
                  allowRetry: false,
                })
              )
            );

            ohlcvResults.forEach((res, idx) => {
              const [pool] = targetEntries[idx];
              if (res.status === "fulfilled") {
                ohlcvSucceeded += 1;
                ohlcvByPool[pool] = {
                  candles: res.value.data?.data?.attributes?.ohlcv_list ?? [],
                  baseAddress: res.value.data?.meta?.base?.address,
                  baseSymbol: res.value.data?.meta?.base?.symbol,
                  quoteAddress: res.value.data?.meta?.quote?.address,
                  quoteSymbol: res.value.data?.meta?.quote?.symbol,
                };
                xray.push(
                  toXrayTrace(
                    `Pool 1m OHLCV (${pool.slice(0, 4)}...${pool.slice(-4)})`,
                    "https://docs.coingecko.com/reference/pool-ohlcv-contract-address",
                    res.value
                  )
                );
              }
            });
          } else {
            ohlcvSkippedBudget = true;
          }
        }

        const audit = simulateWalletCopyLatency({
          walletAddress: address,
          walletPnl,
          walletTrades,
          walletTransfers,
          walletBalances,
          ohlcvByPool,
          sourceStatus: {
            pnl: pnlStatus,
            trades: tradesStatus,
            transfers: transfersStatus,
            balances: balancesStatus,
            ohlcvRequested: targetEntries.length,
            ohlcvSucceeded,
            ohlcvSkippedBudget,
          },
        });

        const cacheable =
          !audit.coverage.degraded && audit.copyabilityScore !== null;

        return {
          cacheable,
          ttlMs: cacheable ? 60_000 : 0,
          value: {
            status: 200,
            cacheable,
            body: { audit, xray },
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

    if (!result.cacheable) {
      return noStoreJson(result.body, 200);
    }

    return applyCacheHeaders(NextResponse.json(result.body), 120, 600);
  } catch (err) {
    if (err instanceof CoinGeckoConfigError) {
      return noStoreJson({ error: err.message }, 503);
    }
    return noStoreJson(
      { error: "Unexpected error while auditing Solana wallet." },
      500
    );
  }
}
