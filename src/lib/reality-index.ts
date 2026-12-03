import "server-only";
import rawDemoTokenChecks from "../data/demo-token-checks.json";
import rawDemoWallets from "../data/demo-wallets.json";
import rawSnapshot from "../data/reality-index-snapshot.json";
import rawVerifications from "../data/snapshot-wallet-verifications.json";
import type {
  ApiXrayTrace,
  MegafilterPoolItem,
  PoolTradesResponse,
  TokenInfoResponse,
  TokenOverviewResponse,
  TopHoldersResponse,
} from "./coingecko-types";
import {
  type ClassifiedTrader,
  KNOWN_AUTOMATED_BOTS,
  KNOWN_SOLANA_RELAYERS,
  type KnownOperatorInfo,
  type TokenAuditResult,
  type TraderCategory,
  type WalletAuditResult,
  analyzeCopycatClones,
  analyzePoolTradesForMakerBot,
  formatCompactUsd,
  formatTicker,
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

export interface ThreeTierBreakdown {
  botsAndAppsSlots: number;
  botsAndAppsSlotPct: number;
  botsAndAppsPnlUsd: number;
  botsAndAppsPnlPct: number;
  noDexBuySlots: number;
  noDexBuySlotPct: number;
  noDexBuyPnlUsd: number;
  noDexBuyPnlPct: number;
  realHumansSlots: number;
  realHumansSlotPct: number;
  realHumansPnlUsd: number;
  realHumansPnlPct: number;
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
  threeTier: ThreeTierBreakdown;
}

export interface CleanHumanWalletRow {
  address: string;
  bestSymbol: string;
  bestTokenAddress: string;
  symbols: string[];
  tokenCount: number;
  totalRealizedPnlUsd: number;
  remainingHoldingUsd: number | null;
  holdingStatus: "holding" | "dust" | "zero" | "unverified";
  rpcVerifiedAt: string | null;
  stillHolding: boolean;
  isTrumpOnly: boolean;
  totalBuyCount: number;
  totalSellCount: number;
  bestMultiple: number | null;
  label: string;
  hasDemoReplay: boolean;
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
  watchlistStats: {
    rpcVerifiedAt: string | null;
    memesFlaggedSlots: number;
    memesUniqueFlaggedAddresses: number;
    rawHumanCandidates: number;
    excludedBotCount: number;
    screenedCandidateCount: number;
  };
  tokens: RealityIndexTokenRow[];
  cleanHumanWallets: CleanHumanWalletRow[];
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

interface RawDemoTokenCheckEntry {
  capturedAt: string;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  gtScore: number | null;
  gtVerified: boolean;
  mintAuthority: string;
  freezeAuthority: string;
  isHoneypot: string;
  holderCount: number | null;
  devHoldingPct: number | null;
  nonLpTop10Pct: number | null;
  poolTrades: PoolTradesResponse | null;
  searchPools: { data?: MegafilterPoolItem[] } | null;
  rpcBalancesByOwner?: Record<string, number> | null;
  tokenOverview?: TokenOverviewResponse | null;
  tokenInfo?: TokenInfoResponse | null;
  topHolders?: TopHoldersResponse | null;
  extraXray?: ApiXrayTrace[];
}

interface RawVerificationsShape {
  verifiedAt: string;
  balancesByMint: Record<string, Record<string, number>>;
  excludedBots: Record<string, { reason: string }>;
  screenedCount: number;
}

interface RawDemoTokenChecksShape {
  snapshotAt: string;
  tokens: Record<string, RawDemoTokenCheckEntry>;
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
const demoTokenChecks = rawDemoTokenChecks as unknown as RawDemoTokenChecksShape;
const verifications = rawVerifications as unknown as RawVerificationsShape;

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

  const byCatMap = new Map(categoryBreakdown.map((r) => [r.category, r]));
  const sumCat = (cats: TraderCategory[]) => {
    let slots = 0;
    let pnl = 0;
    for (const c of cats) {
      const row = byCatMap.get(c);
      if (row) {
        slots += row.slots;
        pnl += row.realizedPnlUsd;
      }
    }
    return { slots, pnl };
  };

  const botsBucket = sumCat(["HFT_BOT", "HIGH_FREQ_TRADER", "NO_TRADES"]);
  const noDexBucket = sumCat([
    "ZERO_BUY_DUMPER",
    "UNBOUGHT_INVENTORY",
    "PRICE_ANOMALY_ROUTER",
  ]);
  const humanBucket = sumCat(["HUMAN_COPYABLE"]);

  const roundPct = (part: number, whole: number) =>
    whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;

  const threeTier: ThreeTierBreakdown = {
    botsAndAppsSlots: botsBucket.slots,
    botsAndAppsSlotPct: roundPct(botsBucket.slots, totalSlots),
    botsAndAppsPnlUsd: botsBucket.pnl,
    botsAndAppsPnlPct: roundPct(botsBucket.pnl, headlinePnlUsd),
    noDexBuySlots: noDexBucket.slots,
    noDexBuySlotPct: roundPct(noDexBucket.slots, totalSlots),
    noDexBuyPnlUsd: noDexBucket.pnl,
    noDexBuyPnlPct: roundPct(noDexBucket.pnl, headlinePnlUsd),
    realHumansSlots: humanBucket.slots,
    realHumansSlotPct: roundPct(humanBucket.slots, totalSlots),
    realHumansPnlUsd: humanBucket.pnl,
    realHumansPnlPct: roundPct(humanBucket.pnl, headlinePnlUsd),
  };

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
    threeTier,
  };
}

export function lookupKnownOperator(
  walletAddress: string
): KnownOperatorInfo | null {
  const hardcoded =
    KNOWN_SOLANA_RELAYERS[walletAddress] ??
    KNOWN_AUTOMATED_BOTS[walletAddress];
  if (hardcoded) {
    return hardcoded;
  }
  const match = snapshot.crossTokenRepeatOffenders.find(
    (r) =>
      r.address === walletAddress &&
      r.tokenCount >= 2 &&
      r.dominantCategory !== "HUMAN_COPYABLE"
  );
  if (!match) {
    return null;
  }
  return {
    label: match.knownLabel || "Multi-Pool Bot Operator",
    kind: match.knownLabel?.toLowerCase().includes("relayer")
      ? "app_relayer"
      : "repeat_bot",
    canUnmaskRelayer: Boolean(
      match.knownLabel?.toLowerCase().includes("relayer")
    ),
    poolCount: match.tokenCount,
    totalSwaps: match.totalTradesAcrossTokens,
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
      "24 trending & high-volume Solana memecoins & ecosystem alts (excl. stables, majors like cbBTC & xStocks)",
      memes24
    ),
    all_30: buildCohortSummary(
      "all_30",
      "All 30 Qualifying Pools",
      "Full CoinGecko megafilter cohort incl. tokenized stocks & stable/major pairs",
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

  // Build deduplicated Snapshot Watchlist Candidates from the 24 memecoin & ecosystem pools
  const demoWalletSet = new Set(Object.keys(demoWallets.wallets ?? {}));
  const flaggedAddressSet = new Set<string>();
  const rawHumanAddressSet = new Set<string>();
  const cleanMap = new Map<
    string,
    {
      address: string;
      entries: Array<{
        symbol: string;
        tokenAddress: string;
        pnl: number;
        holdingUsd: number | null;
        onchainBal: number | null;
        buys: number;
        sells: number;
        multiple: number | null;
        label: string;
      }>;
    }
  >();

  for (const tok of memes24) {
    const mintBals = verifications.balancesByMint?.[tok.tokenAddress] ?? null;
    for (const trader of tok.traders) {
      if (!trader.copyable) {
        flaggedAddressSet.add(trader.address);
        continue;
      }
      rawHumanAddressSet.add(trader.address);
      const isExcludedBot = Boolean(
        verifications.excludedBots?.[trader.address] ||
          KNOWN_SOLANA_RELAYERS[trader.address] ||
          KNOWN_AUTOMATED_BOTS[trader.address]
      );
      if (isExcludedBot) {
        flaggedAddressSet.add(trader.address);
        continue;
      }

      const rawOnchain = mintBals ? mintBals[trader.address] : undefined;
      const hasRpc = typeof rawOnchain === "number" && Number.isFinite(rawOnchain);
      const onchainBal = hasRpc ? Math.max(0, rawOnchain) : null;
      const holdingUsd =
        hasRpc && tok.spotPriceUsd > 0 && onchainBal !== null
          ? onchainBal * tok.spotPriceUsd
          : hasRpc
            ? 0
            : null;

      const record = cleanMap.get(trader.address) ?? {
        address: trader.address,
        entries: [],
      };
      record.entries.push({
        symbol: tok.symbol,
        tokenAddress: tok.tokenAddress,
        pnl: trader.realizedPnlUsd,
        holdingUsd,
        onchainBal,
        buys: trader.buyCount,
        sells: trader.sellCount,
        multiple: trader.realizedMultiple,
        label: trader.label,
      });
      cleanMap.set(trader.address, record);
    }
  }

  const rpcVerifiedAt = verifications.verifiedAt || null;
  const cleanHumanWallets: CleanHumanWalletRow[] = Array.from(cleanMap.values())
    .map((item) => {
      const sorted = [...item.entries].sort((a, b) => b.pnl - a.pnl);
      const best = sorted[0];
      const totalRealizedPnlUsd = item.entries.reduce((s, e) => s + e.pnl, 0);
      const verifiedEntries = item.entries.filter((e) => e.holdingUsd !== null);
      const hasAnyVerified = verifiedEntries.length > 0;
      const remainingHoldingUsd = hasAnyVerified
        ? verifiedEntries.reduce((s, e) => s + (e.holdingUsd ?? 0), 0)
        : null;
      const maxOnchainBal = item.entries.reduce(
        (mx, e) => Math.max(mx, e.onchainBal ?? 0),
        0
      );
      const holdingStatus: CleanHumanWalletRow["holdingStatus"] = !hasAnyVerified
        ? "unverified"
        : (remainingHoldingUsd ?? 0) >= 100
          ? "holding"
          : maxOnchainBal > 0
            ? "dust"
            : "zero";
      const symbols = Array.from(new Set(item.entries.map((e) => e.symbol)));
      return {
        address: item.address,
        bestSymbol: best.symbol,
        bestTokenAddress: best.tokenAddress,
        symbols,
        tokenCount: symbols.length,
        totalRealizedPnlUsd,
        remainingHoldingUsd,
        holdingStatus,
        rpcVerifiedAt,
        stillHolding: holdingStatus === "holding",
        isTrumpOnly: symbols.length === 1 && symbols[0] === "TRUMP",
        totalBuyCount: item.entries.reduce((s, e) => s + e.buys, 0),
        totalSellCount: item.entries.reduce((s, e) => s + e.sells, 0),
        bestMultiple: item.entries.reduce<number | null>(
          (mx, e) =>
            e.multiple !== null && (mx === null || e.multiple > mx)
              ? e.multiple
              : mx,
          null
        ),
        label: best.label,
        hasDemoReplay: demoWalletSet.has(item.address),
      };
    })
    .sort((a, b) => b.totalRealizedPnlUsd - a.totalRealizedPnlUsd);

  const sortedTransferDumpers = [...snapshot.verifiedTransferDumpers].sort(
    (a, b) => b.matchedInboundTransferCount - a.matchedInboundTransferCount
  );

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
    watchlistStats: {
      rpcVerifiedAt,
      memesFlaggedSlots: cohorts.memes_24.uncopyableSlots,
      memesUniqueFlaggedAddresses: flaggedAddressSet.size,
      rawHumanCandidates: rawHumanAddressSet.size,
      excludedBotCount: Math.max(
        0,
        rawHumanAddressSet.size - cleanHumanWallets.length
      ),
      screenedCandidateCount: verifications.screenedCount ?? 0,
    },
    tokens: tokensWithCohort,
    cleanHumanWallets,
    crossTokenRepeatOffenders: snapshot.crossTokenRepeatOffenders.slice(0, 12),
    verifiedTransferDumpers: sortedTransferDumpers,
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

  const checkEntry = demoTokenChecks.tokens?.[tokenAddress] ?? null;
  const marketCapUsd =
    checkEntry?.marketCapUsd && checkEntry.marketCapUsd > 0
      ? checkEntry.marketCapUsd
      : null;
  const fdvUsd =
    checkEntry?.fdvUsd && checkEntry.fdvUsd > 0 ? checkEntry.fdvUsd : null;
  const gtScore = checkEntry?.gtScore ?? null;
  const gtVerified = Boolean(checkEntry?.gtVerified && gtScore !== null);
  const mintAuthority = checkEntry?.mintAuthority ?? "unknown";
  const freezeAuthority = checkEntry?.freezeAuthority ?? "unknown";
  const isHoneypot = checkEntry?.isHoneypot ?? "unknown";
  const holderCount = checkEntry?.holderCount ?? null;
  const devHoldingPct = checkEntry?.devHoldingPct ?? null;
  const nonLpTop10Pct = checkEntry?.nonLpTop10Pct ?? null;
  const overviewAttrs = checkEntry?.tokenOverview?.data?.attributes;
  const includedPools = checkEntry?.tokenOverview?.included ?? [];
  const totalLiqCandidate = Math.max(
    match.reserveUsd,
    Number(overviewAttrs?.total_reserve_in_usd ?? 0) || 0,
    includedPools.reduce(
      (s, p) => s + (Number(p?.attributes?.reserve_in_usd ?? 0) || 0),
      0
    )
  );
  const rpcBals =
    checkEntry?.rpcBalancesByOwner ??
    verifications.balancesByMint?.[tokenAddress] ??
    null;

  const makerBot = analyzePoolTradesForMakerBot(checkEntry?.poolTrades ?? null);
  const cloneAndLiquidity = analyzeCopycatClones({
    tokenAddress: match.tokenAddress,
    symbol: match.symbol,
    poolReserveUsd: match.reserveUsd,
    totalLiquidityUsd: totalLiqCandidate > 0 ? totalLiqCandidate : null,
    marketCapUsd,
    fdvUsd,
    gtScore,
    primaryPoolCreatedAt: includedPools[0]?.attributes?.pool_created_at ?? null,
    coingeckoCoinId: checkEntry?.tokenInfo?.data?.attributes?.coingecko_coin_id ?? null,
    mintAuthority,
    freezeAuthority,
    searchPools: checkEntry?.searchPools ?? null,
  });

  const tradersWithRpc: ClassifiedTrader[] = match.traders.map((t) => {
    const normalizedLabel =
      t.category === "ZERO_BUY_DUMPER"
        ? "Zero-DEX-Buy Seller"
        : KNOWN_SOLANA_RELAYERS[t.address]
          ? "App Relayer"
          : KNOWN_AUTOMATED_BOTS[t.address] || verifications.excludedBots?.[t.address]
            ? "Automated Bot"
            : t.label;
    const isExcluded = Boolean(
      KNOWN_SOLANA_RELAYERS[t.address] ||
        KNOWN_AUTOMATED_BOTS[t.address] ||
        verifications.excludedBots?.[t.address]
    );
    const copyable = isExcluded ? false : t.copyable;
    if (!rpcBals) {
      return {
        ...t,
        label: normalizedLabel,
        copyable,
        onchainBalance: null,
        onchainHoldingUsd: null,
        holdingSource: "unavailable",
      };
    }
    const rawBal = rpcBals[t.address];
    const onchainBalance =
      typeof rawBal === "number" && Number.isFinite(rawBal) && rawBal > 0
        ? rawBal
        : 0;
    const onchainHoldingUsd =
      match.spotPriceUsd > 0 ? onchainBalance * match.spotPriceUsd : 0;
    return {
      ...t,
      label: normalizedLabel,
      copyable,
      onchainBalance,
      onchainHoldingUsd,
      holdingSource: "rpc_ata",
    };
  });

  let botsAndAppsCount = 0;
  let botsAndAppsPnlUsd = 0;
  let noDexBuyCount = 0;
  let noDexBuyPnlUsd = 0;
  let realHumanCount = 0;
  let realHumanPnlUsd = 0;

  for (const t of tradersWithRpc) {
    if (t.copyable) {
      realHumanCount += 1;
      realHumanPnlUsd += t.realizedPnlUsd;
    } else if (
      t.category === "ZERO_BUY_DUMPER" ||
      t.category === "UNBOUGHT_INVENTORY" ||
      t.category === "PRICE_ANOMALY_ROUTER"
    ) {
      noDexBuyCount += 1;
      noDexBuyPnlUsd += t.realizedPnlUsd;
    } else {
      botsAndAppsCount += 1;
      botsAndAppsPnlUsd += t.realizedPnlUsd;
    }
  }

  const humanTraders = tradersWithRpc.filter((t) => t.copyable);
  let stillHoldingCount = 0;
  let dustCount = 0;
  let soldOutCount = 0;
  let totalHoldingUsd = 0;
  if (rpcBals) {
    for (const h of humanTraders) {
      const val = h.onchainHoldingUsd ?? 0;
      if (val >= 100) {
        stillHoldingCount += 1;
        totalHoldingUsd += val;
      } else if ((h.onchainBalance ?? 0) > 0) {
        dustCount += 1;
        totalHoldingUsd += val;
      } else {
        soldOutCount += 1;
      }
    }
  }

  const leaderboardStatus =
    realHumanCount === 0 ? "fail" : realHumanCount <= 3 ? "warn" : "pass";
  const humanHoldingStatus =
    humanTraders.length === 0
      ? "fail"
      : !rpcBals
        ? "unavailable"
        : stillHoldingCount === 0
          ? "warn"
          : "pass";

  const hasFail =
    makerBot.status === "fail" ||
    cloneAndLiquidity.status === "fail" ||
    leaderboardStatus === "fail";
  const hasWarn =
    makerBot.status === "warn" ||
    cloneAndLiquidity.status === "warn" ||
    leaderboardStatus === "warn" ||
    humanHoldingStatus === "warn" ||
    makerBot.status === "unavailable" ||
    humanHoldingStatus === "unavailable";

  const verdictTone: "green" | "amber" | "red" = hasFail
    ? "red"
    : hasWarn
      ? "amber"
      : "green";

  const ticker = formatTicker(match.symbol);
  const humanHoldingHeadline =
    humanTraders.length === 0
      ? "No human-paced winners in Top 20"
      : !rpcBals
        ? "On-chain holdings unverified"
        : stillHoldingCount === 0
          ? `0 of ${humanTraders.length} humans still hold size (RPC)`
          : `${stillHoldingCount} of ${humanTraders.length} humans still hold (~${formatCompactUsd(totalHoldingUsd)})`;

  const preBuyChecks: TokenAuditResult["preBuyChecks"] = {
    verdict: {
      tone: verdictTone,
      title:
        verdictTone === "red"
          ? "Caution · Trap Signals Flagged"
          : verdictTone === "amber"
            ? "Mixed Signals · Check Details"
            : "Cleaner Structure · Verify Entry",
      summary: [makerBot.headline, cloneAndLiquidity.headline, humanHoldingHeadline].join(" · "),
    },
    makerBot,
    cloneAndLiquidity,
    leaderboardQuality: {
      status: leaderboardStatus,
      headline:
        realHumanCount === 0
          ? `0 of ${match.totalTraders} top traders look human`
          : `${realHumanCount} of ${match.totalTraders} top traders look human`,
      detail: `${botsAndAppsCount} bots/app relayers (${formatCompactUsd(botsAndAppsPnlUsd)}), ${noDexBuyCount} non-DEX sellers (${formatCompactUsd(noDexBuyPnlUsd)}), ${realHumanCount} human-paced (${formatCompactUsd(realHumanPnlUsd)}).`,
      botsAndAppsCount,
      botsAndAppsPnlUsd,
      noDexBuyCount,
      noDexBuyPnlUsd,
      realHumanCount,
      realHumanPnlUsd,
    },
    humanHolding: {
      status: humanHoldingStatus,
      headline: humanHoldingHeadline,
      detail:
        humanTraders.length === 0
          ? "All profitable Top 20 wallets are flagged as bots, app relayers, or non-DEX sellers."
          : !rpcBals
            ? "Solana RPC ATA balance check was unavailable in offline snapshot."
            : stillHoldingCount === 0
              ? `All ${humanTraders.length} human-paced wallets hold dust or 0 ${ticker} on-chain.`
              : `Verified via Solana RPC ATA balances: ${stillHoldingCount} holding >=$100, ${dustCount} dust (<$100), ${soldOutCount} at 0 on-chain.`,
      stillHoldingCount,
      dustCount,
      soldOutCount,
      totalHoldingUsd,
      holdingSource: rpcBals ? "rpc_ata" : "unavailable",
    },
  };

  const audit: TokenAuditResult = {
    tokenAddress: match.tokenAddress,
    symbol: match.symbol.replace(/^\$+/, "") || match.symbol,
    name: match.name,
    imageUrl: match.imageUrl,
    priceUsd: match.spotPriceUsd,
    marketCapUsd,
    fdvUsd,
    volume24hUsd: match.h24VolumeUsd,
    fetchedAt: demoTokenChecks.snapshotAt,
    safety: {
      gtScore,
      gtVerified,
      mintAuthority,
      freezeAuthority,
      isHoneypot,
      holderCount,
      devHoldingPct,
      nonLpTop10Pct,
      poolReserveUsd: match.reserveUsd,
      totalLiquidityUsd: totalLiqCandidate > 0 ? totalLiqCandidate : null,
      poolAddress: match.poolAddress,
      poolName: `${match.symbol} / SOL`,
      dexId: match.dex,
    },
    headlinePnlUsd: match.headlinePnlUsd,
    humanCopyablePnlUsd: realHumanPnlUsd,
    uncopyablePnlUsd: match.headlinePnlUsd - realHumanPnlUsd,
    uncopyablePct:
      match.totalTraders > 0
        ? Math.round(((match.totalTraders - realHumanCount) / match.totalTraders) * 100)
        : match.uncopyablePct,
    humanCount: realHumanCount,
    botRouterCount: botsAndAppsCount,
    dumperUnboughtCount: noDexBuyCount,
    totalTradersAnalyzed: match.totalTraders,
    topTradersUnavailableReason: null,
    degraded: !rpcBals,
    missingSources: !rpcBals ? ["Solana RPC Holdings"] : [],
    preBuyChecks,
    traders: tradersWithRpc,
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
    ...(checkEntry?.extraXray ?? []),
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

