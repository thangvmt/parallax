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
import type { OhlcvCandleTuple } from "@/lib/coingecko-types";
import { simulateWalletCopyLatency } from "@/lib/forensics";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(request: NextRequest) {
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

    // Fetch 1m OHLCV for up to 3 distinct recent pools so recent trades get real candle replay
    const poolAddresses: string[] = [];
    const seenPools = new Set<string>();
    for (const t of walletTrades?.data ?? []) {
      const pool = t.attributes?.pool_address;
      if (pool && !seenPools.has(pool)) {
        seenPools.add(pool);
        poolAddresses.push(pool);
      }
      if (poolAddresses.length >= 3) {
        break;
      }
    }

    const ohlcvByPool: Record<string, OhlcvCandleTuple[]> = {};
    if (poolAddresses.length > 0) {
      const ohlcvResults = await Promise.allSettled(
        poolAddresses.map((pool) => getSolanaPoolOhlcv(pool, "minute", 1, 120))
      );
      ohlcvResults.forEach((res, idx) => {
        const pool = poolAddresses[idx];
        if (res.status === "fulfilled") {
          ohlcvByPool[pool] = res.value.data?.data?.attributes?.ohlcv_list ?? [];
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

    return NextResponse.json({ audit, xray });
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
