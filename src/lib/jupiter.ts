import "server-only";
import { CoalescedCache } from "./rate-limit";
import { isValidSolanaAddress } from "./solana";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const DEFAULT_JUPITER_QUOTE_URL = "https://api.jup.ag/swap/v1/quote";
const ALLOWED_JUPITER_HOSTS = new Set(["api.jup.ag", "lite-api.jup.ag"]);

export interface JupiterRoundTripQuoteResult {
  mint: string;
  sizeUsd: number;
  usdcInRaw: string;
  tokenOutRaw: string;
  usdcBackRaw: string;
  tokenDecimals: number | null;
  effectiveBuyPriceUsd: number | null;
  effectiveSellPriceUsd: number | null;
  roundTripReturnUsd: number;
  roundTripLossUsd: number;
  roundTripCostBps: number;
  buyPriceImpactPct: number | null;
  sellPriceImpactPct: number | null;
  buyRouteLabels: string[];
  sellRouteLabels: string[];
  buyContextSlot: number | null;
  sellContextSlot: number | null;
  contextSlot: number | null;
  fetchedAt: string;
  latencyMs: number;
}

interface RawJupiterQuoteResponse {
  inAmount?: string;
  outAmount?: string;
  priceImpactPct?: string | number | null;
  contextSlot?: number;
  routePlan?: Array<{
    swapInfo?: {
      label?: string;
    };
  }>;
}

/**
 * Validates that JUPITER_QUOTE_URL targets an HTTPS allowlisted Jupiter Swap v1 endpoint
 * with no embedded credentials, query strings, or hash fragments.
 */
export function validateJupiterQuoteUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid JUPITER_QUOTE_URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("JUPITER_QUOTE_URL must use https://.");
  }
  if (!ALLOWED_JUPITER_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      "JUPITER_QUOTE_URL must target api.jup.ag or lite-api.jup.ag."
    );
  }
  if (parsed.port !== "") {
    throw new Error("JUPITER_QUOTE_URL must use default HTTPS port.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error(
      "JUPITER_QUOTE_URL must not contain credentials, query params, or hash fragments."
    );
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  if (cleanPath !== "/swap/v1/quote") {
    throw new Error("JUPITER_QUOTE_URL path must be /swap/v1/quote.");
  }
  return `${parsed.origin}${cleanPath}`;
}

let quoteCache = new CoalescedCache<JupiterRoundTripQuoteResult>(200);

export function resetJupiterQuoteCacheForTests() {
  quoteCache = new CoalescedCache<JupiterRoundTripQuoteResult>(200);
}

function parsePositiveBigIntStr(raw: unknown): bigint | null {
  if (typeof raw !== "string" || !/^\d+$/.test(raw.trim())) {
    return null;
  }
  try {
    const val = BigInt(raw.trim());
    return val > BigInt(0) ? val : null;
  } catch {
    return null;
  }
}

function extractRouteLabels(raw: RawJupiterQuoteResponse): string[] {
  const labels: string[] = [];
  if (!Array.isArray(raw.routePlan)) return labels;
  for (const step of raw.routePlan) {
    const label =
      typeof step?.swapInfo?.label === "string"
        ? step.swapInfo.label.trim()
        : "";
    if (label && !labels.includes(label)) {
      labels.push(label);
      if (labels.length >= 4) break;
    }
  }
  return labels;
}

function parsePriceImpactPct(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  // Jupiter swap/v1 priceImpactPct is reported as fractional ratio ("0.0012" -> 0.12%)
  return Math.round(n * 100 * 10_000) / 10_000;
}

async function fetchSingleJupiterLeg(
  quoteBaseUrl: string,
  inputMint: string,
  outputMint: string,
  amountRaw: string,
  deadlineMs?: number
): Promise<RawJupiterQuoteResponse> {
  const remaining = deadlineMs !== undefined ? deadlineMs - Date.now() : 4_000;
  if (remaining < 400) {
    throw new Error("Jupiter quote latency budget exhausted.");
  }

  const url = `${quoteBaseUrl}?inputMint=${encodeURIComponent(inputMint)}&outputMint=${encodeURIComponent(outputMint)}&amount=${encodeURIComponent(amountRaw)}&slippageBps=50`;
  const res = await fetch(url, {
    method: "GET",
    redirect: "error",
    cache: "no-store",
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(Math.min(4_000, remaining)),
  });
  if (!res.ok) {
    throw new Error(`Jupiter quote HTTP ${res.status}`);
  }
  const json = (await res.json()) as RawJupiterQuoteResponse;
  if (!json || typeof json !== "object" || !json.outAmount) {
    throw new Error("No executable Jupiter route returned.");
  }
  return json;
}

/**
 * Fetches an executable two-way Buy (USDC -> mint) and Sell (mint -> USDC) round-trip quote
 * from Jupiter Swap v1 without signing or executing any transaction.
 */
export async function fetchJupiterRoundTripQuote(params: {
  mint: string;
  sizeUsd: number;
  tokenDecimals?: number | null;
  deadlineMs?: number;
}): Promise<JupiterRoundTripQuoteResult> {
  const mint = params.mint.trim();
  if (!isValidSolanaAddress(mint) || mint === USDC_MINT) {
    throw new Error("Invalid non-USDC target mint for Jupiter quote.");
  }
  if (!Number.isInteger(params.sizeUsd) || params.sizeUsd <= 0 || params.sizeUsd > 100_000) {
    throw new Error("Invalid quote size.");
  }

  const quoteBaseUrl = validateJupiterQuoteUrl(
    process.env.JUPITER_QUOTE_URL?.trim() || DEFAULT_JUPITER_QUOTE_URL
  );
  const cacheKey = `${mint}:${params.sizeUsd}:${params.tokenDecimals ?? "unk"}`;

  return quoteCache.getOrRun(cacheKey, async () => {
    const startedAt = Date.now();
    const usdcInBig = BigInt(params.sizeUsd) * BigInt(1_000_000);
    const usdcInRaw = usdcInBig.toString();

    const buyLeg = await fetchSingleJupiterLeg(
      quoteBaseUrl,
      USDC_MINT,
      mint,
      usdcInRaw,
      params.deadlineMs
    );
    const tokenOutBig = parsePositiveBigIntStr(buyLeg.outAmount);
    if (!tokenOutBig) {
      throw new Error("Invalid Jupiter buy output amount.");
    }
    const tokenOutRaw = tokenOutBig.toString();

    const sellLeg = await fetchSingleJupiterLeg(
      quoteBaseUrl,
      mint,
      USDC_MINT,
      tokenOutRaw,
      params.deadlineMs
    );
    const usdcBackBig = parsePositiveBigIntStr(sellLeg.outAmount);
    if (!usdcBackBig) {
      throw new Error("Invalid Jupiter sell output amount.");
    }
    const usdcBackRaw = usdcBackBig.toString();

    const roundTripReturnUsd = Number(usdcBackBig) / 1_000_000;
    const roundTripLossUsd =
      Math.round((params.sizeUsd - roundTripReturnUsd) * 100) / 100;
    const roundTripCostBps = Math.round(
      ((params.sizeUsd - roundTripReturnUsd) / params.sizeUsd) * 10_000
    );

    const decimals =
      typeof params.tokenDecimals === "number" &&
      Number.isInteger(params.tokenDecimals) &&
      params.tokenDecimals >= 0 &&
      params.tokenDecimals <= 18
        ? params.tokenDecimals
        : null;

    let effectiveBuyPriceUsd: number | null = null;
    let effectiveSellPriceUsd: number | null = null;
    if (decimals !== null) {
      const tokenUi = Number(tokenOutBig) / 10 ** decimals;
      if (Number.isFinite(tokenUi) && tokenUi > 0) {
        effectiveBuyPriceUsd = params.sizeUsd / tokenUi;
        effectiveSellPriceUsd = roundTripReturnUsd / tokenUi;
      }
    }

    const buyContextSlot =
      typeof buyLeg.contextSlot === "number" ? buyLeg.contextSlot : null;
    const sellContextSlot =
      typeof sellLeg.contextSlot === "number" ? sellLeg.contextSlot : null;

    return {
      cacheable: true,
      ttlMs: 15_000,
      value: {
        mint,
        sizeUsd: params.sizeUsd,
        usdcInRaw,
        tokenOutRaw,
        usdcBackRaw,
        tokenDecimals: decimals,
        effectiveBuyPriceUsd,
        effectiveSellPriceUsd,
        roundTripReturnUsd: Math.round(roundTripReturnUsd * 100) / 100,
        roundTripLossUsd,
        roundTripCostBps,
        buyPriceImpactPct: parsePriceImpactPct(buyLeg.priceImpactPct),
        sellPriceImpactPct: parsePriceImpactPct(sellLeg.priceImpactPct),
        buyRouteLabels: extractRouteLabels(buyLeg),
        sellRouteLabels: extractRouteLabels(sellLeg),
        buyContextSlot,
        sellContextSlot,
        contextSlot: sellContextSlot ?? buyContextSlot,
        fetchedAt: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      },
    };
  });
}
