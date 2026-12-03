import { NextRequest, NextResponse } from "next/server";
import {
  type ApiXrayTrace,
  CoinGeckoApiError,
  CoinGeckoConfigError,
  RequestBudgetExceededError,
  UpstreamBudgetExceededError,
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
  checkSameOriginRequest,
  forbiddenOriginResponse,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { getDemoWalletAudit, lookupKnownOperator } from "@/lib/reality-index";
import {
  validatePoolOhlcvPayload,
  validateWalletBalancesPayload,
  validateWalletPnlPayload,
  validateWalletTradesPayload,
  validateWalletTransfersPayload,
} from "@/lib/schemas";
import { inspectSolanaAccount, isValidSolanaAddress } from "@/lib/solana";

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
  retryAfter?: number;
  note: string;
} {
  if (reason instanceof UpstreamBudgetExceededError) {
    return {
      status: "skipped_budget",
      retryAfter: reason.resetSec,
      note: "Skipped due to shared API minute budget.",
    };
  }
  if (reason instanceof RequestBudgetExceededError) {
    return {
      status: "skipped_budget",
      note: "Skipped to preserve route latency budget.",
    };
  }
  if (reason instanceof CoinGeckoApiError) {
    return {
      status: "error",
      note:
        reason.status === 429
          ? "Upstream rate limit encountered."
          : `Upstream error (${reason.status}).`,
    };
  }
  return {
    status: "error",
    note: "Upstream request failed.",
  };
}

export async function GET(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("audit-wallet", getClientIp(request), 15);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isValidSolanaAddress(address)) {
    return noStoreJson({ error: "Invalid Solana wallet address." }, 400);
  }
  if (!isCoinGeckoConfigured()) {
    const demo = getDemoWalletAudit(address);
    if (demo) {
      return noStoreJson({ ...demo, mode: "demo", demoMode: true }, 200);
    }
    return noStoreJson(
      {
        error:
          "Running in Zero-Key Demo Mode (2 sample wallets available offline: STONK #6 Human Whale and FOMO App Relayer). Add COINGECKO_API_KEY to .env.local to replay any arbitrary Solana wallet live.",
        mode: "demo",
        demoMode: true,
      },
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
              error: "Audit capacity reached. Please retry in a few seconds.",
            },
          },
        };
      }

      try {
        const deadlineMs = Date.now() + 23_000;
        const phase1Deadline = Math.min(deadlineMs, Date.now() + 14_000);
        const rpcDeadline = Math.min(deadlineMs, Date.now() + 3_500);
        const encodedAddr = encodeURIComponent(address);

        const [pnlRes, tradesRes, transfersRes, balancesRes, rpcRes] =
          await Promise.allSettled([
            getSolanaWalletPnl(address, 30, { deadlineMs: phase1Deadline }),
            getSolanaWalletTrades(address, { deadlineMs: phase1Deadline }),
            getSolanaWalletTransfers(address, { deadlineMs: phase1Deadline }),
            getSolanaWalletBalances(address, { deadlineMs: phase1Deadline }),
            inspectSolanaAccount(address, rpcDeadline),
          ]);

        if (
          rpcRes.status === "fulfilled" &&
          (rpcRes.value.kind === "mint" || rpcRes.value.kind === "program")
        ) {
          return {
            cacheable: false,
            ttlMs: 0,
            value: {
              status: 400,
              cacheable: false,
              body: {
                error:
                  rpcRes.value.kind === "mint"
                    ? "This address is a Solana token mint, not a wallet. Run Token Audit instead."
                    : "This address is an executable Solana program, not a trader wallet.",
              },
            },
          };
        }

        const xray: ApiXrayTrace[] = [];

        let pnlStatus: SourceStatus = "error";
        let walletPnl = null;
        if (pnlRes.status === "fulfilled") {
          walletPnl = validateWalletPnlPayload(pnlRes.value.data);
          if (walletPnl) {
            pnlStatus = "ok";
            xray.push(
              toXrayTrace(
                "Wallet Lifetime PnL",
                "https://docs.coingecko.com/reference/wallet-pnl",
                pnlRes.value
              )
            );
          } else {
            pnlStatus = "invalid_schema";
            xray.push({
              label: "Wallet Lifetime PnL",
              endpoint: pnlRes.value.endpoint,
              latencyMs: pnlRes.value.latencyMs,
              fetchedAt: pnlRes.value.fetchedAt,
              docsUrl: "https://docs.coingecko.com/reference/wallet-pnl",
              ok: false,
              note: "Upstream returned incomplete schema.",
            });
          }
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

        let tradesStatus: SourceStatus = "error";
        let walletTrades = null;
        if (tradesRes.status === "fulfilled") {
          walletTrades = validateWalletTradesPayload(tradesRes.value.data);
          if (walletTrades) {
            tradesStatus = "ok";
            xray.push(
              toXrayTrace(
                "Wallet DEX Trades",
                "https://docs.coingecko.com/reference/wallet-trades",
                tradesRes.value
              )
            );
          } else {
            tradesStatus = "invalid_schema";
            xray.push({
              label: "Wallet DEX Trades",
              endpoint: tradesRes.value.endpoint,
              latencyMs: tradesRes.value.latencyMs,
              fetchedAt: tradesRes.value.fetchedAt,
              docsUrl: "https://docs.coingecko.com/reference/wallet-trades",
              ok: false,
              note: "Upstream returned incomplete schema.",
            });
          }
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

        let transfersStatus: SourceStatus = "error";
        let walletTransfers = null;
        if (transfersRes.status === "fulfilled") {
          walletTransfers = validateWalletTransfersPayload(
            transfersRes.value.data
          );
          if (walletTransfers) {
            transfersStatus = "ok";
            xray.push(
              toXrayTrace(
                "Wallet Token Transfers",
                "https://docs.coingecko.com/reference/wallet-token-transfers",
                transfersRes.value
              )
            );
          } else {
            transfersStatus = "invalid_schema";
            xray.push({
              label: "Wallet Token Transfers",
              endpoint: transfersRes.value.endpoint,
              latencyMs: transfersRes.value.latencyMs,
              fetchedAt: transfersRes.value.fetchedAt,
              docsUrl:
                "https://docs.coingecko.com/reference/wallet-token-transfers",
              ok: false,
              note: "Upstream returned incomplete schema.",
            });
          }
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

        let balancesStatus: SourceStatus = "error";
        let walletBalances = null;
        if (balancesRes.status === "fulfilled") {
          walletBalances = validateWalletBalancesPayload(
            balancesRes.value.data
          );
          if (walletBalances) {
            balancesStatus = "ok";
            xray.push(
              toXrayTrace(
                "Wallet Token Balances",
                "https://docs.coingecko.com/reference/wallet-token-balances",
                balancesRes.value
              )
            );
          } else {
            balancesStatus = "invalid_schema";
            xray.push({
              label: "Wallet Token Balances",
              endpoint: balancesRes.value.endpoint,
              latencyMs: balancesRes.value.latencyMs,
              fetchedAt: balancesRes.value.fetchedAt,
              docsUrl:
                "https://docs.coingecko.com/reference/wallet-token-balances",
              ok: false,
              note: "Upstream returned incomplete schema.",
            });
          }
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
          const coreResults = [pnlRes, tradesRes, transfersRes, balancesRes];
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

          const anyThrottledOrTimeout = coreResults.some(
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
              status: anyThrottledOrTimeout ? 503 : 502,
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
        const rawTrades = walletTrades?.data ?? [];
        for (const t of rawTrades) {
          const a = t.attributes;
          if (a.is_anomalous || !a.pool_address) continue;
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
        let ohlcvErroredPools = 0;
        let ohlcvSkippedBudget = false;

        if (targetEntries.length > 0) {
          if (deadlineMs - Date.now() >= 4_500) {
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
                const validated = validatePoolOhlcvPayload(res.value.data);
                if (validated) {
                  ohlcvByPool[pool] = validated;
                  xray.push(
                    toXrayTrace(
                      `Pool 1m OHLCV (${pool.slice(0, 4)}...${pool.slice(-4)})`,
                      "https://docs.coingecko.com/reference/pool-ohlcv-contract-address",
                      res.value
                    )
                  );
                } else {
                  ohlcvErroredPools += 1;
                }
              } else if (
                res.reason instanceof UpstreamBudgetExceededError ||
                res.reason instanceof RequestBudgetExceededError
              ) {
                ohlcvSkippedBudget = true;
              } else {
                ohlcvErroredPools += 1;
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
          knownOperator: lookupKnownOperator(address),
          fetchedAt: new Date().toISOString(),
          sourceStatus: {
            pnl: pnlStatus,
            trades: tradesStatus,
            transfers: transfersStatus,
            balances: balancesStatus,
            ohlcvRequested: targetEntries.length,
            ohlcvRequestedPools: targetEntries.map(([pool]) => pool),
            ohlcvErroredPools,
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
