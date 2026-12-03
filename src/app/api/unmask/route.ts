import { NextRequest } from "next/server";
import { isCoinGeckoConfigured } from "@/lib/coingecko";
import {
  checkRateLimit,
  checkSameOriginRequest,
  forbiddenOriginResponse,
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
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    return forbiddenOriginResponse();
  }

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

  const startedAt = Date.now();
  const deadlineMs = startedAt + 9_000;
  const results = await Promise.all(
    txs.map((tx) => unmaskRelayerTransaction(tx, relayer, deadlineMs))
  );
  const latencyMs = Date.now() - startedAt;
  const successCount = results.filter((r) => Boolean(r.realSigner)).length;

  return noStoreJson(
    {
      relayer,
      results,
      xray: {
        label: `Solana RPC Co-Signer Inspection (${txs.length} tx${txs.length === 1 ? "" : "s"})`,
        endpoint: "Solana RPC getTransaction (maxSupportedTransactionVersion=1)",
        latencyMs,
        fetchedAt: new Date().toISOString(),
        docsUrl: "https://solana.com/docs/rpc/http/gettransaction",
        ok: results.some((r) => !r.rpcErrored),
        note: `${successCount}/${results.length} co-signer(s) extracted`,
      },
      mode: isCoinGeckoConfigured() ? "live" : "demo",
      demoMode: !isCoinGeckoConfigured(),
    },
    200
  );
}
