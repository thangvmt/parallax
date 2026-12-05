import { NextRequest } from "next/server";
import { isCoinGeckoConfigured } from "@/lib/coingecko";
import { fetchJupiterRoundTripQuote, USDC_MINT } from "@/lib/jupiter";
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
import { getSolanaMintDecimals, isValidSolanaAddress } from "@/lib/solana";

export const maxDuration = 15;

const ALLOWED_SIZES = new Set([500, 1000, 5000]);

export async function GET(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    await recordUsageMetric(request, { route: "quote", outcome: "blocked_403" });
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("quote", getClientIp(request), 20);
  if (!rl.allowed) {
    await recordUsageMetric(request, { route: "quote", outcome: "rate_limited" });
    return rateLimitResponse(rl.resetSec);
  }

  const mint = request.nextUrl.searchParams.get("mint")?.trim() ?? "";
  if (!isValidSolanaAddress(mint) || mint === USDC_MINT) {
    return noStoreJson(
      { error: "Provide a valid non-USDC Solana token mint address." },
      400
    );
  }

  const rawSize = request.nextUrl.searchParams.get("sizeUsd")?.trim() ?? "1000";
  const sizeUsd = Number(rawSize);
  if (!Number.isInteger(sizeUsd) || !ALLOWED_SIZES.has(sizeUsd)) {
    return noStoreJson(
      { error: "sizeUsd must be one of 500, 1000, or 5000." },
      400
    );
  }

  const releaseSlot = acquireAuditSlot();
  if (!releaseSlot) {
    const resp = noStoreJson(
      { error: "Quote capacity reached. Please retry shortly." },
      503
    );
    resp.headers.set("Retry-After", "3");
    return resp;
  }

  const usageMetric = recordUsageMetric(request, {
    route: "quote",
    outcome: "ok",
    target: `${mint}:${sizeUsd}`,
  });

  try {
    const deadlineMs = Date.now() + 9_000;
    const rawDec = request.nextUrl.searchParams.get("decimals")?.trim();
    const parsedDec =
      rawDec !== undefined && rawDec !== "" ? Number(rawDec) : null;
    const tokenDecimals =
      parsedDec !== null &&
      Number.isInteger(parsedDec) &&
      parsedDec >= 0 &&
      parsedDec <= 18
        ? parsedDec
        : await getSolanaMintDecimals(mint, deadlineMs).catch(() => null);

    const quote = await fetchJupiterRoundTripQuote({
      mint,
      sizeUsd,
      tokenDecimals,
      deadlineMs,
    });

    const routeSummary =
      quote.buyRouteLabels.length > 0 || quote.sellRouteLabels.length > 0
        ? `Buy: ${quote.buyRouteLabels.join(" -> ") || "Direct"} | Sell: ${quote.sellRouteLabels.join(" -> ") || "Direct"}`
        : "Jupiter Swap v1 two-way route";

    return noStoreJson(
      {
        quote,
        xray: {
          label: `Jupiter Swap v1 Two-Quote Round-Trip Estimate ($${sizeUsd.toLocaleString("en-US")})`,
          endpoint: "GET https://api.jup.ag/swap/v1/quote (2 independent Buy + Sell quotes)",
          latencyMs: quote.latencyMs,
          fetchedAt: quote.fetchedAt,
          docsUrl: "https://developers.jup.ag/docs/api-reference/swap/v1/quote",
          ok: true,
          note: `${quote.roundTripCostBps} bps ($${quote.roundTripLossUsd.toFixed(2)}) · ${routeSummary}`,
        },
        mode: isCoinGeckoConfigured() ? "live" : "demo",
        demoMode: !isCoinGeckoConfigured(),
      },
      200
    );
  } catch (err) {
    const msg =
      err instanceof Error && /budget|timeout/i.test(err.message)
        ? "Jupiter quote timed out. Please retry shortly."
        : "No executable Jupiter v1 USDC round-trip route available for this size right now.";
    const status = err instanceof Error && /budget|timeout/i.test(err.message) ? 503 : 502;
    return noStoreJson(
      {
        error: msg,
        mode: isCoinGeckoConfigured() ? "live" : "demo",
        demoMode: !isCoinGeckoConfigured(),
      },
      status
    );
  } finally {
    releaseSlot();
    await usageMetric;
  }
}
