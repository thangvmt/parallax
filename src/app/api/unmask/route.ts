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
  unmaskRelayerTransaction,
} from "@/lib/solana";

export const maxDuration = 15;

export async function GET(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    await recordUsageMetric(request, { route: "unmask", outcome: "blocked_403" });
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("unmask", getClientIp(request), 10);
  if (!rl.allowed) {
    await recordUsageMetric(request, { route: "unmask", outcome: "rate_limited" });
    return rateLimitResponse(rl.resetSec);
  }

  const relayer = request.nextUrl.searchParams.get("relayer")?.trim() ?? "";
  if (!isValidSolanaAddress(relayer)) {
    return noStoreJson({ error: "Invalid relayer wallet address." }, 400);
  }

  const rawTxs = request.nextUrl.searchParams.get("txs")?.trim() ?? "";
  const txs = Array.from(
    new Set(
      rawTxs
        .split(",")
        .slice(0, 10)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ).slice(0, 3);

  if (txs.length === 0 || txs.some((tx) => !isValidSolanaSignature(tx))) {
    return noStoreJson(
      { error: "Provide 1 to 3 valid Solana transaction signatures." },
      400
    );
  }

  const releaseSlot = acquireAuditSlot();
  if (!releaseSlot) {
    const resp = noStoreJson(
      { error: "RPC inspection capacity reached. Please retry in a few seconds." },
      503
    );
    resp.headers.set("Retry-After", "3");
    return resp;
  }

  const usageMetric = recordUsageMetric(request, {
    route: "unmask",
    outcome: "ok",
    target: relayer,
  });

  try {
    const startedAt = Date.now();
    const deadlineMs = startedAt + 9_000;
    const results = await Promise.all(
      txs.map((tx) => unmaskRelayerTransaction(tx, relayer, deadlineMs))
    );
    const latencyMs = Date.now() - startedAt;
    const observedExternalCount = results.filter(
      (r) =>
        !r.rpcErrored &&
        !r.errorReason &&
        (r.relayerRole === "fee_payer" || r.relayerRole === "signer") &&
        (r.coSigners.length > 0 || Boolean(r.feePayerSponsor))
    ).length;
    const validTransportCount = results.filter((r) => !r.rpcErrored).length;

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
          ok: observedExternalCount > 0,
          note:
            observedExternalCount > 0
              ? `${observedExternalCount}/${results.length} tx(s) with observed external signers/fee payers`
              : validTransportCount > 0
                ? "0 external co-signers observed in sampled txs"
                : "RPC inspection failed or timed out",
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
