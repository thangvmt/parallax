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
  soldToBoughtRatio: number;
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
  botCount: number;
  dumperCount: number;
  anomalyCount: number;
  totalTradersAnalyzed: number;
  topTradersUnavailableReason: string | null;
  traders: ClassifiedTrader[];
}

export type LatencyPresetSeconds = 10 | 30 | 60 | 180;

export interface LatencyPresetSummary {
  delaySec: LatencyPresetSeconds;
  label: string;
  avgDragBps: number;
  dragPct: number;
  estimatedCostPer1000Usd: number;
  ohlcvMatchedCount: number;
  modeledCount: number;
}

export interface TradeLatencyReplay {
  txHash: string;
  timestamp: string;
  kind: "buy" | "sell" | string;
  poolAddress: string;
  poolDex: string;
  volumeUsd: number;
  walletPriceUsd: number;
  matchMode: "ohlcv_1m" | "modeled";
  delayedPriceBySec: Record<LatencyPresetSeconds, number>;
  dragBpsBySec: Record<LatencyPresetSeconds, number>;
}

export interface WalletAuditResult {
  walletAddress: string;
  copyabilityScore: number;
  verdictLabel: string;
  verdictTone: "green" | "amber" | "red";
  flags: string[];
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

const EXCLUDED_BENCHMARK_SYMBOLS = new Set(["SOL", "WSOL", "USDC", "USDT", "USD1"]);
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

export function formatTokenPriceUsd(price: number): string {
  if (!Number.isFinite(price) || price <= 0) {
    return "$0";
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

  const soldToBoughtRatio =
    boughtTokens > 0
      ? soldTokens / boughtTokens
      : soldTokens > 0
        ? Number.POSITIVE_INFINITY
        : 0;

  const soldBelowAvgBuy =
    avgBuyPriceUsd > 0 && avgSellPriceUsd > 0 && avgSellPriceUsd < avgBuyPriceUsd;
  const realizedMultiple =
    avgBuyPriceUsd > 0 && avgSellPriceUsd > 0
      ? avgSellPriceUsd / avgBuyPriceUsd
      : null;

  const explorerUrl =
    row.explorer_url || `https://solscan.io/account/${row.address}`;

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

  const hasPriceScaleAnomaly =
    currentTokenPriceUsd > 0 && avgBuyPriceUsd > currentTokenPriceUsd * 20;
  const hasWashArbSpread =
    totalBuyUsd > 25_000_000 &&
    avgBuyPriceUsd > 0 &&
    Math.abs(avgSellPriceUsd - avgBuyPriceUsd) / avgBuyPriceUsd < 0.015;

  if (hasPriceScaleAnomaly || hasWashArbSpread) {
    return {
      ...base,
      category: "PRICE_ANOMALY_ROUTER",
      label: "Router / Arb Anomaly",
      severity: "amber",
      copyable: false,
      reasons: [
        hasPriceScaleAnomaly
          ? "Average buy price diverges >20x from spot token price (router/pair artifact)"
          : "Ultra-high wash/arb volume with <1.5% spread between avg buy and sell",
      ],
    };
  }

  if (totalTrades >= 1_500) {
    let suffix = `${Math.round(totalTrades / 1_000)}K Trades`;
    const reasons = [`Executed ${totalTrades.toLocaleString("en-US")} swaps (automated bot cadence)`];
    if (soldBelowAvgBuy && realizedPnlUsd > 0) {
      suffix = "Sold Lower";
      reasons.push("Average sell price is lower than average buy price while showing profit");
    } else if (soldToBoughtRatio > 1.15) {
      suffix = "Unbought Supply";
      reasons.push(
        `Sold ${soldToBoughtRatio.toFixed(2)}x more tokens than bought on DEX`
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

  if (soldToBoughtRatio > 1.15 || (soldBelowAvgBuy && realizedPnlUsd > 0)) {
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
    if (soldToBoughtRatio > 1.15) {
      reasons.push(
        `Sold ${soldToBoughtRatio.toFixed(2)}x more tokens than bought on DEX`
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
}): TokenAuditResult {
  const overviewAttrs = params.tokenOverview?.data?.attributes;
  const infoAttrs = params.tokenInfo?.data?.attributes;
  const primaryPool: MegafilterPoolItem | null =
    params.tokenOverview?.included?.[0] ?? null;

  const symbol = overviewAttrs?.symbol || infoAttrs?.symbol || "UNKNOWN";
  const name = overviewAttrs?.name || infoAttrs?.name || symbol;
  const imageUrl = overviewAttrs?.image_url || infoAttrs?.image_url || null;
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
  const dumperCount = traders.filter(
    (t) => t.category === "ZERO_BUY_DUMPER"
  ).length;
  const anomalyCount = traders.filter(
    (t) => t.category === "PRICE_ANOMALY_ROUTER"
  ).length;
  const botCount = traders.length - humanCount - dumperCount - anomalyCount;
  const uncopyablePct =
    traders.length > 0
      ? Math.round(((traders.length - humanCount) / traders.length) * 100)
      : 0;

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
      mintAuthority: infoAttrs?.mint_authority ?? "unknown",
      freezeAuthority: infoAttrs?.freeze_authority ?? "unknown",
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
    botCount,
    dumperCount,
    anomalyCount,
    totalTradersAnalyzed: traders.length,
    topTradersUnavailableReason: params.topTradersUnavailableReason ?? null,
    traders,
  };
}

function getTradeUsdPrice(
  trade: WalletTradesResponse["data"][number]["attributes"]
): number {
  const pFrom = parseNum(trade.price_from_in_usd);
  const pTo = parseNum(trade.price_to_in_usd);
  if (trade.kind === "buy") {
    return pTo > 0 ? pTo : pFrom;
  }
  return pFrom > 0 ? pFrom : pTo;
}

function findOhlcvWindow(
  candles: OhlcvCandleTuple[],
  tradeEpochSec: number
): {
  c0: OhlcvCandleTuple;
  c1: OhlcvCandleTuple | null;
  c3: OhlcvCandleTuple | null;
} | null {
  if (!candles.length) {
    return null;
  }
  const bucketSec = Math.floor(tradeEpochSec / 60) * 60;
  let idx = candles.findIndex((c) => c[0] === bucketSec);
  if (idx === -1) {
    idx = candles.findIndex((c) => Math.abs(c[0] - bucketSec) <= 60);
  }
  if (idx === -1) {
    return null;
  }
  // CoinGecko returns newest candle first (descending timestamp)
  const sorted = [...candles].sort((a, b) => a[0] - b[0]);
  const sIdx = sorted.findIndex((c) => c[0] === candles[idx][0]);
  return {
    c0: sorted[sIdx],
    c1: sorted[sIdx + 1] ?? sorted[sIdx],
    c3: sorted[sIdx + 3] ?? sorted[sIdx + 2] ?? sorted[sIdx + 1] ?? sorted[sIdx],
  };
}

function computeDelayedTradeOutcome(
  kind: string,
  basePrice: number,
  volumeUsd: number,
  ohlcvWindow: {
    c0: OhlcvCandleTuple;
    c1: OhlcvCandleTuple | null;
    c3: OhlcvCandleTuple | null;
  } | null
): {
  matchMode: "ohlcv_1m" | "modeled";
  delayedPriceBySec: Record<LatencyPresetSeconds, number>;
  dragBpsBySec: Record<LatencyPresetSeconds, number>;
} {
  const safeBase = basePrice > 0 ? basePrice : 1;
  const isBuy = kind === "buy";

  if (ohlcvWindow) {
    const [, , high0, low0, close0] = ohlcvWindow.c0;
    const close1 = ohlcvWindow.c1?.[4] ?? close0;
    const close3 = ohlcvWindow.c3?.[4] ?? close1;

    // Normalize candle OHLC scale against wallet's recorded trade price if needed
    const scale =
      close0 > 0 && Math.abs(Math.log10(close0 / safeBase)) < 1.5
        ? 1
        : close0 > 0
          ? safeBase / close0
          : 1;

    const h = high0 * scale;
    const l = low0 * scale;
    const c1 = close1 * scale;
    const c3 = close3 * scale;

    const rawBps = (delaySec: LatencyPresetSeconds): number => {
      let adversePrice: number;
      if (isBuy) {
        if (delaySec === 10) {
          adversePrice =
            safeBase + 0.3 * Math.max(0, h - safeBase) + 0.15 * Math.max(0, c1 - safeBase);
        } else if (delaySec === 30) {
          adversePrice =
            safeBase + 0.65 * Math.max(0, h - safeBase) + 0.45 * Math.max(0, c1 - safeBase);
        } else if (delaySec === 60) {
          adversePrice = Math.max(safeBase, c1, safeBase + 0.75 * Math.max(0, h - safeBase));
        } else {
          adversePrice = Math.max(safeBase, c3, c1);
        }
        const moveBps = ((adversePrice - safeBase) / safeBase) * 10_000;
        return Math.min(2_500, Math.max(BASE_EXECUTION_FEE_BPS, Math.round(moveBps + BASE_EXECUTION_FEE_BPS)));
      } else {
        if (delaySec === 10) {
          adversePrice =
            safeBase - 0.3 * Math.max(0, safeBase - l) - 0.15 * Math.max(0, safeBase - c1);
        } else if (delaySec === 30) {
          adversePrice =
            safeBase - 0.65 * Math.max(0, safeBase - l) - 0.45 * Math.max(0, safeBase - c1);
        } else if (delaySec === 60) {
          adversePrice = Math.min(safeBase, c1, safeBase - 0.75 * Math.max(0, safeBase - l));
        } else {
          adversePrice = Math.min(safeBase, c3, c1);
        }
        const moveBps = ((safeBase - Math.max(adversePrice, 0)) / safeBase) * 10_000;
        return Math.min(2_500, Math.max(BASE_EXECUTION_FEE_BPS, Math.round(moveBps + BASE_EXECUTION_FEE_BPS)));
      }
    };

    // Enforce monotonic drag across increasing latency presets
    const b10 = rawBps(10);
    const b30 = Math.max(b10, rawBps(30));
    const b60 = Math.max(b30, rawBps(60));
    const b180 = Math.max(b60, rawBps(180));

    const applyBps = (bps: number) =>
      isBuy ? safeBase * (1 + bps / 10_000) : safeBase * Math.max(0.05, 1 - bps / 10_000);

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

  // Fallback empirical Solana latency drag model for trades outside recent 1m candle retention
  const sizeFactor = volumeUsd >= 10_000 ? 1.2 : volumeUsd <= 250 ? 0.9 : 1.0;
  const b10 = Math.round(110 * sizeFactor);
  const b30 = Math.round(245 * sizeFactor);
  const b60 = Math.round(410 * sizeFactor);
  const b180 = Math.round(690 * sizeFactor);

  const applyBps = (bps: number) =>
    isBuy ? safeBase * (1 + bps / 10_000) : safeBase * Math.max(0.05, 1 - bps / 10_000);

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
  ohlcvByPool: Record<string, OhlcvCandleTuple[]>;
}): WalletAuditResult {
  const pnlAttrs = params.walletPnl?.data?.attributes;
  const realizedPnlUsd = parseNum(pnlAttrs?.total_realized_pnl_usd);
  const unrealizedPnlUsd = parseNum(pnlAttrs?.total_unrealized_pnl_usd);
  const totalTokens = pnlAttrs?.total_tokens ?? 0;

  const tokenStats = (pnlAttrs?.token_stats ?? []).filter(
    (s) => !EXCLUDED_BENCHMARK_SYMBOLS.has((s.symbol || "").toUpperCase())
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

  // Balances audit
  const balAttrs = params.walletBalances?.data?.attributes;
  const rawBalances = balAttrs?.balances ?? [];
  const unpricedLookalikeCount = rawBalances.filter(
    (b) => b.value_usd === null
  ).length;
  const thinLiquidityCount = rawBalances.filter((b) => {
    const val = parseNum(b.value_usd);
    const res = parseNum(b.total_reserve_in_usd);
    return val > 10 && res > 0 && res < 10_000;
  }).length;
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

  // Trades + OHLCV replay
  const rawTrades = (params.walletTrades?.data ?? []).filter(
    (t) => !t.attributes.is_anomalous
  );
  const recentTrades = rawTrades.slice(0, 20);
  const soldTokenAddrs = new Set(
    recentTrades
      .filter((t) => t.attributes.kind === "sell")
      .map((t) => t.attributes.from_token_address)
  );

  // Transfers cross-check
  const rawTransfers = params.walletTransfers?.data ?? [];
  const inbound = rawTransfers.filter((t) => t.attributes.direction === "in");
  const outbound = rawTransfers.filter((t) => t.attributes.direction === "out");
  const inboundFundedSymbols = Array.from(
    new Set(
      inbound
        .filter((t) => soldTokenAddrs.has(t.attributes.token_address))
        .map((t) => t.attributes.symbol || t.attributes.token_address.slice(0, 6))
    )
  );

  const replays: TradeLatencyReplay[] = recentTrades.map((item) => {
    const a = item.attributes;
    const epochSec = Math.floor(Date.parse(a.block_timestamp) / 1_000);
    const basePrice = getTradeUsdPrice(a);
    const volumeUsd = parseNum(a.volume_in_usd);
    const candles = params.ohlcvByPool[a.pool_address] ?? [];
    const window = Number.isFinite(epochSec)
      ? findOhlcvWindow(candles, epochSec)
      : null;

    const outcome = computeDelayedTradeOutcome(a.kind, basePrice, volumeUsd, window);

    return {
      txHash: a.tx_hash,
      timestamp: a.block_timestamp,
      kind: a.kind,
      poolAddress: a.pool_address,
      poolDex: a.pool_dex,
      volumeUsd,
      walletPriceUsd: basePrice,
      matchMode: outcome.matchMode,
      delayedPriceBySec: outcome.delayedPriceBySec,
      dragBpsBySec: outcome.dragBpsBySec,
    };
  });

  const ohlcvMatchedTrades = replays.filter(
    (r) => r.matchMode === "ohlcv_1m"
  ).length;
  const modeledTrades = replays.length - ohlcvMatchedTrades;

  const latencyPresets: LatencyPresetSummary[] = LATENCY_PRESETS.map(
    ({ delaySec, label }) => {
      if (replays.length === 0) {
        const defaultBps =
          delaySec === 10 ? 110 : delaySec === 30 ? 245 : delaySec === 60 ? 410 : 690;
        return {
          delaySec,
          label,
          avgDragBps: defaultBps,
          dragPct: defaultBps / 100,
          estimatedCostPer1000Usd: Math.round((1000 * defaultBps) / 10_000),
          ohlcvMatchedCount: 0,
          modeledCount: 0,
        };
      }
      const avgDragBps = Math.round(
        replays.reduce((acc, r) => acc + r.dragBpsBySec[delaySec], 0) / replays.length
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

  if (replays.length === 0) {
    score -= 20;
    flags.push("No recent DEX swaps available to verify live execution cadence");
  }
  if (inboundFundedSymbols.length > 0) {
    score -= Math.min(30, inboundFundedSymbols.length * 15);
    flags.push(
      `Inbound token transfers matched sold tokens (${inboundFundedSymbols.slice(0, 3).join(", ")})`
    );
  }
  if (realizedPnlUsd < 0) {
    score -= 20;
    flags.push("Negative lifetime realized PnL on Solana");
  }
  const drag30 = latencyPresets.find((p) => p.delaySec === 30)?.avgDragBps ?? 245;
  if (drag30 >= 400) {
    score -= 22;
    flags.push(`Severe +30s copy-trade slippage drag (${(drag30 / 100).toFixed(2)}%)`);
  } else if (drag30 >= 250) {
    score -= 10;
    flags.push(`Moderate +30s copy-trade drag (${(drag30 / 100).toFixed(2)}%)`);
  }
  if (thinLiquidityCount >= 2) {
    score -= 10;
    flags.push(`${thinLiquidityCount} holdings sit in thin pools (<$10K reserve)`);
  }
  if (winRatePct !== null && winRatePct >= 55 && realizedPnlUsd > 0) {
    score += 8;
  }

  // Check rapid trade burst (>6 swaps inside 120s window)
  if (replays.length >= 6) {
    const newest = Date.parse(replays[0].timestamp);
    const sixth = Date.parse(replays[5].timestamp);
    if (Number.isFinite(newest) && Number.isFinite(sixth) && newest - sixth < 120_000) {
      score -= 25;
      flags.push("High-frequency burst detected (6+ swaps under 2 minutes)");
    }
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
      totalValueUsd: parseNum(balAttrs?.total_value_usd),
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
