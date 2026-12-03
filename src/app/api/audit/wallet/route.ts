import { NextRequest, NextResponse } from "next/server";
import {
  type ApiXrayTrace,
  CoinGeckoConfigError,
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
  simulateWalletCopyLatency,
} from "@/lib/forensics";
import {
  applyCacheHeaders,
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { isValidSolanaAddress } from "@/lib/solana";

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const rl = checkRateLimit("audit-wallet", getClientIp(request), 15);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: "Invalid Solana wallet address." },
      { status: 400 }
    );
  }
  if (!isCoinGeckoConfigured()) {
    return NextResponse.json(
      { error: "COINGECKO_API_KEY is not configured on the server." },
      { status: 503 }
    );
  }

  try {
    const [pnlRes, tradesRes, transfersRes, balancesRes] =
      await Promise.allSettled([
        getSolanaWalletPnl(address, 30),
        getSolanaWalletTrades(address),
        getSolanaWalletTransfers(address),
        getSolanaWalletBalances(address),
      ]);

    const xray: ApiXrayTrace[] = [];

    const walletPnl = pnlRes.status === "fulfilled" ? pnlRes.value.data : null;
    if (pnlRes.status === "fulfilled") {
      xray.push(
        toXrayTrace(
          "Wallet Lifetime PnL",
          "https://docs.coingecko.com/reference/wallet-pnl",
          pnlRes.value
        )
      );
    }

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
    }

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
    }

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
    }

    // Fetch historical 1m OHLCV anchored around each pool's latest trade timestamp (up to 4 pools)
    const poolWindowTargets = new Map<string, number>();
    for (const t of walletTrades?.data ?? []) {
      const a = t.attributes;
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
    if (targetEntries.length > 0) {
      const ohlcvResults = await Promise.allSettled(
        targetEntries.map(([pool, latestEpoch]) =>
          getSolanaPoolOhlcv(pool, "minute", 1, 100, {
            beforeTimestamp: latestEpoch + 600,
            includeEmptyIntervals: true,
          })
        )
      );

      ohlcvResults.forEach((res, idx) => {
        const [pool] = targetEntries[idx];
        if (res.status === "fulfilled") {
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
    }

    const audit = simulateWalletCopyLatency({
      walletAddress: address,
      walletPnl,
      walletTrades,
      walletTransfers,
      walletBalances,
      ohlcvByPool,
    });

    return applyCacheHeaders(NextResponse.json({ audit, xray }), 120, 600);
  } catch (err) {
    if (err instanceof CoinGeckoConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: "Unexpected error while auditing Solana wallet." },
      { status: 500 }
    );
  }
}
