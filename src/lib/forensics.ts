import type {
  MegafilterPoolItem,
  OhlcvCandleTuple,
  TokenInfoResponse,
  TokenOverviewResponse,
  TopHoldersResponse,
  TopTraderRow,
  TopTradersResponse,
  WalletBalancesResponse,
  WalletPnlResponse,
  WalletTradesResponse,
  WalletTransfersResponse,
} from "./coingecko-types";

export type TraderCategory =
  | "ZERO_BUY_DUMPER"
  | "PRICE_ANOMALY_ROUTER"
  | "HFT_BOT"
  | "UNBOUGHT_INVENTORY"
  | "HIGH_FREQ_TRADER"
  | "NO_TRADES"
  | "HUMAN_COPYABLE";

export type TraderSeverity = "green" | "amber" | "red" | "danger";

export interface ClassifiedTrader {
  rank: number;
  address: string;
  explorerUrl: string;
  category: TraderCategory;
  label: string;
  severity: TraderSeverity;
  copyable: boolean;
  reasons: string[];
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  tokenBalance: number;
  avgBuyPriceUsd: number;
  avgSellPriceUsd: number;
  buyCount: number;
  sellCount: number;
  totalTrades: number;
  boughtTokens: number;
  soldTokens: number;
  soldToBoughtRatio: number | null;
  totalBuyUsd: number;
  totalSellUsd: number;
  realizedMultiple: number | null;
}

export interface TokenSafetySummary {
  gtScore: number | null;
  gtVerified: boolean;
  mintAuthority: string;
  freezeAuthority: string;
  isHoneypot: string;
  holderCount: number | null;
  devHoldingPct: number | null;
  nonLpTop10Pct: number | null;
  poolReserveUsd: number;
  poolAddress: string | null;
  poolName: string | null;
  dexId: string | null;
}

export interface TokenAuditResult {
  tokenAddress: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  priceUsd: number;
  marketCapUsd: number;
  fdvUsd: number;
  volume24hUsd: number;
  safety: TokenSafetySummary;
  headlinePnlUsd: number;
  humanCopyablePnlUsd: number;
  uncopyablePnlUsd: number;
  uncopyablePct: number;
  humanCount: number;
  botRouterCount: number;
  dumperUnboughtCount: number;
  totalTradersAnalyzed: number;
  topTradersUnavailableReason: string | null;
  traders: ClassifiedTrader[];
}

export type LatencyPresetSeconds = 10 | 30 | 60 | 180;

export interface LatencyPresetSummary {
  delaySec: LatencyPresetSeconds;
  label: string;
  avgDragBps: number | null;
  dragPct: number | null;
  estimatedCostPer1000Usd: number | null;
  ohlcvMatchedCount: number;
  modeledCount: number;
}

export interface TradeLatencyReplay {
  id: string;
  txHash: string;
  timestamp: string;
  kind: "buy" | "sell" | string;
  tokenAddress: string;
  tokenSymbol: string;
  poolAddress: string;
  poolDex: string;
  volumeUsd: number;
  walletPriceUsd: number | null;
  matchMode: "ohlcv_1m" | "modeled" | "unpriced";
  delayedPriceBySec: Record<LatencyPresetSeconds, number | null>;
  dragBpsBySec: Record<LatencyPresetSeconds, number | null>;
}

export interface OhlcvPoolData {
  candles: OhlcvCandleTuple[];
  baseAddress?: string;
  baseSymbol?: string;
  quoteAddress?: string;
  quoteSymbol?: string;
}

export interface ScoreBreakdownItem {
  label: string;
  delta: number;
}

export interface WalletAuditResult {
  walletAddress: string;
  copyabilityScore: number;
  verdictLabel: string;
  verdictTone: "green" | "amber" | "red";
  flags: string[];
  scoreBreakdown: ScoreBreakdownItem[];
  lifetime: {
    realizedPnlUsd: number;
    unrealizedPnlUsd: number;
    totalTokens: number;
    winRatePct: number | null;
    closedTokenCount: number;
    topWinners: Array<{ symbol: string; address: string; realizedPnlUsd: number }>;
    topLosers: Array<{ symbol: string; address: string; realizedPnlUsd: number }>;
  };
  portfolio: {
    totalValueUsd: number;
    totalHoldings: number;
    unpricedLookalikeCount: number;
    thinLiquidityCount: number;
    topHoldings: Array<{
      symbol: string;
      name: string;
      address: string;
      valueUsd: number;
      priceUsd: number;
      h24ChangePct: number | null;
      reserveUsd: number | null;
    }>;
  };
  transfers: {
    recentInboundCount: number;
    recentOutboundCount: number;
    inboundFundedSymbols: string[];
  };
  latencyPresets: LatencyPresetSummary[];
  recentTradesCount: number;
  ohlcvMatchedTrades: number;
  modeledTrades: number;
  replays: TradeLatencyReplay[];
}

export const BENCHMARK_MINTS = new Set([
  "So11111111111111111111111111111111111111112", // Wrapped SOL
  "11111111111111111111111111111111", // Native SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

const LATENCY_PRESETS: Array<{ delaySec: LatencyPresetSeconds; label: string }> = [
  { delaySec: 10, label: "+10s" },
  { delaySec: 30, label: "+30s" },
  { delaySec: 60, label: "+60s" },
  { delaySec: 180, label: "+3m" },
];
const BASE_EXECUTION_FEE_BPS = 35;

export function parseNum(value: string | number | null | undefined): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value !== "string") {
    return 0;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function sanitizeHttpsUrl(
  rawUrl: string | null | undefined,
  fallback: string | null = null
): string | null {
  if (!rawUrl || typeof rawUrl !== "string") {
    return fallback;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "https:" ? parsed.toString() : fallback;
  } catch {
    return fallback;
  }
}

export function formatCompactUsd(amount: number, signed = false): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : signed && amount > 0 ? "+" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  }
  return `${sign}$${abs.toFixed(2)}`;
}

export function formatTokenPriceUsd(price: number | null): string {
  if (price === null || !Number.isFinite(price) || price <= 0) {
    return "N/A";
  }
  if (price >= 100) {
    return `$${price.toFixed(2)}`;
  }
  if (price >= 1) {
    return `$${price.toFixed(3)}`;
  }
  if (price >= 0.01) {
    return `$${price.toFixed(4)}`;
  }
  if (price >= 0.0001) {
    return `$${price.toFixed(5)}`;
  }
  return `$${price.toExponential(2)}`;
}

export function classifyTopTrader(
  row: TopTraderRow,
  currentTokenPriceUsd: number,
  rank = 1
): ClassifiedTrader {
  const realizedPnlUsd = parseNum(row.realized_pnl_usd);
  const unrealizedPnlUsd = parseNum(row.unrealized_pnl_usd);
  const tokenBalance = parseNum(row.token_balance);
  const avgBuyPriceUsd = parseNum(row.average_buy_price_usd);
  const avgSellPriceUsd = parseNum(row.average_sell_price_usd);
  const buyCount = Math.max(0, Math.round(row.total_buy_count || 0));
  const sellCount = Math.max(0, Math.round(row.total_sell_count || 0));
  const totalTrades = buyCount + sellCount;
  const boughtTokens = parseNum(row.total_buy_token_amount);
  const soldTokens = parseNum(row.total_sell_token_amount);
  const totalBuyUsd = parseNum(row.total_buy_usd);
  const totalSellUsd = parseNum(row.total_sell_usd);

  const soldToBoughtRatio: number | null =
    boughtTokens > 0 ? soldTokens / boughtTokens : soldTokens > 0 ? null : 0;

  const soldBelowAvgBuy =
    avgBuyPriceUsd > 0 && avgSellPriceUsd > 0 && avgSellPriceUsd < avgBuyPriceUsd;
  const realizedMultiple =
    avgBuyPriceUsd > 0 && avgSellPriceUsd > 0
      ? avgSellPriceUsd / avgBuyPriceUsd
      : null;

  const explorerUrl =
    sanitizeHttpsUrl(
      row.explorer_url,
      `https://solscan.io/account/${row.address}`
    ) ?? `https://solscan.io/account/${row.address}`;

  const base = {
    rank,
    address: row.address,
    explorerUrl,
    realizedPnlUsd,
    unrealizedPnlUsd,
    tokenBalance,
    avgBuyPriceUsd,
    avgSellPriceUsd,
    buyCount,
    sellCount,
    totalTrades,
    boughtTokens,
    soldTokens,
    soldToBoughtRatio,
    totalBuyUsd,
    totalSellUsd,
    realizedMultiple,
  };

  if (buyCount === 0 && sellCount === 0) {
    return {
      ...base,
      category: "NO_TRADES",
      label: "No Verified Swaps",
      severity: "amber",
      copyable: false,
      reasons: ["No DEX swaps recorded for this wallet on this token"],
    };
  }

  if (buyCount === 0 && sellCount > 0) {
    return {
      ...base,
      category: "ZERO_BUY_DUMPER",
      label: "Zero-Buy Transfer Dumper",
      severity: "danger",
      copyable: false,
      reasons: [
        "0 DEX buys recorded while selling tokens directly into liquidity",
        "Typically seeded by inbound wallet transfers or insider allocation",
      ],
    };
  }

  const hasTightWashSpread =
    avgBuyPriceUsd > 0 &&
    Math.abs(avgSellPriceUsd - avgBuyPriceUsd) / avgBuyPriceUsd < 0.03;

  const hasPriceScaleAnomaly =
    currentTokenPriceUsd > 0 &&
    avgBuyPriceUsd > currentTokenPriceUsd * 50 &&
    avgSellPriceUsd > currentTokenPriceUsd * 50 &&
    hasTightWashSpread;

  const hasWashArbVolume =
    totalBuyUsd > 25_000_000 &&
    avgBuyPriceUsd > 0 &&
    Math.abs(avgSellPriceUsd - avgBuyPriceUsd) / avgBuyPriceUsd < 0.015;

  if (hasPriceScaleAnomaly || hasWashArbVolume) {
    return {
      ...base,
      category: "PRICE_ANOMALY_ROUTER",
      label: "Router / Arb Anomaly",
      severity: "amber",
      copyable: false,
      reasons: [
        hasPriceScaleAnomaly
          ? "Both avg buy and avg sell prices diverge >50x from spot with <3% spread (router artifact)"
          : "Ultra-high wash/arb volume with <1.5% spread between avg buy and sell",
      ],
    };
  }

  const hasUnboughtSupply =
    soldToBoughtRatio === null || soldToBoughtRatio > 1.15;

  if (totalTrades >= 1_500) {
    let suffix = `${Math.round(totalTrades / 1_000)}K Trades`;
    const reasons = [
      `Executed ${totalTrades.toLocaleString("en-US")} swaps (automated bot cadence)`,
    ];
    if (soldBelowAvgBuy && realizedPnlUsd > 0) {
      suffix = "Sold Lower";
      reasons.push(
        "Average sell price is lower than average buy price while showing profit"
      );
    } else if (hasUnboughtSupply) {
      suffix = "Unbought Supply";
      reasons.push(
        soldToBoughtRatio === null
          ? "Sold tokens on DEX with 0 token quantity bought on DEX"
          : `Sold ${soldToBoughtRatio.toFixed(2)}x more tokens than bought on DEX`
      );
    }
    return {
      ...base,
      category: "HFT_BOT",
      label: `HFT Bot · ${suffix}`,
      severity: "red",
      copyable: false,
      reasons,
    };
  }

  if (hasUnboughtSupply || (soldBelowAvgBuy && realizedPnlUsd > 0)) {
    const reasons: string[] = [];
    let label = "Bot · Unbought Supply";
    if (soldBelowAvgBuy && realizedPnlUsd > 0) {
      const pctLower = ((avgBuyPriceUsd - avgSellPriceUsd) / avgBuyPriceUsd) * 100;
      label =
        pctLower >= 5
          ? `Sold ${pctLower.toFixed(1)}% Below Buy`
          : "Unbought Supply · Sold Lower";
      reasons.push(
        `Average sell (${formatTokenPriceUsd(avgSellPriceUsd)}) is below average buy (${formatTokenPriceUsd(avgBuyPriceUsd)})`
      );
    }
    if (hasUnboughtSupply) {
      reasons.push(
        soldToBoughtRatio === null
          ? "Sold tokens on DEX with 0 token quantity bought on DEX"
          : `Sold ${soldToBoughtRatio.toFixed(2)}x more tokens than bought on DEX`
      );
    }
    return {
      ...base,
      category: "UNBOUGHT_INVENTORY",
      label,
      severity: "red",
      copyable: false,
      reasons,
    };
  }

  if (totalTrades >= 1_000 || buyCount >= 350) {
    return {
      ...base,
      category: "HIGH_FREQ_TRADER",
      label: "High-Freq Bot",
      severity: "amber",
      copyable: false,
      reasons: [
        `${totalTrades.toLocaleString("en-US")} swaps (${buyCount} buys) on one token exceeds copyable human cadence`,
      ],
    };
  }

  const multipleTag =
    realizedMultiple && realizedMultiple >= 1.5
      ? ` · ${realizedMultiple.toFixed(1)}×`
      : "";
  const earlyTag =
    buyCount <= 150 && realizedMultiple && realizedMultiple >= 5
      ? "Human Early Whale"
      : "Human Trader";

  return {
    ...base,
    category: "HUMAN_COPYABLE",
    label: `${earlyTag}${multipleTag}`,
    severity: "green",
    copyable: true,
    reasons: [
      `Human swap count (${buyCount} buys / ${sellCount} sells)`,
      "DEX buys account for sold inventory without router distortion",
    ],
  };
}

export function computeNonLpTop10Pct(
  topHolders: TopHoldersResponse | null
): number | null {
  const holders = topHolders?.data?.attributes?.holders;
  if (!Array.isArray(holders) || holders.length === 0) {
    return null;
  }
  const nonLp = holders
    .filter((h) => (h.label ?? "").trim().toUpperCase() !== "LP")
    .slice(0, 10);
  const sum = nonLp.reduce((acc, h) => acc + parseNum(h.percentage), 0);
  return Math.round(sum * 100) / 100;
}

export function summarizeTokenAudit(params: {
  tokenAddress: string;
  tokenOverview: TokenOverviewResponse | null;
  tokenInfo: TokenInfoResponse | null;
  topHolders: TopHoldersResponse | null;
  topTraders: TopTradersResponse | null;
  topTradersUnavailableReason?: string | null;
  rpcMintCheck?: {
    mintAuthorityPresent?: boolean;
    freezeAuthorityPresent?: boolean;
  };
}): TokenAuditResult {
  const overviewAttrs = params.tokenOverview?.data?.attributes;
  const infoAttrs = params.tokenInfo?.data?.attributes;
  const primaryPool: MegafilterPoolItem | null =
    params.tokenOverview?.included?.[0] ?? null;

  const symbol = overviewAttrs?.symbol || infoAttrs?.symbol || "UNKNOWN";
  const name = overviewAttrs?.name || infoAttrs?.name || symbol;
  const imageUrl = sanitizeHttpsUrl(
    overviewAttrs?.image_url ?? infoAttrs?.image_url,
    null
  );
  const priceUsd = parseNum(
    overviewAttrs?.price_usd ?? primaryPool?.attributes?.base_token_price_usd
  );
  const marketCapUsd = parseNum(
    overviewAttrs?.market_cap_usd ?? primaryPool?.attributes?.market_cap_usd
  );
  const fdvUsd = parseNum(
    overviewAttrs?.fdv_usd ?? primaryPool?.attributes?.fdv_usd
  );
  const volume24hUsd = parseNum(
    overviewAttrs?.volume_usd?.h24 ?? primaryPool?.attributes?.volume_usd?.h24
  );

  const rawTraders = params.topTraders?.data?.attributes?.traders ?? [];
  const traders = rawTraders.map((row, idx) =>
    classifyTopTrader(row, priceUsd, idx + 1)
  );

  const headlinePnlUsd = traders.reduce((acc, t) => acc + t.realizedPnlUsd, 0);
  const humanCopyablePnlUsd = traders
    .filter((t) => t.copyable)
    .reduce((acc, t) => acc + t.realizedPnlUsd, 0);
  const uncopyablePnlUsd = headlinePnlUsd - humanCopyablePnlUsd;

  const humanCount = traders.filter((t) => t.copyable).length;
  const dumperUnboughtCount = traders.filter(
    (t) =>
      t.category === "ZERO_BUY_DUMPER" || t.category === "UNBOUGHT_INVENTORY"
  ).length;
  const botRouterCount = traders.length - humanCount - dumperUnboughtCount;
  const uncopyablePct =
    traders.length > 0
      ? Math.round(((traders.length - humanCount) / traders.length) * 100)
      : 0;

  let mintAuthority = infoAttrs?.mint_authority ?? "unknown";
  if (
    mintAuthority === "unknown" &&
    typeof params.rpcMintCheck?.mintAuthorityPresent === "boolean"
  ) {
    mintAuthority = params.rpcMintCheck.mintAuthorityPresent ? "yes" : "no";
  }

  let freezeAuthority = infoAttrs?.freeze_authority ?? "unknown";
  if (
    freezeAuthority === "unknown" &&
    typeof params.rpcMintCheck?.freezeAuthorityPresent === "boolean"
  ) {
    freezeAuthority = params.rpcMintCheck.freezeAuthorityPresent ? "yes" : "no";
  }

  return {
    tokenAddress: params.tokenAddress,
    symbol,
    name,
    imageUrl,
    priceUsd,
    marketCapUsd,
    fdvUsd,
    volume24hUsd,
    safety: {
      gtScore:
        typeof infoAttrs?.gt_score === "number"
          ? Math.round(infoAttrs.gt_score * 10) / 10
          : null,
      gtVerified: Boolean(infoAttrs?.gt_verified),
      mintAuthority,
      freezeAuthority,
      isHoneypot: infoAttrs?.is_honeypot ?? "unknown",
      holderCount: infoAttrs?.holders?.count ?? null,
      devHoldingPct:
        infoAttrs?.developer_holding_percentage !== null &&
        infoAttrs?.developer_holding_percentage !== undefined
          ? parseNum(infoAttrs.developer_holding_percentage)
          : null,
      nonLpTop10Pct: computeNonLpTop10Pct(params.topHolders),
      poolReserveUsd: parseNum(
        primaryPool?.attributes?.reserve_in_usd ??
          overviewAttrs?.total_reserve_in_usd
      ),
      poolAddress: primaryPool?.attributes?.address ?? null,
      poolName: primaryPool?.attributes?.name ?? null,
      dexId: primaryPool?.relationships?.dex?.data?.id ?? null,
    },
    headlinePnlUsd,
    humanCopyablePnlUsd,
    uncopyablePnlUsd,
    uncopyablePct,
    humanCount,
    botRouterCount,
    dumperUnboughtCount,
    totalTradersAnalyzed: traders.length,
    topTradersUnavailableReason: params.topTradersUnavailableReason ?? null,
    traders,
  };
}

function getTradeTargetLeg(
  trade: WalletTradesResponse["data"][number]["attributes"]
): { tokenAddress: string; priceUsd: number | null; tokenAmount: number } {
  if (trade.kind === "buy") {
    const p = parseNum(trade.price_to_in_usd);
    return {
      tokenAddress: trade.to_token_address,
      priceUsd: p > 0 ? p : null,
      tokenAmount: parseNum(trade.to_token_amount),
    };
  }
  const p = parseNum(trade.price_from_in_usd);
  return {
    tokenAddress: trade.from_token_address,
    priceUsd: p > 0 ? p : null,
    tokenAmount: parseNum(trade.from_token_amount),
  };
}

function buildCandleMap(
  candles: OhlcvCandleTuple[]
): Map<number, OhlcvCandleTuple> {
  const map = new Map<number, OhlcvCandleTuple>();
  for (const c of candles) {
    if (Array.isArray(c) && typeof c[0] === "number") {
      map.set(c[0], c);
    }
  }
  return map;
}

function findOhlcvWindow(
  candleMap: Map<number, OhlcvCandleTuple>,
  tradeEpochSec: number
): {
  c0: OhlcvCandleTuple;
  c1: OhlcvCandleTuple;
  c3: OhlcvCandleTuple;
} | null {
  if (candleMap.size === 0 || !Number.isFinite(tradeEpochSec)) {
    return null;
  }
  const bucketSec = Math.floor(tradeEpochSec / 60) * 60;
  const c0 = candleMap.get(bucketSec);
  if (!c0) {
    return null;
  }
  const c1 = candleMap.get(bucketSec + 60) ?? c0;
  const c3 =
    candleMap.get(bucketSec + 180) ?? candleMap.get(bucketSec + 120) ?? c1;
  return { c0, c1, c3 };
}

function computeDelayedTradeOutcome(
  kind: string,
  basePrice: number | null,
  volumeUsd: number,
  tradeSecIntoMinute: number,
  ohlcvWindow: {
    c0: OhlcvCandleTuple;
    c1: OhlcvCandleTuple;
    c3: OhlcvCandleTuple;
  } | null
): {
  matchMode: "ohlcv_1m" | "modeled" | "unpriced";
  delayedPriceBySec: Record<LatencyPresetSeconds, number | null>;
  dragBpsBySec: Record<LatencyPresetSeconds, number | null>;
} {
  if (basePrice === null || !Number.isFinite(basePrice) || basePrice <= 0) {
    return {
      matchMode: "unpriced",
      delayedPriceBySec: { 10: null, 30: null, 60: null, 180: null },
      dragBpsBySec: { 10: null, 30: null, 60: null, 180: null },
    };
  }

  const isBuy = kind === "buy";

  if (ohlcvWindow) {
    const [, , high0, low0, close0] = ohlcvWindow.c0;
    const close1 = ohlcvWindow.c1[4] ?? close0;
    const close3 = ohlcvWindow.c3[4] ?? close1;

    // Require close0 within 5x of trade fill price to guarantee same-token alignment
    const scaleAligned =
      close0 > 0 && Math.abs(Math.log10(close0 / basePrice)) <= Math.log10(5);

    if (scaleAligned) {
      const lateInMinute = tradeSecIntoMinute >= 45;
      const effHigh0 = lateInMinute ? Math.max(basePrice, close0) : high0;
      const effLow0 = lateInMinute ? Math.min(basePrice, close0) : low0;

      const rawBps = (delaySec: LatencyPresetSeconds): number => {
        let adversePrice: number;
        if (isBuy) {
          if (delaySec === 10) {
            adversePrice =
              basePrice +
              0.3 * Math.max(0, effHigh0 - basePrice) +
              0.15 * Math.max(0, close1 - basePrice);
          } else if (delaySec === 30) {
            adversePrice =
              basePrice +
              0.65 * Math.max(0, effHigh0 - basePrice) +
              0.45 * Math.max(0, close1 - basePrice);
          } else if (delaySec === 60) {
            adversePrice = Math.max(
              basePrice,
              close1,
              basePrice + 0.75 * Math.max(0, effHigh0 - basePrice)
            );
          } else {
            adversePrice = Math.max(basePrice, close3, close1);
          }
          const moveBps = ((adversePrice - basePrice) / basePrice) * 10_000;
          return Math.min(
            2_500,
            Math.max(BASE_EXECUTION_FEE_BPS, Math.round(moveBps + BASE_EXECUTION_FEE_BPS))
          );
        } else {
          if (delaySec === 10) {
            adversePrice =
              basePrice -
              0.3 * Math.max(0, basePrice - effLow0) -
              0.15 * Math.max(0, basePrice - close1);
          } else if (delaySec === 30) {
            adversePrice =
              basePrice -
              0.65 * Math.max(0, basePrice - effLow0) -
              0.45 * Math.max(0, basePrice - close1);
          } else if (delaySec === 60) {
            adversePrice = Math.min(
              basePrice,
              close1,
              basePrice - 0.75 * Math.max(0, basePrice - effLow0)
            );
          } else {
            adversePrice = Math.min(basePrice, close3, close1);
          }
          const moveBps =
            ((basePrice - Math.max(adversePrice, 0)) / basePrice) * 10_000;
          return Math.min(
            2_500,
            Math.max(BASE_EXECUTION_FEE_BPS, Math.round(moveBps + BASE_EXECUTION_FEE_BPS))
          );
        }
      };

      const b10 = rawBps(10);
      const b30 = Math.max(b10, rawBps(30));
      const b60 = Math.max(b30, rawBps(60));
      const b180 = Math.max(b60, rawBps(180));

      const applyBps = (bps: number) =>
        isBuy
          ? basePrice * (1 + bps / 10_000)
          : basePrice * Math.max(0.05, 1 - bps / 10_000);

      return {
        matchMode: "ohlcv_1m",
        dragBpsBySec: { 10: b10, 30: b30, 60: b60, 180: b180 },
        delayedPriceBySec: {
          10: applyBps(b10),
          30: applyBps(b30),
          60: applyBps(b60),
          180: applyBps(b180),
        },
      };
    }
  }

  // Fallback Solana execution latency model when 1m candle history is unavailable
  const sizeFactor = volumeUsd >= 10_000 ? 1.15 : volumeUsd <= 250 ? 0.9 : 1.0;
  const b10 = Math.round(100 * sizeFactor);
  const b30 = Math.round(215 * sizeFactor);
  const b60 = Math.round(360 * sizeFactor);
  const b180 = Math.round(610 * sizeFactor);

  const applyBps = (bps: number) =>
    isBuy
      ? basePrice * (1 + bps / 10_000)
      : basePrice * Math.max(0.05, 1 - bps / 10_000);

  return {
    matchMode: "modeled",
    dragBpsBySec: { 10: b10, 30: b30, 60: b60, 180: b180 },
    delayedPriceBySec: {
      10: applyBps(b10),
      30: applyBps(b30),
      60: applyBps(b60),
      180: applyBps(b180),
    },
  };
}

export function simulateWalletCopyLatency(params: {
  walletAddress: string;
  walletPnl: WalletPnlResponse | null;
  walletTrades: WalletTradesResponse | null;
  walletTransfers: WalletTransfersResponse | null;
  walletBalances: WalletBalancesResponse | null;
  ohlcvByPool: Record<string, OhlcvPoolData>;
}): WalletAuditResult {
  const symbolByMint = new Map<string, string>([
    ["So11111111111111111111111111111111111111112", "SOL"],
    ["11111111111111111111111111111111", "SOL"],
    ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "USDC"],
    ["Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", "USDT"],
  ]);

  const pnlAttrs = params.walletPnl?.data?.attributes;
  const realizedPnlUsd = parseNum(pnlAttrs?.total_realized_pnl_usd);
  const unrealizedPnlUsd = parseNum(pnlAttrs?.total_unrealized_pnl_usd);
  const totalTokens = pnlAttrs?.total_tokens ?? 0;

  for (const s of pnlAttrs?.token_stats ?? []) {
    if (s.address && s.symbol) {
      symbolByMint.set(s.address, s.symbol);
    }
  }

  const balAttrs = params.walletBalances?.data?.attributes;
  const rawBalances = balAttrs?.balances ?? [];
  for (const b of rawBalances) {
    if (b.address && b.symbol) {
      symbolByMint.set(b.address, b.symbol);
    }
  }

  const candleMapsByPool = new Map<string, Map<number, OhlcvCandleTuple>>();
  for (const [poolAddr, poolData] of Object.entries(params.ohlcvByPool)) {
    if (poolData.baseAddress && poolData.baseSymbol) {
      symbolByMint.set(poolData.baseAddress, poolData.baseSymbol);
    }
    if (poolData.quoteAddress && poolData.quoteSymbol) {
      symbolByMint.set(poolData.quoteAddress, poolData.quoteSymbol);
    }
    candleMapsByPool.set(poolAddr, buildCandleMap(poolData.candles));
  }

  for (const t of params.walletTransfers?.data ?? []) {
    if (t.attributes.token_address && t.attributes.symbol) {
      symbolByMint.set(t.attributes.token_address, t.attributes.symbol);
    }
  }

  const tokenStats = (pnlAttrs?.token_stats ?? []).filter(
    (s) => !BENCHMARK_MINTS.has(s.address)
  );
  const closedStats = tokenStats.filter(
    (s) => Math.abs(parseNum(s.realized_pnl_usd)) >= 1
  );
  const wins = closedStats.filter((s) => parseNum(s.realized_pnl_usd) > 0);
  const winRatePct =
    closedStats.length > 0
      ? Math.round((wins.length / closedStats.length) * 1000) / 10
      : null;

  const sortedByPnl = [...tokenStats].sort(
    (a, b) => parseNum(b.realized_pnl_usd) - parseNum(a.realized_pnl_usd)
  );
  const topWinners = sortedByPnl
    .filter((t) => parseNum(t.realized_pnl_usd) > 0)
    .slice(0, 3)
    .map((t) => ({
      symbol: t.symbol || "TOKEN",
      address: t.address,
      realizedPnlUsd: parseNum(t.realized_pnl_usd),
    }));
  const topLosers = [...sortedByPnl]
    .reverse()
    .filter((t) => parseNum(t.realized_pnl_usd) < 0)
    .slice(0, 3)
    .map((t) => ({
      symbol: t.symbol || "TOKEN",
      address: t.address,
      realizedPnlUsd: parseNum(t.realized_pnl_usd),
    }));

  const totalPortfolioUsd = parseNum(balAttrs?.total_value_usd);
  const unpricedLookalikeCount = rawBalances.filter(
    (b) => b.value_usd === null
  ).length;
  const thinLiquidityHoldings = rawBalances.filter((b) => {
    const val = parseNum(b.value_usd);
    const res = parseNum(b.total_reserve_in_usd);
    return val > 10 && res > 0 && res < 10_000;
  });
  const thinLiquidityCount = thinLiquidityHoldings.length;
  const thinLiquidityValueUsd = thinLiquidityHoldings.reduce(
    (acc, b) => acc + parseNum(b.value_usd),
    0
  );

  const topHoldings = rawBalances
    .filter((b) => parseNum(b.value_usd) > 0)
    .slice(0, 6)
    .map((b) => ({
      symbol: b.symbol || "SPL",
      name: b.name || b.symbol || "Token",
      address: b.address,
      valueUsd: parseNum(b.value_usd),
      priceUsd: parseNum(b.price_usd),
      h24ChangePct:
        b.h24_price_change_percentage !== null &&
        b.h24_price_change_percentage !== undefined
          ? parseNum(b.h24_price_change_percentage)
          : null,
      reserveUsd:
        b.total_reserve_in_usd !== null &&
        b.total_reserve_in_usd !== undefined
          ? parseNum(b.total_reserve_in_usd)
          : null,
    }));

  const rawTrades = (params.walletTrades?.data ?? []).filter(
    (t) => !t.attributes.is_anomalous
  );
  const recentTrades = rawTrades.slice(0, 20);

  // Track sold non-benchmark tokens (latest sell timestamp + sold amount) for transfer matching
  const soldStatsByToken = new Map<
    string,
    { latestSellMs: number; soldAmount: number }
  >();
  for (const item of recentTrades) {
    const a = item.attributes;
    if (a.kind !== "sell") continue;
    const addr = a.from_token_address;
    if (!addr || BENCHMARK_MINTS.has(addr)) continue;
    const ms = Date.parse(a.block_timestamp);
    const amt = parseNum(a.from_token_amount);
    const prev = soldStatsByToken.get(addr);
    soldStatsByToken.set(addr, {
      latestSellMs: Math.max(prev?.latestSellMs ?? 0, Number.isFinite(ms) ? ms : 0),
      soldAmount: (prev?.soldAmount ?? 0) + amt,
    });
  }

  const rawTransfers = params.walletTransfers?.data ?? [];
  const inbound = rawTransfers.filter((t) => t.attributes.direction === "in");
  const outbound = rawTransfers.filter((t) => t.attributes.direction === "out");

  const inboundAmountPriorByToken = new Map<string, number>();
  for (const t of inbound) {
    const addr = t.attributes.token_address;
    if (!addr || BENCHMARK_MINTS.has(addr)) continue;
    const soldInfo = soldStatsByToken.get(addr);
    if (!soldInfo) continue;
    const txMs = Date.parse(t.attributes.block_timestamp);
    if (Number.isFinite(txMs) && soldInfo.latestSellMs > 0 && txMs > soldInfo.latestSellMs) {
      continue;
    }
    inboundAmountPriorByToken.set(
      addr,
      (inboundAmountPriorByToken.get(addr) ?? 0) + parseNum(t.attributes.amount)
    );
  }

  const inboundFundedSymbols: string[] = [];
  for (const [addr, inAmt] of inboundAmountPriorByToken.entries()) {
    const soldInfo = soldStatsByToken.get(addr);
    if (!soldInfo) continue;
    // Ignore tiny spam/dust (<5% of sold quantity)
    if (soldInfo.soldAmount <= 0 || inAmt >= soldInfo.soldAmount * 0.05) {
      inboundFundedSymbols.push(symbolByMint.get(addr) || addr.slice(0, 6));
    }
  }

  const replays: TradeLatencyReplay[] = recentTrades.map((item, idx) => {
    const a = item.attributes;
    const epochSec = Math.floor(Date.parse(a.block_timestamp) / 1_000);
    const secIntoMin = Number.isFinite(epochSec) ? ((epochSec % 60) + 60) % 60 : 0;
    const leg = getTradeTargetLeg(a);
    const volumeUsd = parseNum(a.volume_in_usd);
    const poolData = params.ohlcvByPool[a.pool_address];
    const candleMap = candleMapsByPool.get(a.pool_address);

    const poolAligned =
      !poolData?.baseAddress || poolData.baseAddress === leg.tokenAddress;
    const window =
      poolAligned && candleMap && Number.isFinite(epochSec)
        ? findOhlcvWindow(candleMap, epochSec)
        : null;

    const outcome = computeDelayedTradeOutcome(
      a.kind,
      leg.priceUsd,
      volumeUsd,
      secIntoMin,
      window
    );

    const tokenSymbol =
      symbolByMint.get(leg.tokenAddress) || leg.tokenAddress.slice(0, 6);

    return {
      id: item.id || `${a.tx_hash}-${idx}`,
      txHash: a.tx_hash,
      timestamp: a.block_timestamp,
      kind: a.kind,
      tokenAddress: leg.tokenAddress,
      tokenSymbol,
      poolAddress: a.pool_address,
      poolDex: a.pool_dex,
      volumeUsd,
      walletPriceUsd: leg.priceUsd,
      matchMode: outcome.matchMode,
      delayedPriceBySec: outcome.delayedPriceBySec,
      dragBpsBySec: outcome.dragBpsBySec,
    };
  });

  const ohlcvMatchedTrades = replays.filter(
    (r) => r.matchMode === "ohlcv_1m"
  ).length;
  const modeledTrades = replays.filter(
    (r) => r.matchMode === "modeled"
  ).length;
  const pricedReplays = replays.filter(
    (r) => r.matchMode !== "unpriced" && r.dragBpsBySec[10] !== null
  );

  const latencyPresets: LatencyPresetSummary[] = LATENCY_PRESETS.map(
    ({ delaySec, label }) => {
      if (pricedReplays.length === 0) {
        return {
          delaySec,
          label,
          avgDragBps: null,
          dragPct: null,
          estimatedCostPer1000Usd: null,
          ohlcvMatchedCount: 0,
          modeledCount: 0,
        };
      }
      const avgDragBps = Math.round(
        pricedReplays.reduce(
          (acc, r) => acc + (r.dragBpsBySec[delaySec] ?? 0),
          0
        ) / pricedReplays.length
      );
      return {
        delaySec,
        label,
        avgDragBps,
        dragPct: Math.round((avgDragBps / 100) * 100) / 100,
        estimatedCostPer1000Usd: Math.round((1000 * avgDragBps) / 10_000),
        ohlcvMatchedCount: ohlcvMatchedTrades,
        modeledCount: modeledTrades,
      };
    }
  );

  // Transparent Copyability Score (0-100)
  let score = 82;
  const flags: string[] = [];
  const scoreBreakdown: ScoreBreakdownItem[] = [{ label: "Base Score", delta: 82 }];

  if (replays.length === 0) {
    score -= 20;
    scoreBreakdown.push({ label: "No recent DEX swaps", delta: -20 });
    flags.push("No recent DEX swaps available to verify live execution cadence");
  }

  if (inboundFundedSymbols.length > 0) {
    const penalty = Math.min(30, inboundFundedSymbols.length * 15);
    score -= penalty;
    scoreBreakdown.push({
      label: `Inbound transfers matched sold tokens (${inboundFundedSymbols.length})`,
      delta: -penalty,
    });
    flags.push(
      `Inbound token transfers matched sold tokens (${inboundFundedSymbols.slice(0, 3).join(", ")})`
    );
  }

  if (realizedPnlUsd < 0) {
    score -= 20;
    scoreBreakdown.push({ label: "Negative lifetime realized PnL", delta: -20 });
    flags.push("Negative lifetime realized PnL on Solana");
  }

  const drag30 = latencyPresets.find((p) => p.delaySec === 30)?.avgDragBps ?? null;
  if (drag30 !== null) {
    if (drag30 >= 400) {
      score -= 22;
      scoreBreakdown.push({ label: "Severe +30s OHLCV/modeled drag", delta: -22 });
      flags.push(
        `Severe +30s copy-trade slippage drag (${(drag30 / 100).toFixed(2)}%)`
      );
    } else if (drag30 >= 275) {
      score -= 10;
      scoreBreakdown.push({ label: "Elevated +30s latency drag", delta: -10 });
      flags.push(
        `Elevated +30s copy-trade drag (${(drag30 / 100).toFixed(2)}%)`
      );
    }
  }

  if (
    thinLiquidityCount >= 2 &&
    totalPortfolioUsd >= 100 &&
    thinLiquidityValueUsd >= totalPortfolioUsd * 0.25
  ) {
    score -= 10;
    scoreBreakdown.push({
      label: "Portfolio concentrated in thin pools (<$10K)",
      delta: -10,
    });
    flags.push(
      `${thinLiquidityCount} holdings (>=25% of portfolio) sit in thin pools (<$10K reserve)`
    );
  }

  if (winRatePct !== null && winRatePct >= 55 && realizedPnlUsd > 0) {
    score += 8;
    scoreBreakdown.push({ label: "Strong win rate & profitable lifetime", delta: 8 });
  }

  // Group multi-hop swap events by txHash before checking burst frequency
  const txTimestampsMs = Array.from(
    replays
      .reduce((map, r) => {
        const ms = Date.parse(r.timestamp);
        if (Number.isFinite(ms) && !map.has(r.txHash)) {
          map.set(r.txHash, ms);
        }
        return map;
      }, new Map<string, number>())
      .values()
  ).sort((a, b) => b - a);

  let hasBurst = false;
  for (let i = 0; i <= txTimestampsMs.length - 6; i += 1) {
    if (txTimestampsMs[i] - txTimestampsMs[i + 5] < 120_000) {
      hasBurst = true;
      break;
    }
  }
  if (hasBurst) {
    score -= 25;
    scoreBreakdown.push({
      label: "6+ distinct tx swaps inside 2 minutes",
      delta: -25,
    });
    flags.push("High-frequency burst detected (6+ distinct tx swaps under 2 minutes)");
  }

  const copyabilityScore = Math.max(5, Math.min(98, Math.round(score)));
  const verdictTone: "green" | "amber" | "red" =
    copyabilityScore >= 70 ? "green" : copyabilityScore >= 45 ? "amber" : "red";
  const verdictLabel =
    verdictTone === "green"
      ? "Copyable Cadence"
      : verdictTone === "amber"
        ? "High Latency Friction"
        : "Uncopyable / High Risk";

  if (flags.length === 0) {
    flags.push("Clean human swap spacing with manageable +30s execution drag");
  }

  return {
    walletAddress: params.walletAddress,
    copyabilityScore,
    verdictLabel,
    verdictTone,
    flags,
    scoreBreakdown,
    lifetime: {
      realizedPnlUsd,
      unrealizedPnlUsd,
      totalTokens,
      winRatePct,
      closedTokenCount: closedStats.length,
      topWinners,
      topLosers,
    },
    portfolio: {
      totalValueUsd: totalPortfolioUsd,
      totalHoldings: balAttrs?.total_holdings ?? rawBalances.length,
      unpricedLookalikeCount,
      thinLiquidityCount,
      topHoldings,
    },
    transfers: {
      recentInboundCount: inbound.length,
      recentOutboundCount: outbound.length,
      inboundFundedSymbols,
    },
    latencyPresets,
    recentTradesCount: replays.length,
    ohlcvMatchedTrades,
    modeledTrades,
    replays,
  };
}
