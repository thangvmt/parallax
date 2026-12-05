import { NextRequest } from "next/server";
import { isCoinGeckoConfigured } from "@/lib/coingecko";
import {
  acquireAuditSlot,
  checkRateLimit,
  checkSameOriginRequest,
  forbiddenOriginResponse,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
  recordUsageMetric,
} from "@/lib/rate-limit";
import {
  isValidSolanaAddress,
  isValidSolanaSignature,
  verifySolanaTransaction,
} from "@/lib/solana";

export const maxDuration = 15;

export async function GET(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    await recordUsageMetric(request, { route: "tx_verify", outcome: "blocked_403" });
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("tx-verify", getClientIp(request), 20);
  if (!rl.allowed) {
    await recordUsageMetric(request, { route: "tx_verify", outcome: "rate_limited" });
    return rateLimitResponse(rl.resetSec);
  }

  const txHash = request.nextUrl.searchParams.get("tx")?.trim() ?? "";
  if (!isValidSolanaSignature(txHash)) {
    return noStoreJson(
      { error: "Invalid Solana transaction signature." },
      400
    );
  }

  const rawWallet = request.nextUrl.searchParams.get("wallet")?.trim() ?? "";
  if (rawWallet && !isValidSolanaAddress(rawWallet)) {
    return noStoreJson({ error: "Invalid Solana wallet address." }, 400);
  }

  const releaseSlot = acquireAuditSlot();
  if (!releaseSlot) {
    const resp = noStoreJson(
      { error: "RPC verification capacity reached. Please retry shortly." },
      503
    );
    resp.headers.set("Retry-After", "3");
    return resp;
  }

  const usageMetric = recordUsageMetric(request, {
    route: "tx_verify",
    outcome: "ok",
    target: rawWallet || txHash.slice(0, 16),
  });

  try {
    const startedAt = Date.now();
    const deadlineMs = startedAt + 8_000;
    const verification = await verifySolanaTransaction(
      txHash,
      rawWallet || null,
      deadlineMs
    );
    const latencyMs = Date.now() - startedAt;

    return noStoreJson(
      {
        verification,
        xray: {
          label: "Solana RPC On-Chain Tx Verification (Slot & Balance Deltas)",
          endpoint: "Solana RPC getTransaction (maxSupportedTransactionVersion=1)",
          latencyMs,
          fetchedAt: new Date().toISOString(),
          docsUrl: "https://solana.com/docs/rpc/http/gettransaction",
          ok: verification.verified,
          note: verification.verified
            ? [
                `Slot ${verification.slot ?? "N/A"}`,
                ...(verification.walletRole === "absent"
                  ? ["target wallet absent from tx"]
                  : []),
                verification.tokenBalanceMetadataIncomplete
                  ? "token balance metadata unavailable"
                  : `${verification.tokenChanges.length} token balance delta(s)`,
              ].join(" · ")
            : verification.errorReason ?? "Verification unavailable",
        },
        mode: isCoinGeckoConfigured() ? "live" : "demo",
        demoMode: !isCoinGeckoConfigured(),
      },
      200
    );
  } finally {
    releaseSlot();
    await usageMetric;
  }
}
