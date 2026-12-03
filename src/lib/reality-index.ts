import "server-only";
import rawDemoWallets from "../data/demo-wallets.json";
import rawSnapshot from "../data/reality-index-snapshot.json";
import type { ApiXrayTrace } from "./coingecko-types";
import type {
  ClassifiedTrader,
  TokenAuditResult,
  TraderCategory,
  WalletAuditResult,
} from "./forensics";

export type CohortId =
  | "memes_24"
  | "all_30"
  | "memes_excl_trump_23"
  | "xstocks_2";

export type TokenCohortTag = "memecoin_alt" | "xstock" | "stable_major";

export interface CategoryBreakdownRow {
  category: TraderCategory;
  slots: number;
  slotPct: number;
  realizedPnlUsd: number;
  pnlPct: number;
}

export interface CohortSummary {
  id: CohortId;
  label: string;
  subtitle: string;
  tokenCount: number;
  totalSlots: number;
  humanSlots: number;
  uncopyableSlots: number;
  uncopyableSlotPct: number;
  botRouterSlots: number;
  dumperUnboughtSlots: number;
  headlinePnlUsd: number;
  humanCopyablePnlUsd: number;
  uncopyablePnlUsd: number;
  uncopyablePnlPct: number;
  categoryBreakdown: CategoryBreakdownRow[];
}

export interface RealityIndexTokenRow {
  tokenAddress: string;
  poolAddress: string;
  symbol: string;
  name: string;
  dex: string;
  cohort: TokenCohortTag;
  spotPriceUsd: number;
  h24VolumeUsd: number;
  reserveUsd: number;
  imageUrl: string | null;
  totalTraders: number;
  humanCount: number;
  botRouterCount: number;
  dumperUnboughtCount: number;
  uncopyablePct: number;
  headlinePnlUsd: number;
  humanCopyablePnlUsd: number;
  uncopyablePnlUsd: number;
}

export interface RepeatOffenderSummary {
  address: string;
  knownLabel: string | null;
  tokenCount: number;
  tokens: string[];
  totalRealizedPnlUsd: number;
  totalTradesAcrossTokens: number;
  dominantCategory: TraderCategory;
}

export interface VerifiedTransferDumperSummary {
  address: string;
  tokenSymbol: string;
  tokenAddress: string;
  realizedPnlUsd: number;
  buyCount: number;
  sellCount: number;
  soldTokens: number;
  transferVerified: boolean;
  totalRecentTransfers: number;
  matchedInboundTransferCount: number;
  matchedInboundTokenAmount: number;
}

export interface TopHumanCandidateSummary {
  address: string;
  tokenSymbol: string;
  tokenAddress: string;
  realizedPnlUsd: number;
  buyCount: number;
  sellCount: number;
  realizedMultiple: number | null;
  label: string;
}

export interface ExcludedTokenSummary {
  tokenAddress: string;
  symbol: string;
  reason: string;
  status?: number;
}

export interface RealityIndexSummary {
  meta: {
    snapshotAt: string;
    completedAt: string;
    methodologyVersion: string;
    targetTokenCount: number;
    tokensAnalyzed: number;
    candidatePoolsDiscovered: number;
    candidatePoolsProbed: number;
    excludedCount: number;
    filters: {
      network: string;
      reserveInUsdMin: number;
      h24VolumeUsdMin: number;
      poolCreatedHourMin: number;
      txCountMin: number;
      checks: string;
    };
  };
  overallAggregates: {
    totalSlots: number;
    uniqueWallets: number;
    repeatOffenderWallets: number;
    repeatOffenderSlotCount: number;
    repeatOffenderSlotPct: number;
    repeatOffenderPnlUsd: number;
    repeatOffenderPnlPct: number;
  };
  cohorts: Record<CohortId, CohortSummary>;
  tokens: RealityIndexTokenRow[];
  crossTokenRepeatOffenders: RepeatOffenderSummary[];
  verifiedTransferDumpers: VerifiedTransferDumperSummary[];
  topHumanCandidates: TopHumanCandidateSummary[];
  excluded: ExcludedTokenSummary[];
}

export interface SnapshotTokenFull extends RealityIndexTokenRow {
  traders: ClassifiedTrader[];
}

interface RawSnapshotShape {
  meta: RealityIndexSummary["meta"];
  aggregates: {
    totalSlots: number;
    uniqueWallets: number;
    repeatOffenderWallets: number;
    repeatOffenderSlotCount: number;
    repeatOffenderSlotPct: number;
    repeatOffenderPnlUsd: number;
    repeatOffenderPnlPct: number;
  };
  crossTokenRepeatOffenders: RepeatOffenderSummary[];
  verifiedTransferDumpers: VerifiedTransferDumperSummary[];
  topHumanCandidates: TopHumanCandidateSummary[];
  excluded: ExcludedTokenSummary[];
  tokens: Array<Omit<SnapshotTokenFull, "cohort">>;
}

interface RawDemoWalletsShape {
  snapshotAt: string;
  wallets: Record<
    string,
    {
      audit: WalletAuditResult;
      xray: ApiXrayTrace[];
    }
  >;
}

const STABLE_OR_MAJOR_SYMBOLS = new Set(["USD1", "CASH", "PYUSD", "cbBTC"]);
const XSTOCK_SYMBOLS = new Set(["SPCXx", "CRCLx"]);
const CATEGORIES_ORDER: TraderCategory[] = [
  "HFT_BOT",
  "ZERO_BUY_DUMPER",
  "UNBOUGHT_INVENTORY",
  "PRICE_ANOMALY_ROUTER",
  "HIGH_FREQ_TRADER",
  "NO_TRADES",
  "HUMAN_COPYABLE",
];

const snapshot = rawSnapshot as unknown as RawSnapshotShape;
const demoWallets = rawDemoWallets as unknown as RawDemoWalletsShape;

export function classifyTokenCohort(symbol: string): TokenCohortTag {
  if (STABLE_OR_MAJOR_SYMBOLS.has(symbol)) {
    return "stable_major";
  }
  if (XSTOCK_SYMBOLS.has(symbol)) {
    return "xstock";
  }
  return "memecoin_alt";
}

function buildCohortSummary(
  id: CohortId,
  label: string,
  subtitle: string,
  tokens: Array<Omit<SnapshotTokenFull, "cohort">>
): CohortSummary {
  let totalSlots = 0;
  let humanSlots = 0;
  let botRouterSlots = 0;
  let dumperUnboughtSlots = 0;
  let headlinePnlUsd = 0;
  let humanCopyablePnlUsd = 0;

  const byCategory = new Map<TraderCategory, { slots: number; pnl: number }>();
  for (const cat of CATEGORIES_ORDER) {
    byCategory.set(cat, { slots: 0, pnl: 0 });
  }

  for (const tok of tokens) {
    totalSlots += tok.totalTraders;
    humanSlots += tok.humanCount;
    botRouterSlots += tok.botRouterCount;
    dumperUnboughtSlots += tok.dumperUnboughtCount;
    headlinePnlUsd += tok.headlinePnlUsd;
    humanCopyablePnlUsd += tok.humanCopyablePnlUsd;

    for (const trader of tok.traders) {
      const bucket = byCategory.get(trader.category);
      if (bucket) {
        bucket.slots += 1;
        bucket.pnl += trader.realizedPnlUsd;
      }
    }
  }

  const uncopyableSlots = totalSlots - humanSlots;
  const uncopyablePnlUsd = headlinePnlUsd - humanCopyablePnlUsd;

  const categoryBreakdown: CategoryBreakdownRow[] = CATEGORIES_ORDER.map(
    (cat) => {
      const entry = byCategory.get(cat) ?? { slots: 0, pnl: 0 };
      return {
        category: cat,
        slots: entry.slots,
        slotPct:
          totalSlots > 0
            ? Math.round((entry.slots / totalSlots) * 1000) / 10
            : 0,
        realizedPnlUsd: entry.pnl,
        pnlPct:
          headlinePnlUsd > 0
            ? Math.round((entry.pnl / headlinePnlUsd) * 1000) / 10
            : 0,
      };
    }
  );

  return {
    id,
    label,
    subtitle,
    tokenCount: tokens.length,
    totalSlots,
    humanSlots,
    uncopyableSlots,
    uncopyableSlotPct:
      totalSlots > 0
        ? Math.round((uncopyableSlots / totalSlots) * 1000) / 10
        : 0,
    botRouterSlots,
    dumperUnboughtSlots,
    headlinePnlUsd,
    humanCopyablePnlUsd,
    uncopyablePnlUsd,
    uncopyablePnlPct:
      headlinePnlUsd > 0
        ? Math.round((uncopyablePnlUsd / headlinePnlUsd) * 1000) / 10
        : 0,
    categoryBreakdown,
  };
}

export function getRealityIndexSummary(): RealityIndexSummary {
  const tokensWithCohort: RealityIndexTokenRow[] = snapshot.tokens.map(
    (t) => ({
      tokenAddress: t.tokenAddress,
      poolAddress: t.poolAddress,
      symbol: t.symbol,
      name: t.name,
      dex: t.dex,
      cohort: classifyTokenCohort(t.symbol),
      spotPriceUsd: t.spotPriceUsd,
      h24VolumeUsd: t.h24VolumeUsd,
      reserveUsd: t.reserveUsd,
      imageUrl: t.imageUrl,
      totalTraders: t.totalTraders,
      humanCount: t.humanCount,
      botRouterCount: t.botRouterCount,
      dumperUnboughtCount: t.dumperUnboughtCount,
      uncopyablePct: t.uncopyablePct,
      headlinePnlUsd: t.headlinePnlUsd,
      humanCopyablePnlUsd: t.humanCopyablePnlUsd,
      uncopyablePnlUsd: t.uncopyablePnlUsd,
    })
  );

  const memes24 = snapshot.tokens.filter(
    (t) => classifyTokenCohort(t.symbol) === "memecoin_alt"
  );
  const memesExclTrump23 = memes24.filter((t) => t.symbol !== "TRUMP");
  const xstocks2 = snapshot.tokens.filter(
    (t) => classifyTokenCohort(t.symbol) === "xstock"
  );

  const cohorts: Record<CohortId, CohortSummary> = {
    memes_24: buildCohortSummary(
      "memes_24",
      "Memecoins & Ecosystem Alts",
      "24 non-stablecoin, non-equity trending & high-volume Solana tokens",
      memes24
    ),
    all_30: buildCohortSummary(
      "all_30",
      "All 30 Qualifying Pools",
      "Full CoinGecko megafilter cohort incl. tokenized stocks & stable pairs",
      snapshot.tokens
    ),
    memes_excl_trump_23: buildCohortSummary(
      "memes_excl_trump_23",
      "23 Memes (Excl. $TRUMP)",
      "Sensitivity check removing the $1.09B $TRUMP leaderboard outlier",
      memesExclTrump23
    ),
    xstocks_2: buildCohortSummary(
      "xstocks_2",
      "Tokenized Equities (xStocks)",
      "Solana onchain stocks ($SPCXx, $CRCLx) — 100% arbitrageur/bot dominated",
      xstocks2
    ),
  };

  return {
    meta: snapshot.meta,
    overallAggregates: {
      totalSlots: snapshot.aggregates.totalSlots,
      uniqueWallets: snapshot.aggregates.uniqueWallets,
      repeatOffenderWallets: snapshot.aggregates.repeatOffenderWallets,
      repeatOffenderSlotCount: snapshot.aggregates.repeatOffenderSlotCount,
      repeatOffenderSlotPct: snapshot.aggregates.repeatOffenderSlotPct,
      repeatOffenderPnlUsd: snapshot.aggregates.repeatOffenderPnlUsd,
      repeatOffenderPnlPct: snapshot.aggregates.repeatOffenderPnlPct,
    },
    cohorts,
    tokens: tokensWithCohort,
    crossTokenRepeatOffenders: snapshot.crossTokenRepeatOffenders.slice(0, 12),
    verifiedTransferDumpers: snapshot.verifiedTransferDumpers,
    topHumanCandidates: snapshot.topHumanCandidates,
    excluded: snapshot.excluded,
  };
}

export function getDemoTokenAudit(
  tokenAddress: string
): { audit: TokenAuditResult; xray: ApiXrayTrace[] } | null {
  const match = snapshot.tokens.find((t) => t.tokenAddress === tokenAddress);
  if (!match) {
    return null;
  }

  const audit: TokenAuditResult = {
    tokenAddress: match.tokenAddress,
    symbol: match.symbol,
    name: match.name,
    imageUrl: match.imageUrl,
    priceUsd: match.spotPriceUsd,
    marketCapUsd: 0,
    fdvUsd: 0,
    volume24hUsd: match.h24VolumeUsd,
    safety: {
      gtScore: null,
      gtVerified: true,
      mintAuthority: "unknown",
      freezeAuthority: "unknown",
      isHoneypot: "unknown",
      holderCount: null,
      devHoldingPct: null,
      nonLpTop10Pct: null,
      poolReserveUsd: match.reserveUsd,
      poolAddress: match.poolAddress,
      poolName: `${match.symbol} / SOL`,
      dexId: match.dex,
    },
    headlinePnlUsd: match.headlinePnlUsd,
    humanCopyablePnlUsd: match.humanCopyablePnlUsd,
    uncopyablePnlUsd: match.uncopyablePnlUsd,
    uncopyablePct: match.uncopyablePct,
    humanCount: match.humanCount,
    botRouterCount: match.botRouterCount,
    dumperUnboughtCount: match.dumperUnboughtCount,
    totalTradersAnalyzed: match.totalTraders,
    topTradersUnavailableReason: null,
    degraded: false,
    missingSources: [],
    traders: match.traders,
  };

  const xray: ApiXrayTrace[] = [
    {
      label: "Solana Megafilter & Top Traders (Demo Snapshot)",
      endpoint: `/onchain/networks/solana/tokens/${encodeURIComponent(match.tokenAddress)}/top_traders`,
      latencyMs: 0,
      fetchedAt: snapshot.meta.snapshotAt,
      docsUrl:
        "https://docs.coingecko.com/reference/top-token-traders-token-address",
      ok: true,
      note: "Zero-key demo snapshot (2026-12-03)",
    },
  ];

  return { audit, xray };
}

export function getDemoWalletAudit(
  walletAddress: string
): { audit: WalletAuditResult; xray: ApiXrayTrace[] } | null {
  const entry = demoWallets.wallets[walletAddress];
  if (!entry) {
    return null;
  }
  return entry;
}

export function getDemoWalletAddresses(): string[] {
  return Object.keys(demoWallets.wallets);
}

export function getDemoTrending(): {
  items: Array<{
    tokenAddress: string;
    poolAddress: string;
    symbol: string;
    name: string;
    poolName: string;
    dex: string;
    priceUsd: number;
    h24VolumeUsd: number;
    reserveUsd: number;
    h24ChangePct: number;
    imageUrl: string | null;
  }>;
  xray: ApiXrayTrace[];
} {
  const items = snapshot.tokens
    .filter((t) => classifyTokenCohort(t.symbol) === "memecoin_alt")
    .slice(0, 8)
    .map((t) => ({
      tokenAddress: t.tokenAddress,
      poolAddress: t.poolAddress,
      symbol: t.symbol,
      name: t.name,
      poolName: `${t.symbol} / SOL`,
      dex: t.dex,
      priceUsd: t.spotPriceUsd,
      h24VolumeUsd: t.h24VolumeUsd,
      reserveUsd: t.reserveUsd,
      h24ChangePct: 0,
      imageUrl: t.imageUrl,
    }));

  return {
    items,
    xray: [
      {
        label: "Solana Megafilter Pools (Demo Snapshot)",
        endpoint: "/onchain/pools/megafilter",
        latencyMs: 0,
        fetchedAt: snapshot.meta.snapshotAt,
        docsUrl: "https://docs.coingecko.com/reference/pools-megafilter",
        ok: true,
        note: "Zero-key demo snapshot (2026-12-03)",
      },
    ],
  };
}


