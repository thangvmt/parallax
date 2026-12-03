import { NextRequest, NextResponse } from "next/server";
import { getSolanaTokenOverview } from "@/lib/coingecko";
import {
  TtlCache,
  applyCacheHeaders,
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { inspectSolanaAccount, isValidSolanaAddress } from "@/lib/solana";

export const maxDuration = 15;

const resolveCache = new TtlCache<"token" | "wallet">(500);

export async function GET(request: NextRequest) {
  const rl = checkRateLimit("resolve", getClientIp(request), 30);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: "Please enter a valid Solana token mint or wallet address." },
      { status: 400 }
    );
  }

  const cached = resolveCache.get(address);
  if (cached) {
    return applyCacheHeaders(
      NextResponse.json({ address, kind: cached }),
      300,
      600
    );
  }

  const inspection = await inspectSolanaAccount(address);
  if (inspection.kind === "mint") {
    resolveCache.set(address, "token", 120_000);
    return applyCacheHeaders(
      NextResponse.json({ address, kind: "token" }),
      300,
      600
    );
  }
  if (inspection.kind === "wallet") {
    resolveCache.set(address, "wallet", 120_000);
    return applyCacheHeaders(
      NextResponse.json({ address, kind: "wallet" }),
      300,
      600
    );
  }

  // Only fall back to CoinGecko if RPC actually responded without rate-limit/timeout errors
  if (!inspection.rpcErrored) {
    try {
      const tokenRes = await getSolanaTokenOverview(address);
      if (tokenRes.data?.data?.attributes?.address) {
        resolveCache.set(address, "token", 120_000);
        return applyCacheHeaders(
          NextResponse.json({ address, kind: "token" }),
          300,
          600
        );
      }
    } catch {
      // Not indexed as a token, treat as wallet
    }
  }

  resolveCache.set(address, "wallet", 120_000);
  return applyCacheHeaders(
    NextResponse.json({ address, kind: "wallet" }),
    120,
    300
  );
}
