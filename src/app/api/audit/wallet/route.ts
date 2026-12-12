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
  KNOWN_AUTOMATED_BOTS,
  KNOWN_MANAGED_SOLANA_MINTS,
  KNOWN_PROTOCOL_SOLANA_MINTS,
  KNOWN_SOLANA_RELAYERS,
  type OhlcvPoolData,
  type SourceStatus,
  type WalletAuditResult,
  mergeOhlcvPoolData,
  selectPrimaryOhlcvWindows,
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
  recordUsageMetric,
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

function extractNextWalletTradesCursor(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const meta = (payload as { meta?: Record<string, unknown> }).meta;
  if (!meta || typeof meta !== "object") return null;
  const pagination =
    meta.pagination && typeof meta.pagination === "object"
      ? (meta.pagination as Record<string, unknown>)
      : null;
  const raw =
    (typeof meta.next_cursor === "string" ? meta.next_cursor : null) ??
    (pagination && typeof pagination.next_cursor === "string"
      ? pagination.next_cursor
      : null) ??
    (typeof meta.next === "string" ? meta.next : null);
  return raw && raw.trim().length > 0 ? raw.trim() : null;
}

function countUniqueRecentTradeTxs(
  items: Array<{
    id?: string;
    attributes?: { tx_hash?: string; is_anomalous?: boolean };
  }>
): number {
  const seen = new Set<string>();
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (it?.attributes?.is_anomalous) continue;
    const key = it?.attributes?.tx_hash?.trim() || it?.id || `row-${i}`;
    seen.add(key);
  }
  return seen.size;
}

interface CachedWalletPayload {
  status: number;
  retryAfter?: number;
  cacheable: boolean;
  body: { audit: WalletAuditResult; xray: ApiXrayTrace[] } | { error: string };
}

function isValidSharedWalletPayload(value: unknown): value is CachedWalletPayload {
  if (!value || typeof value !== "object") return false;
  const v = value as CachedWalletPayload;
  return (
    v.status === 200 &&
    v.cacheable === true &&
    Boolean(v.body && typeof v.body === "object" && "audit" in v.body)
  );
}

const walletCache = new CoalescedCache<CachedWalletPayload>(150, {
  sharedNamespace: "wallet:v3",
  sharedTtlSec: 120,
  validateShared: isValidSharedWalletPayload,
});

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
          "Running in Zero-Key Demo Mode (3 sample wallets available offline: Watchlist 10/10, Human Whale, and FOMO App Relayer). Add COINGECKO_API_KEY to .env.local to replay any arbitrary Solana wallet live.",
        mode: "demo",
        demoMode: true,
      },
      503
    );
  }

  if (KNOWN_MANAGED_SOLANA_MINTS[address] || KNOWN_PROTOCOL_SOLANA_MINTS[address]) {
    return noStoreJson(
      {
        error:
          "This address is a Solana token mint, not a wallet. Run Token Audit instead.",
      },
      400
    );
  }

  let metricOutcome: "ok" | "error" = "error";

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
        const rpcDeadline = Math.min(deadlineMs, Date.now() + 2_200);
        const rpcAccount = await inspectSolanaAccount(address, rpcDeadline);

        if (rpcAccount.kind === "mint" || rpcAccount.kind === "program") {
          return {
            cacheable: true,
            shareInRedis: false,
            ttlMs: 120_000,
            value: {
              status: 400,
              cacheable: false,
              body: {
                error:
                  rpcAccount.kind === "mint"
                    ? "This address is a Solana token mint, not a wallet. Run Token Audit instead."
                    : "This address is an executable Solana program, not a trader wallet.",
              },
            },
          };
        }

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
            const isKnownOperator = Boolean(
              KNOWN_SOLANA_RELAYERS[address] || KNOWN_AUTOMATED_BOTS[address]
            );
            let nextCursor = extractNextWalletTradesCursor(walletTrades);
            let pageIdx = 2;
            const seenTradeIds = new Set(walletTrades.data.map((it) => it.id));
            while (
              nextCursor &&
              !isKnownOperator &&
              pageIdx <= 3 &&
              countUniqueRecentTradeTxs(walletTrades.data) < 20 &&
              Date.now() < deadlineMs - 6_500
            ) {
              try {
                const nextRes = await getSolanaWalletTrades(address, {
                  cursor: nextCursor,
                  deadlineMs: Math.min(deadlineMs - 4_500, Date.now() + 4_500),
                  allowRetry: false,
                });
                const nextValidated = validateWalletTradesPayload(nextRes.data);
                if (!nextValidated) break;
                for (const item of nextValidated.data) {
                  if (!seenTradeIds.has(item.id)) {
                    seenTradeIds.add(item.id);
                    walletTrades.data.push(item);
                  }
                }
                xray.push(
                  toXrayTrace(
                    `Wallet DEX Trades (p${pageIdx})`,
                    "https://docs.coingecko.com/reference/wallet-trades",
                    nextRes
                  )
                );
                const candidateCursor = extractNextWalletTradesCursor(nextValidated);
                if (!candidateCursor || candidateCursor === nextCursor) break;
                nextCursor = candidateCursor;
                pageIdx += 1;
              } catch {
                // Fail-open on extra pages: keep Page 1 intact without inflating quota on errors
                break;
              }
            }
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

        // Fetch historical 1m OHLCV across top deduplicated primary-leg swap windows (limit 1000 = 16.6h each)
        const rawTrades = walletTrades?.data ?? [];
        const targetWindows = selectPrimaryOhlcvWindows(rawTrades, 8);
        const requestedPools = Array.from(
          new Set(targetWindows.map((w) => w.poolAddress))
        );

        const ohlcvByPool: Record<string, OhlcvPoolData> = {};
        const succeededPools = new Set<string>();
        const failedPools = new Set<string>();
        let ohlcvSkippedBudget = false;

        if (targetWindows.length > 0) {
          if (deadlineMs - Date.now() >= 4_500) {
            const ohlcvResults = await Promise.allSettled(
              targetWindows.map((win) =>
                getSolanaPoolOhlcv(win.poolAddress, "minute", 1, 1000, {
                  beforeTimestamp: win.beforeTimestamp,
                  includeEmptyIntervals: true,
                  deadlineMs,
                  allowRetry: false,
                })
              )
            );

            ohlcvResults.forEach((res, idx) => {
              const pool = targetWindows[idx].poolAddress;
              if (res.status === "fulfilled") {
                const validated = validatePoolOhlcvPayload(res.value.data);
                if (validated) {
                  ohlcvByPool[pool] = mergeOhlcvPoolData(
                    ohlcvByPool[pool],
                    validated
                  );
                  succeededPools.add(pool);
                  xray.push(
                    toXrayTrace(
                      `Pool 1m OHLCV (${pool.slice(0, 4)}...${pool.slice(-4)})`,
                      "https://docs.coingecko.com/reference/pool-ohlcv-contract-address",
                      res.value
                    )
                  );
                } else {
                  failedPools.add(pool);
                }
              } else if (
                res.reason instanceof UpstreamBudgetExceededError ||
                res.reason instanceof RequestBudgetExceededError
              ) {
                ohlcvSkippedBudget = true;
              } else {
                failedPools.add(pool);
              }
            });
          } else {
            ohlcvSkippedBudget = true;
          }
        }

        const ohlcvErroredPools = Array.from(failedPools).filter(
          (p) => !succeededPools.has(p)
        ).length;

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
            ohlcvRequested: requestedPools.length,
            ohlcvRequestedPools: requestedPools,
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
      { error: "Unexpected error while auditing Solana wallet." },
      500
    );
  } finally {
    await recordUsageMetric(request, {
      route: "audit_wallet",
      outcome: metricOutcome,
      ...(metricOutcome === "ok" ? { target: address } : {}),
    });
  }
}
