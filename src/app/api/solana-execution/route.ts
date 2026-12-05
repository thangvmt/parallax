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
  inspectSolanaExecutionTransaction,
  isValidSolanaAddress,
  isValidSolanaSignature,
  summarizeSolanaExecutionFingerprint,
} from "@/lib/solana";

export const maxDuration = 15;

export async function GET(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    await recordUsageMetric(request, { route: "solana_execution", outcome: "blocked_403" });
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("solana-execution", getClientIp(request), 10);
  if (!rl.allowed) {
    await recordUsageMetric(request, { route: "solana_execution", outcome: "rate_limited" });
    return rateLimitResponse(rl.resetSec);
  }

  const wallet = request.nextUrl.searchParams.get("wallet")?.trim() ?? "";
  if (!isValidSolanaAddress(wallet)) {
    return noStoreJson({ error: "Invalid Solana wallet address." }, 400);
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
    route: "solana_execution",
    outcome: "ok",
    target: wallet,
  });

  try {
    const startedAt = Date.now();
    const deadlineMs = startedAt + 9_000;
    const results = await Promise.all(
      txs.map((tx) => inspectSolanaExecutionTransaction(tx, wallet, deadlineMs))
    );
    const latencyMs = Date.now() - startedAt;
    const summary = summarizeSolanaExecutionFingerprint(results);

    return noStoreJson(
      {
        wallet,
        summary,
        results,
        xray: {
          label: `Solana RPC Execution Fingerprint (${txs.length} tx${txs.length === 1 ? "" : "s"})`,
          endpoint:
            "Solana RPC getTransaction (Jito Tip, Priority Fee & DEX Programs)",
          latencyMs,
          fetchedAt: new Date().toISOString(),
          docsUrl: "https://solana.com/docs/rpc/http/gettransaction",
          ok: summary.inspectedCount > 0,
          note:
            summary.inspectedCount > 0
              ? `${summary.inspectedCount}/${results.length} txs verified · ${summary.jitoTxCount} Jito · ${summary.dexPrograms.join(", ") || "No DEX tags"}`
              : "No verified RPC execution metadata returned",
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
