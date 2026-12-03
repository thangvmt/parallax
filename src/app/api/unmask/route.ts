import { NextRequest } from "next/server";
import { isCoinGeckoConfigured } from "@/lib/coingecko";
import {
  checkRateLimit,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
} from "@/lib/rate-limit";
import {
  isValidSolanaAddress,
  isValidSolanaSignature,
  unmaskRelayerTransaction,
} from "@/lib/solana";

export const maxDuration = 15;

export async function GET(request: NextRequest) {
  const rl = checkRateLimit("unmask", getClientIp(request), 10);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  const relayer = request.nextUrl.searchParams.get("relayer")?.trim() ?? "";
  if (!isValidSolanaAddress(relayer)) {
    return noStoreJson({ error: "Invalid relayer wallet address." }, 400);
  }

  const rawTxs = request.nextUrl.searchParams.get("txs")?.trim() ?? "";
  const txs = rawTxs
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  if (txs.length === 0 || txs.some((tx) => !isValidSolanaSignature(tx))) {
    return noStoreJson(
      { error: "Provide 1 to 3 valid Solana transaction signatures." },
      400
    );
  }

  const deadlineMs = Date.now() + 9_000;
  const results = await Promise.all(
    txs.map((tx) => unmaskRelayerTransaction(tx, relayer, deadlineMs))
  );

  return noStoreJson(
    {
      relayer,
      results,
      mode: isCoinGeckoConfigured() ? "live" : "demo",
      demoMode: !isCoinGeckoConfigured(),
    },
    200
  );
}
