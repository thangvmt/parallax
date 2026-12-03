import { NextRequest, NextResponse } from "next/server";
import {
  type ApiXrayTrace,
  CoinGeckoApiError,
  CoinGeckoConfigError,
  getSolanaTokenInfo,
  getSolanaTokenOverview,
  getSolanaTopHolders,
  getSolanaTopTraders,
  isCoinGeckoConfigured,
  toXrayTrace,
} from "@/lib/coingecko";
import { summarizeTokenAudit } from "@/lib/forensics";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(request: NextRequest) {
  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: "Invalid Solana token address." },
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
    const [overviewRes, infoRes, holdersRes, tradersRes] =
      await Promise.allSettled([
        getSolanaTokenOverview(address),
        getSolanaTokenInfo(address),
        getSolanaTopHolders(address, 20),
        getSolanaTopTraders(address, 20),
      ]);

    const xray: ApiXrayTrace[] = [];

    const tokenOverview =
      overviewRes.status === "fulfilled" ? overviewRes.value.data : null;
    if (overviewRes.status === "fulfilled") {
      xray.push(
        toXrayTrace(
          "Token Market & Top Pools",
          "https://docs.coingecko.com/reference/token-data-contract-address",
          overviewRes.value
        )
      );
    }

    const tokenInfo = infoRes.status === "fulfilled" ? infoRes.value.data : null;
    if (infoRes.status === "fulfilled") {
      xray.push(
        toXrayTrace(
          "Token Security & GT Score",
          "https://docs.coingecko.com/reference/token-info-contract-address",
          infoRes.value
        )
      );
    }

    const topHolders =
      holdersRes.status === "fulfilled" ? holdersRes.value.data : null;
    if (holdersRes.status === "fulfilled") {
      xray.push(
        toXrayTrace(
          "Top Holders Concentration",
          "https://docs.coingecko.com/reference/top-token-holders-token-address",
          holdersRes.value
        )
      );
    }

    let topTraders = null;
    let topTradersUnavailableReason: string | null = null;
    if (tradersRes.status === "fulfilled") {
      topTraders = tradersRes.value.data;
      xray.push(
        toXrayTrace(
          "Top Traders Leaderboard",
          "https://docs.coingecko.com/reference/top-token-traders-token-address",
          tradersRes.value
        )
      );
    } else {
      const reason = tradersRes.reason;
      const status = reason instanceof CoinGeckoApiError ? reason.status : 0;
      topTradersUnavailableReason =
        status === 400 || status === 404 || status === 422
          ? "CoinGecko Top Traders covers tokens created after Sep 1, 2023 and excludes stablecoins and wrapped SOL."
          : "Top Traders data is temporarily unavailable for this token.";
      xray.push({
        label: "Top Traders Leaderboard",
        endpoint: `/onchain/networks/solana/tokens/${address}/top_traders`,
        latencyMs: 0,
        fetchedAt: new Date().toISOString(),
        docsUrl:
          "https://docs.coingecko.com/reference/top-token-traders-token-address",
        ok: false,
        note: topTradersUnavailableReason,
      });
    }

    if (!tokenOverview && !tokenInfo) {
      return NextResponse.json(
        {
          error:
            "Token metadata was not found on Solana. If this is a user wallet address, switch to Wallet Simulator mode.",
        },
        { status: 404 }
      );
    }

    const audit = summarizeTokenAudit({
      tokenAddress: address,
      tokenOverview,
      tokenInfo,
      topHolders,
      topTraders,
      topTradersUnavailableReason,
    });

    return NextResponse.json({ audit, xray });
  } catch (err) {
    if (err instanceof CoinGeckoConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: "Unexpected error while auditing Solana token." },
      { status: 500 }
    );
  }
}
