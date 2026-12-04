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
  KNOWN_MANAGED_SOLANA_MINTS,
  KNOWN_SOLANA_RELAYERS,
  type KnownOperatorInfo,
  type SearchTokenItem,
  type Token2022ExtensionsSummary,
  type TokenAuditResult,
  type TokenCohortTag,
  type TraderCategory,
  type WalletAuditResult,
  analyzeCopycatClones,
  analyzePoolTradesForMakerBot,
  classifyTokenAssetProfile,
  finalizeTokenPreBuyChecks,
  getVerifiedAssetLabel,
} from "./forensics";

export type { TokenCohortTag };

export type CohortId =
  | "memes_17"
  | "protocol_5"
  | "majors_equities_8"
  | "all_30";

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
    watchlistPoolCount: number;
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

const STABLE_OR_MAJOR_SYMBOLS = new Set([
  "USD1",
  "CASH",
  "PYUSD",
  "cbBTC",
  "USDC",
  "USDT",
  "HYPE",
]);
const XSTOCK_SYMBOLS = new Set(["SPCXx", "CRCLx", "ANT"]);
const PROTOCOL_ALT_SYMBOLS = new Set([
  "MET",
  "CLOUD",
  "BP",
  "CARDS",
  "BIRB",
  "JUP",
  "RAY",
  "ORCA",
  "JTO",
]);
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

export function classifyTokenCohort(
  symbol: string,
  tokenAddress?: string
): TokenCohortTag {
  if (tokenAddress) {
    return classifyTokenAssetProfile(tokenAddress).cohortTag;
  }
  if (STABLE_OR_MAJOR_SYMBOLS.has(symbol)) {
    return "major_stable";
  }
  if (XSTOCK_SYMBOLS.has(symbol)) {
    return "tokenized_equity";
  }
  if (PROTOCOL_ALT_SYMBOLS.has(symbol)) {
    return "protocol_alt";
  }
  return "memecoin";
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
      cohort: classifyTokenCohort(t.symbol, t.tokenAddress),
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

  const memes17 = snapshot.tokens.filter(
    (t) => classifyTokenCohort(t.symbol, t.tokenAddress) === "memecoin"
  );
  const protocol5 = snapshot.tokens.filter(
    (t) => classifyTokenCohort(t.symbol, t.tokenAddress) === "protocol_alt"
  );
  const majorsEquities8 = snapshot.tokens.filter((t) => {
    const tag = classifyTokenCohort(t.symbol, t.tokenAddress);
    return tag === "major_stable" || tag === "tokenized_equity";
  });
  const memesAndProtocol22 = [...memes17, ...protocol5];

  const cohorts: Record<CohortId, CohortSummary> = {
    memes_17: buildCohortSummary(
      "memes_17",
      "17 Solana Memecoins",
      "Pure Solana memecoins (excl. protocol alts, bridged majors, stables & tokenized equities)",
      memes17
    ),
    protocol_5: buildCohortSummary(
      "protocol_5",
      "5 Protocol & Ecosystem Alts",
      "Solana protocol & ecosystem tokens ($MET, $CLOUD, $BP, $CARDS, $BIRB) — CEX, vesting & MM flow dominates DEX Top-20",
      protocol5
    ),
    majors_equities_8: buildCohortSummary(
      "majors_equities_8",
      "8 Bridged Majors, Stables & Equities",
      "Control group: bridged majors ($HYPE, $cbBTC), stables ($PYUSD, $USD1, $CASH) & tokenized equities ($SPCXx, $CRCLx, $ANT) — 0/20 human-paced DEX slots",
      majorsEquities8
    ),
    all_30: buildCohortSummary(
      "all_30",
      "All 30 Qualifying Pools",
      "Full CoinGecko megafilter sample incl. protocol alts, bridged majors, stables & tokenized equities",
      snapshot.tokens
    ),
  };

  // Build deduplicated Snapshot Watchlist Candidates from the 22 memecoin & protocol pools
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

  for (const tok of memesAndProtocol22) {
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
      watchlistPoolCount: memesAndProtocol22.length,
      memesFlaggedSlots:
        cohorts.memes_17.uncopyableSlots + cohorts.protocol_5.uncopyableSlots,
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

  const assetProfile = classifyTokenAssetProfile(match.tokenAddress);
  const makerBot = analyzePoolTradesForMakerBot(checkEntry?.poolTrades ?? null);
  const cloneAndLiquidity = analyzeCopycatClones({
    tokenAddress: match.tokenAddress,
    symbol: match.symbol,
    poolReserveUsd: match.reserveUsd,
    totalLiquidityUsd: totalLiqCandidate > 0 ? totalLiqCandidate : null,
    volume24hUsd: match.h24VolumeUsd,
    holderCount,
    gtVerified,
    marketCapUsd,
    fdvUsd,
    gtScore,
    primaryPoolCreatedAt: includedPools[0]?.attributes?.pool_created_at ?? null,
    coingeckoCoinId: checkEntry?.tokenInfo?.data?.attributes?.coingecko_coin_id ?? null,
    mintAuthority,
    freezeAuthority,
    referenceNowMs: Date.parse(demoTokenChecks.snapshotAt) || 1796299200000,
    assetProfile,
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

  const {
    preBuyChecks,
    botsAndAppsCount,
    noDexBuyCount,
    realHumanCount,
    realHumanPnlUsd,
  } = finalizeTokenPreBuyChecks({
    tokenAddress: match.tokenAddress,
    symbol: match.symbol,
    assetProfile,
    traders: tradersWithRpc,
    makerBot,
    cloneAndLiquidity,
    hasRpcBalances: Boolean(rpcBals),
    gtVerified,
    effectiveLiquidityUsd: totalLiqCandidate > 0 ? totalLiqCandidate : match.reserveUsd,
    mintAuthority,
    freezeAuthority,
    degraded: !rpcBals,
  });

  const managedMeta = KNOWN_MANAGED_SOLANA_MINTS[match.tokenAddress];
  const snapshotTokenStandard: "spl-token" | "token-2022" | null =
    managedMeta?.assetClass === "tokenized_equity"
      ? "token-2022"
      : match.tokenAddress === "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx"
        ? "spl-token"
        : null;
  const snapshotTokenExtensions: Token2022ExtensionsSummary | null =
    managedMeta?.assetClass === "tokenized_equity"
      ? {
          status: "verified_present",
          transferFeeBps: null,
          permanentDelegate: true,
          transferHook: true,
          pausable: true,
          defaultAccountStateFrozen: false,
          scaledUiAmount: true,
          names: [
            "permanentDelegate",
            "pausableConfig",
            "transferHook",
            "defaultAccountState",
            "scaledUiAmountConfig",
          ],
        }
      : null;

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
      tokenProgramStandard: snapshotTokenStandard,
      tokenExtensions: snapshotTokenExtensions,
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
    assetProfile,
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

export function getDemoWalletsSnapshotAt(): string {
  return demoWallets.snapshotAt;
}

export function getShowdownWalletSnapshots(
  addresses: string[]
): Record<string, { audit: WalletAuditResult; xray: ApiXrayTrace[] }> {
  const out: Record<string, { audit: WalletAuditResult; xray: ApiXrayTrace[] }> =
    {};
  for (const addr of addresses) {
    const entry = getDemoWalletAudit(addr);
    if (entry) {
      out[addr] = entry;
    }
  }
  return out;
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
    .filter((t) => classifyTokenCohort(t.symbol, t.tokenAddress) === "memecoin")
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

export function getSnapshotTokenSearchItem(
  tokenAddress: string
): SearchTokenItem | null {
  const t = snapshot.tokens.find((tok) => tok.tokenAddress === tokenAddress);
  if (!t) return null;
  const skewedLiquidity =
    t.reserveUsd >= 1_000_000 && t.h24VolumeUsd < t.reserveUsd * 0.01;
  return {
    tokenAddress: t.tokenAddress,
    poolAddress: t.poolAddress,
    symbol: t.symbol,
    name: t.name,
    dex: t.dex,
    priceUsd: t.spotPriceUsd,
    reserveUsd: t.reserveUsd,
    h24VolumeUsd: t.h24VolumeUsd,
    poolCreatedAt: null,
    imageUrl: t.imageUrl,
    cohortTag: classifyTokenCohort(t.symbol, t.tokenAddress),
    verifiedAssetLabel: getVerifiedAssetLabel(t.tokenAddress),
    skewedLiquidity,
    matchingPoolCount: 1,
  };
}

export function searchDemoSnapshotTokens(query: string): SearchTokenItem[] {
  const q = query.trim().replace(/^\$+/, "").toLowerCase();
  if (!q) {
    return [];
  }
  const matches = snapshot.tokens
    .filter((t) => {
      const sym = t.symbol.toLowerCase();
      const name = t.name.toLowerCase();
      const addr = t.tokenAddress.toLowerCase();
      return sym.includes(q) || name.includes(q) || addr.startsWith(q);
    })
    .sort((a, b) => {
      const aVerified = getVerifiedAssetLabel(a.tokenAddress) ? 1 : 0;
      const bVerified = getVerifiedAssetLabel(b.tokenAddress) ? 1 : 0;
      const aExact = a.symbol.toLowerCase() === q ? 1 : 0;
      const bExact = b.symbol.toLowerCase() === q ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      if (aVerified !== bVerified) return bVerified - aVerified;
      return b.h24VolumeUsd - a.h24VolumeUsd;
    })
    .slice(0, 8);

  return matches.map((t) => ({
    tokenAddress: t.tokenAddress,
    poolAddress: t.poolAddress,
    symbol: t.symbol,
    name: t.name,
    dex: t.dex,
    priceUsd: t.spotPriceUsd,
    reserveUsd: t.reserveUsd,
    h24VolumeUsd: t.h24VolumeUsd,
    poolCreatedAt: null,
    imageUrl: t.imageUrl,
    cohortTag: classifyTokenCohort(t.symbol, t.tokenAddress),
    verifiedAssetLabel: getVerifiedAssetLabel(t.tokenAddress),
    skewedLiquidity:
      t.reserveUsd >= 1_000_000 && t.h24VolumeUsd < t.reserveUsd * 0.01,
    matchingPoolCount: 1,
  }));
}

