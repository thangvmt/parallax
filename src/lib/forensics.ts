import type {
  MegafilterPoolItem,
  OhlcvCandleTuple,
  PoolTradeItem,
  PoolTradesResponse,
  RwaAssetResponse,
  TokenInfoResponse,
  TokenOverviewResponse,
  TopHoldersResponse,
  TopTraderRow,
  TopTradersResponse,
  WalletBalancesResponse,
  WalletPnlResponse,
  WalletTradeItem,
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
  onchainBalance: number | null;
  onchainHoldingUsd: number | null;
  holdingSource: "rpc_ata" | "unavailable";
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

export interface Token2022ExtensionsSummary {
  status: "verified_present" | "verified_none" | "unknown";
  transferFeeBps: number | null;
  olderTransferFeeBps?: number | null;
  newerTransferFeeBps?: number | null;
  newerTransferFeeEpoch?: number | null;
  transferFeeRatesDiffer?: boolean;
  permanentDelegate: boolean;
  transferHook: boolean;
  pausable: boolean;
  defaultAccountStateFrozen: boolean;
  scaledUiAmount: boolean;
  scaledUiAmountMultiplier?: number | null;
  scaledUiAmountNewMultiplier?: number | null;
  scaledUiAmountEffectiveAt?: number | null;
  names: string[];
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
  totalLiquidityUsd: number | null;
  poolAddress: string | null;
  poolName: string | null;
  dexId: string | null;
  tokenDecimals?: number | null;
  tokenProgramStandard?: "spl-token" | "token-2022" | null;
  tokenExtensions?: Token2022ExtensionsSummary | null;
}

export type PreBuyCheckStatus = "pass" | "warn" | "fail" | "unavailable";

export type TokenAssetClass =
  | "memecoin"
  | "protocol_alt"
  | "bridged_major"
  | "stablecoin"
  | "tokenized_equity"
  | "unclassified";

export type TokenCohortTag =
  | "memecoin"
  | "protocol_alt"
  | "major_stable"
  | "tokenized_equity";

export interface TokenAssetProfile {
  assetClass: TokenAssetClass;
  cohortTag: TokenCohortTag;
  expectedManagedAuthority: boolean;
  isArbDominatedPoolClass: boolean;
  issuerNote: string | null;
}

export interface SearchTokenItem {
  tokenAddress: string;
  poolAddress: string;
  symbol: string;
  name: string;
  dex: string;
  priceUsd: number;
  reserveUsd: number;
  h24VolumeUsd: number;
  poolCreatedAt: string | null;
  imageUrl: string | null;
  cohortTag: TokenCohortTag;
  verifiedAssetLabel?: string | null;
  skewedLiquidity?: boolean;
  matchingPoolCount: number;
}

export interface TokenPreBuyChecks {
  verdict: {
    tone: "green" | "amber" | "red" | "neutral";
    title: string;
    summary: string;
  };
  makerBot: {
    status: PreBuyCheckStatus;
    headline: string;
    detail: string;
    sampleTrades: number;
    buyCount: number;
    sellCount: number;
    anomalousCount: number;
    medianBuyUsd: number | null;
    microBuyPct: number | null;
    uniqueBuyers: number;
  };
  cloneAndLiquidity: {
    status: PreBuyCheckStatus;
    headline: string;
    detail: string;
    matchingPoolsCount: number;
    otherCloneMintsCount: number;
    isLargestLiquidityPool: boolean | null;
    largestOtherReserveUsd: number | null;
    largestOtherTokenAddress: string | null;
    fdvToLiquidityRatio: number | null;
  };
  leaderboardQuality: {
    status: PreBuyCheckStatus;
    headline: string;
    detail: string;
    botsAndAppsCount: number;
    botsAndAppsPnlUsd: number;
    noDexBuyCount: number;
    noDexBuyPnlUsd: number;
    realHumanCount: number;
    realHumanPnlUsd: number;
  };
  humanHolding: {
    status: PreBuyCheckStatus;
    headline: string;
    detail: string;
    stillHoldingCount: number;
    dustCount: number;
    soldOutCount: number;
    totalHoldingUsd: number;
    holdingSource: "rpc_ata" | "unavailable";
  };
}

export interface PoolPriceQuote {
  poolAddress: string;
  poolName: string;
  dexId: string;
  priceUsd: number;
  reserveUsd: number;
  h24VolumeUsd: number;
}

export type CrossPoolSpreadStatus = "tight" | "moderate" | "wide" | "single_pool";

export interface CrossPoolSpreadSummary {
  status: CrossPoolSpreadStatus;
  activePoolCount: number;
  spreadBps: number | null;
  spreadPct: number | null;
  cheapestPool: PoolPriceQuote | null;
  priciestPool: PoolPriceQuote | null;
  headline: string;
}

export interface TokenAuditResult {
  tokenAddress: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  priceUsd: number;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number;
  fetchedAt?: string;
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
  degraded: boolean;
  missingSources: string[];
  assetProfile?: TokenAssetProfile;
  poolSpread?: CrossPoolSpreadSummary;
  rwaBenchmark?: RwaBenchmarkSummary | null;
  rwaBenchmarkUnavailable?: boolean;
  preBuyChecks: TokenPreBuyChecks;
  traders: ClassifiedTrader[];
}

export interface RwaBenchmarkSummary {
  rwaId: string;
  rwaName: string;
  rwaSymbol: string;
  assetType: string;
  tokenizedPriceUsd: number | null;
  solanaSpotPriceUsd: number | null;
  adjustedSolanaPriceUsd?: number | null;
  scaledUiAmountMultiplier?: number | null;
  premiumVsGlobalPct: number | null;
  rawPremiumVsGlobalPct?: number | null;
  tokenizedVolume24hUsd: number | null;
  tokenizedMarketCapUsd: number | null;
  perpsVolume24hUsd: number | null;
  perpsOpenInterestUsd: number | null;
  issuerCount: number;
  tokenListingsCount?: number;
  topIssuers: string[];
  lastUpdated: string | null;
}

/**
 * Verified canonical Solana mints whose mint/freeze authorities are expected to
 * remain active (Wormhole/Portal bridges, regulated stablecoin issuers, tokenized
 * equities). Keyed STRICTLY by exact Solana mint address — never by symbol — so
 * spoofed lookalike/clone mints still fail contract-authority checks.
 */
export const KNOWN_MANAGED_SOLANA_MINTS: Record<
  string,
  Omit<TokenAssetProfile, "isArbDominatedPoolClass">
> = {
  // Bridged Majors
  "98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g": {
    assetClass: "bridged_major",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "Bridged Hyperliquid ($HYPE via Wormhole/Portal)",
  },
  cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij: {
    assetClass: "bridged_major",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "Coinbase Wrapped BTC (custodian-managed mint)",
  },
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": {
    assetClass: "bridged_major",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "Wormhole Wrapped ETH (bridge-managed mint)",
  },
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh": {
    assetClass: "bridged_major",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "Portal Wrapped BTC (bridge-managed mint)",
  },
  So11111111111111111111111111111111111111112: {
    assetClass: "bridged_major",
    cohortTag: "major_stable",
    expectedManagedAuthority: false,
    issuerNote: "Wrapped native SOL",
  },
  // Regulated / Major Stablecoins
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: {
    assetClass: "stablecoin",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "Circle USDC (issuer-managed mint/freeze)",
  },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: {
    assetClass: "stablecoin",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "Tether USDT (issuer-managed mint/freeze)",
  },
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo": {
    assetClass: "stablecoin",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "PayPal USD (issuer-managed mint/freeze)",
  },
  USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB: {
    assetClass: "stablecoin",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "World Liberty Financial USD (issuer-managed mint/freeze)",
  },
  CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH: {
    assetClass: "stablecoin",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "CASH stablecoin (issuer-managed mint/freeze)",
  },
  USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA: {
    assetClass: "stablecoin",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "Sky Dollar (issuer-managed mint/freeze)",
  },
  "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH": {
    assetClass: "stablecoin",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "Paxos USDG (issuer-managed mint/freeze)",
  },
  JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD: {
    assetClass: "stablecoin",
    cohortTag: "major_stable",
    expectedManagedAuthority: true,
    issuerNote: "Jupiter USD ($JupUSD, issuer-managed mint/freeze)",
  },
  // Tokenized Equities
  Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "SpaceX xStock tokenized equity (issuer-managed mint/freeze)",
  },
  XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "Circle xStock tokenized equity (issuer-managed mint/freeze)",
  },
  ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "Anthropic - Backpack Securities tokenized equity (issuer-managed mint/freeze)",
  },
  Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "NVIDIA xStock tokenized equity (issuer-managed mint/freeze)",
  },
  XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "Tesla xStock tokenized equity (issuer-managed mint/freeze)",
  },
  XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "S&P 500 xStock tokenized equity (issuer-managed mint/freeze)",
  },
  XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "Apple xStock tokenized equity (issuer-managed mint/freeze)",
  },
  Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "Coinbase xStock tokenized equity (issuer-managed mint/freeze)",
  },
  Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "Meta xStock tokenized equity (issuer-managed mint/freeze)",
  },
  Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "Amazon.com xStock tokenized equity (issuer-managed mint/freeze)",
  },
  XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "Alphabet xStock tokenized equity (issuer-managed mint/freeze)",
  },
  XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "Microsoft xStock tokenized equity (issuer-managed mint/freeze)",
  },
  XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "MicroStrategy xStock tokenized equity (issuer-managed mint/freeze)",
  },
  Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ: {
    assetClass: "tokenized_equity",
    cohortTag: "tokenized_equity",
    expectedManagedAuthority: true,
    issuerNote: "Nasdaq xStock tokenized equity (issuer-managed mint/freeze)",
  },
};

export const KNOWN_PROTOCOL_SOLANA_MINTS: Record<string, string> = {
  METvsvVRapdj9cFLzq4Tr43xK4tAjQfwX76z3n6mWQL:
    "Meteora protocol token (CEX & MM-traded)",
  CLoUDKc4Ane7HeQcPpE3YHnznRxhMimJ4MyaUqyHFzAu:
    "Sanctum protocol token (CEX & MM-traded)",
  BPxxfRCXkUVhig4HS1Lh7kZqV6SPJhzfEk4x6fVBjPCy:
    "Backpack ecosystem token (CEX & MM-traded)",
  CARDSccUMFKoPRZxt5vt3ksUbxEFEcnZ3H2pd3dKxYjp:
    "Collector Crypt ecosystem token (MM & CLMM-traded)",
  G7vQWurMkMMm2dU3iZpXYFTHT9Biio4F4gZCrwFpKNwG:
    "Moonbirds ecosystem token (MM & CLMM-traded)",
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN:
    "Jupiter protocol token (CEX & MM-traded)",
  "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R":
    "Raydium protocol token (CEX & MM-traded)",
  orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE:
    "Orca protocol token (CEX & MM-traded)",
  jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL:
    "Jito protocol token (CEX & MM-traded)",
  HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3:
    "Pyth protocol token (CEX & MM-traded)",
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So:
    "Marinade staked SOL (CEX & MM-traded)",
  J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn:
    "Jito staked SOL (CEX & MM-traded)",
  rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof:
    "Render protocol token (CEX & MM-traded)",
  hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux:
    "Helium protocol token (CEX & MM-traded)",
  jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v:
    "Jupiter Staked SOL (LST & MM-traded)",
};

export interface CanonicalMintRef {
  mint: string;
  symbol: string;
  name: string;
  label: string;
}

const CANONICAL_EXACT_TICKER_MINTS: Record<string, CanonicalMintRef[]> = {
  HYPE: [{ mint: "98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g", symbol: "HYPE", name: "HYPE (Wormhole Bridged)", label: "Verified Major" }],
  CBBTC: [{ mint: "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij", symbol: "cbBTC", name: "Coinbase Wrapped BTC", label: "Verified Major" }],
  WETH: [{ mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", symbol: "WETH", name: "Wrapped Ether (Wormhole)", label: "Verified Major" }],
  WBTC: [{ mint: "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh", symbol: "WBTC", name: "Wrapped BTC (Portal)", label: "Verified Major" }],
  WSOL: [{ mint: "So11111111111111111111111111111111111111112", symbol: "SOL", name: "Wrapped SOL", label: "Verified Major" }],
  USDC: [{ mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", name: "USD Coin", label: "Verified Stable" }],
  USDT: [{ mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", symbol: "USDT", name: "USDT", label: "Verified Stable" }],
  PYUSD: [{ mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", symbol: "PYUSD", name: "PayPal USD", label: "Verified Stable" }],
  USD1: [{ mint: "USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB", symbol: "USD1", name: "World Liberty Financial USD", label: "Verified Stable" }],
  CASH: [{ mint: "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH", symbol: "CASH", name: "CASH", label: "Verified Stable" }],
  USDS: [{ mint: "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", symbol: "USDS", name: "USDS", label: "Verified Stable" }],
  USDG: [{ mint: "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH", symbol: "USDG", name: "Global Dollar", label: "Verified Stable" }],
  JUPUSD: [{ mint: "JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD", symbol: "JupUSD", name: "Jupiter USD", label: "Verified Stable" }],
  SPCXX: [{ mint: "Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8", symbol: "SPCXx", name: "SpaceX xStock", label: "Verified Equity" }],
  CRCLX: [{ mint: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1", symbol: "CRCLx", name: "Circle xStock", label: "Verified Equity" }],
  ANT: [{ mint: "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe", symbol: "ANT", name: "Anthropic - Backpack Securities", label: "Verified Equity" }],
  NVDAX: [{ mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", symbol: "NVDAx", name: "NVIDIA xStock", label: "Verified Equity" }],
  TSLAX: [{ mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", symbol: "TSLAx", name: "Tesla xStock", label: "Verified Equity" }],
  SPYX: [{ mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", symbol: "SPYx", name: "S&P 500 xStock", label: "Verified Equity" }],
  AAPLX: [{ mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", symbol: "AAPLx", name: "Apple xStock", label: "Verified Equity" }],
  COINX: [{ mint: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu", symbol: "COINx", name: "Coinbase xStock", label: "Verified Equity" }],
  METAX: [{ mint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu", symbol: "METAx", name: "Meta xStock", label: "Verified Equity" }],
  AMZNX: [{ mint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg", symbol: "AMZNx", name: "Amazon.com xStock", label: "Verified Equity" }],
  GOOGLX: [{ mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN", symbol: "GOOGLx", name: "Alphabet xStock", label: "Verified Equity" }],
  MSFTX: [{ mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX", symbol: "MSFTx", name: "Microsoft xStock", label: "Verified Equity" }],
  MSTRX: [{ mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ", symbol: "MSTRx", name: "MicroStrategy xStock", label: "Verified Equity" }],
  QQQX: [{ mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", symbol: "QQQx", name: "Nasdaq xStock", label: "Verified Equity" }],
  MET: [{ mint: "METvsvVRapdj9cFLzq4Tr43xK4tAjQfwX76z3n6mWQL", symbol: "MET", name: "Meteora", label: "Verified Protocol" }],
  CLOUD: [{ mint: "CLoUDKc4Ane7HeQcPpE3YHnznRxhMimJ4MyaUqyHFzAu", symbol: "CLOUD", name: "Cloud", label: "Verified Protocol" }],
  BP: [{ mint: "BPxxfRCXkUVhig4HS1Lh7kZqV6SPJhzfEk4x6fVBjPCy", symbol: "BP", name: "Backpack", label: "Verified Protocol" }],
  CARDS: [{ mint: "CARDSccUMFKoPRZxt5vt3ksUbxEFEcnZ3H2pd3dKxYjp", symbol: "CARDS", name: "Collector Crypt", label: "Verified Protocol" }],
  BIRB: [{ mint: "G7vQWurMkMMm2dU3iZpXYFTHT9Biio4F4gZCrwFpKNwG", symbol: "BIRB", name: "Moonbirds", label: "Verified Protocol" }],
  JUP: [{ mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", symbol: "JUP", name: "Jupiter", label: "Verified Protocol" }],
  RAY: [{ mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", symbol: "RAY", name: "Raydium", label: "Verified Protocol" }],
  ORCA: [{ mint: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE", symbol: "ORCA", name: "Orca", label: "Verified Protocol" }],
  JTO: [{ mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", symbol: "JTO", name: "Jito", label: "Verified Protocol" }],
  PYTH: [{ mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", symbol: "PYTH", name: "Pyth Network", label: "Verified Protocol" }],
  MSOL: [{ mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", symbol: "mSOL", name: "Marinade staked SOL", label: "Verified Protocol" }],
  JITOSOL: [{ mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", symbol: "JitoSOL", name: "Jito Staked SOL", label: "Verified Protocol" }],
  JUPSOL: [{ mint: "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v", symbol: "JupSOL", name: "Jupiter Staked SOL", label: "Verified Protocol" }],
  RENDER: [{ mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", symbol: "RENDER", name: "Render Token", label: "Verified Protocol" }],
  HNT: [{ mint: "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux", symbol: "HNT", name: "Helium", label: "Verified Protocol" }],
};

export const CANONICAL_VERIFIED_MINTS_BY_QUERY: Record<string, CanonicalMintRef[]> = {
  ...CANONICAL_EXACT_TICKER_MINTS,
  ETH: CANONICAL_EXACT_TICKER_MINTS.WETH,
  BTC: [
    ...CANONICAL_EXACT_TICKER_MINTS.CBBTC,
    ...CANONICAL_EXACT_TICKER_MINTS.WBTC,
  ],
  SOL: CANONICAL_EXACT_TICKER_MINTS.WSOL,
  HYPERLIQUID: CANONICAL_EXACT_TICKER_MINTS.HYPE,
  JUPITER: [
    ...CANONICAL_EXACT_TICKER_MINTS.JUP,
    ...CANONICAL_EXACT_TICKER_MINTS.JUPUSD,
    ...CANONICAL_EXACT_TICKER_MINTS.JUPSOL,
  ],
  METEORA: CANONICAL_EXACT_TICKER_MINTS.MET,
  SANCTUM: CANONICAL_EXACT_TICKER_MINTS.CLOUD,
  ANTHROPIC: CANONICAL_EXACT_TICKER_MINTS.ANT,
  NVDA: CANONICAL_EXACT_TICKER_MINTS.NVDAX,
  NVIDIA: CANONICAL_EXACT_TICKER_MINTS.NVDAX,
  TSLA: CANONICAL_EXACT_TICKER_MINTS.TSLAX,
  TESLA: CANONICAL_EXACT_TICKER_MINTS.TSLAX,
  SPY: CANONICAL_EXACT_TICKER_MINTS.SPYX,
  AAPL: CANONICAL_EXACT_TICKER_MINTS.AAPLX,
  APPLE: CANONICAL_EXACT_TICKER_MINTS.AAPLX,
  COINBASE: CANONICAL_EXACT_TICKER_MINTS.COINX,
  META: CANONICAL_EXACT_TICKER_MINTS.METAX,
  AMZN: CANONICAL_EXACT_TICKER_MINTS.AMZNX,
  AMAZON: CANONICAL_EXACT_TICKER_MINTS.AMZNX,
  GOOGL: CANONICAL_EXACT_TICKER_MINTS.GOOGLX,
  GOOGLE: CANONICAL_EXACT_TICKER_MINTS.GOOGLX,
  MSFT: CANONICAL_EXACT_TICKER_MINTS.MSFTX,
  MICROSOFT: CANONICAL_EXACT_TICKER_MINTS.MSFTX,
  MSTR: CANONICAL_EXACT_TICKER_MINTS.MSTRX,
  QQQ: CANONICAL_EXACT_TICKER_MINTS.QQQX,
  SPACEX: CANONICAL_EXACT_TICKER_MINTS.SPCXX,
  CIRCLE: CANONICAL_EXACT_TICKER_MINTS.CRCLX,
};

export const RWA_ID_BY_SOLANA_MINT: Record<string, string> = {
  Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh: "nvidia",
  XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB: "tesla",
  XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp: "apple",
  XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX: "microsoft",
  Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg: "amazon",
  XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN: "alphabet-class-a",
  Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu: "meta-platforms",
  XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W: "spdr-s-p-500-etf-trust",
  Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ: "invesco-qqq-etf",
  Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu: "coinbase",
  XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1: "circle-internet-group",
  XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ: "microstrategy",
  Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8: "spacex",
  ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe: "anthropic",
};

/**
 * Summarizes CoinGecko `/rwas/{id}` cross-issuer tokenized market & perps context
 * against the audited Solana spot price. Returns null if upstream lacked usable data.
 */
export function buildRwaBenchmarkSummary(
  rwa: RwaAssetResponse | null | undefined,
  solanaSpotPriceUsd: number | null | undefined,
  scaledUiAmountMultiplier?: number | null
): RwaBenchmarkSummary | null {
  if (!rwa || !rwa.id) return null;

  const tmd = rwa.tokenized_market_data;
  const pmd = rwa.perps_market_data;
  const rawTokenPrice = tmd?.current_price;
  const tokenizedPriceUsd =
    typeof rawTokenPrice === "number" &&
    Number.isFinite(rawTokenPrice) &&
    rawTokenPrice > 0
      ? rawTokenPrice
      : null;
  const validSolPrice =
    typeof solanaSpotPriceUsd === "number" &&
    Number.isFinite(solanaSpotPriceUsd) &&
    solanaSpotPriceUsd > 0
      ? solanaSpotPriceUsd
      : null;

  const validMultiplier =
    typeof scaledUiAmountMultiplier === "number" &&
    Number.isFinite(scaledUiAmountMultiplier) &&
    scaledUiAmountMultiplier > 0 &&
    Math.abs(scaledUiAmountMultiplier - 1) > 1e-6
      ? scaledUiAmountMultiplier
      : null;

  const adjustedSolanaPriceUsd =
    validSolPrice !== null && validMultiplier !== null
      ? validSolPrice / validMultiplier
      : validSolPrice;

  const calcPctGap = (spot: number | null): number | null => {
    if (tokenizedPriceUsd === null || spot === null) return null;
    const pct =
      Math.round(((spot - tokenizedPriceUsd) / tokenizedPriceUsd) * 10_000) /
      100;
    return Object.is(pct, -0) ? 0 : pct;
  };

  const rawPremiumVsGlobalPct = calcPctGap(validSolPrice);
  const premiumVsGlobalPct = calcPctGap(adjustedSolanaPriceUsd);

  const tokens = Array.isArray(rwa.tokens) ? rwa.tokens : [];
  const issuerSet = new Set<string>();
  for (const t of tokens) {
    const rawIssuer = t?.issuer_details?.name?.trim();
    if (rawIssuer) {
      issuerSet.add(sanitizeDisplayText(rawIssuer, "", 40));
    }
  }
  const topIssuers = Array.from(issuerSet).slice(0, 6);

  const validNum = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;

  const tokenizedVolume24hUsd = validNum(tmd?.total_volume);
  const tokenizedMarketCapUsd = validNum(tmd?.market_cap);
  const perpsVolume24hUsd = validNum(pmd?.volume_24h);
  const perpsOpenInterestUsd = validNum(pmd?.open_interest_24h);

  if (
    tokenizedPriceUsd === null &&
    tokenizedVolume24hUsd === null &&
    perpsVolume24hUsd === null &&
    tokens.length === 0
  ) {
    return null;
  }

  return {
    rwaId: rwa.id,
    rwaName: sanitizeDisplayText(rwa.name, rwa.id, 60),
    rwaSymbol: sanitizeDisplayText((rwa.symbol || "").toUpperCase(), "", 20),
    assetType: sanitizeDisplayText(rwa.asset_type, "stock", 24),
    tokenizedPriceUsd,
    solanaSpotPriceUsd: validSolPrice,
    ...(validMultiplier !== null
      ? {
          adjustedSolanaPriceUsd,
          scaledUiAmountMultiplier: validMultiplier,
          rawPremiumVsGlobalPct,
        }
      : {}),
    premiumVsGlobalPct,
    tokenizedVolume24hUsd,
    tokenizedMarketCapUsd,
    perpsVolume24hUsd,
    perpsOpenInterestUsd,
    issuerCount: issuerSet.size > 0 ? issuerSet.size : tokens.length,
    tokenListingsCount: tokens.length,
    topIssuers,
    lastUpdated: tmd?.last_updated ?? rwa.last_updated ?? null,
  };
}

export function getVerifiedAssetLabel(tokenAddress: string): string | null {
  const managed = KNOWN_MANAGED_SOLANA_MINTS[tokenAddress];
  if (managed) {
    if (managed.assetClass === "stablecoin") return "Verified Stable";
    if (managed.assetClass === "tokenized_equity") return "Verified Equity";
    return "Verified Major";
  }
  if (KNOWN_PROTOCOL_SOLANA_MINTS[tokenAddress]) {
    return "Verified Protocol";
  }
  return null;
}

export function classifyTokenAssetProfile(
  tokenAddress: string
): TokenAssetProfile {
  const managed = KNOWN_MANAGED_SOLANA_MINTS[tokenAddress];
  if (managed) {
    return {
      ...managed,
      isArbDominatedPoolClass: true,
    };
  }
  const protocolNote = KNOWN_PROTOCOL_SOLANA_MINTS[tokenAddress];
  if (protocolNote) {
    return {
      assetClass: "protocol_alt",
      cohortTag: "protocol_alt",
      expectedManagedAuthority: false,
      isArbDominatedPoolClass: true,
      issuerNote: protocolNote,
    };
  }
  return {
    assetClass: "unclassified",
    cohortTag: "memecoin",
    expectedManagedAuthority: false,
    isArbDominatedPoolClass: false,
    issuerNote: null,
  };
}

export interface KnownOperatorInfo {
  label: string;
  kind: "app_relayer" | "repeat_bot";
  canUnmaskRelayer: boolean;
  poolCount?: number;
  totalSwaps?: number;
}

export const KNOWN_SOLANA_RELAYERS: Record<string, KnownOperatorInfo> = {
  AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51: {
    label: "FOMO App Relayer Co-Signer",
    kind: "app_relayer",
    canUnmaskRelayer: true,
    poolCount: 10,
    totalSwaps: 7_262_685,
  },
};

export const KNOWN_AUTOMATED_BOTS: Record<string, KnownOperatorInfo> = {
  GgbCFRHHAPv5i1fqt1D1buf8FPNA31oKrkZvXDyZymsT: {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 19_178,
  },
  "2NVzrXBBLYeSYdSqvDR71KkMBAtkArp1cMbVBj7FjJ85": {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 282_963,
  },
  AY8hKzMQva6otqqDU7DZVF2rFLK7VHt9NRKq9kY2Hwvr: {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 6_429,
  },
  "3H9LVHarjBoZ2YPEsgFbVD1zuERCGwfp4AeyHoHsFSEC": {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 3_077,
  },
  "81cyWDnEL5PoSEkdeHcbEwBvgCPTs3Lq4RXtrTC2FpS4": {
    label: "Burst-Cadence Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 2_746,
  },
  "3JansGYQpHfPTVi4Q4b26pfH7zyj6S8ZbT2K1puXPsyj": {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 4_528,
  },
  DNLFULTWBTkpfwpXZeMA7ckMbQntHuLqxZq6RH6xnaji: {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 2_630,
  },
  "257NW6dpsweSLuWuCzn2NhYmwRKkZ152me9h7hxZwqJr": {
    label: "Burst-Cadence Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 1_092,
  },
  "7Di42mhPAkuWpWV9Wpu1C5GNMYVftzYcJiw9eArmxgH3": {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 2_470,
  },
  "2aKJam4z1fNcdTY4JCQoFAZ4As5kUMJCWxhesujozBqs": {
    label: "Burst-Cadence Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 1_076,
  },
  EqiFgyNw6kgrmYstWyrP8VjKhka7XEmKTZzHSmwpr1Zb: {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 25_275,
  },
  VJSDW6S74YXR4rRR9P4xwhMvLZJQMhrUb8XMFirUsy1: {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 43_863,
  },
  AuPp4YTMTyqxYXQnHc5KUc6pUuCSsHQpBJhgnD45yqrf: {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 7_738,
  },
  "6M8veUzgjRH9uEbKs8JFjLoAcTcZKfJ6WCWdUsahwp7F": {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 7_131,
  },
  DqpBbRozamFgjixAoQy6aUUh4ueZZcMnyfNRKagMofMM: {
    label: "Burst-Cadence Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 1_974,
  },
  GFEiwBRnFPcHj7XgV6izo8Qpx6KoqEp9LKHSqy4L8mRs: {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 2_279,
  },
  "6zLffsScmCYnKh78LtteTA53zCQ9WSrEuCMiHVzBU3LR": {
    label: "Burst-Cadence Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 2_674,
  },
  "9Mxii8yyhJreryi1PsGUSjBQ4ENtiAijdHeUHKTGWQp8": {
    label: "Burst-Cadence Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 198,
  },
  "4xbeoxDPTUeiaAvt5afxNtLHPYqUW7Xb3X4sK8sMvCqQ": {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 3_749,
  },
  ERjCjBRinnL5zGgURC2DneErtqzojV7oNHhqiGnHcXW1: {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 3_835,
  },
  "9SbpRzApy9ruStXLPXNsAqEHKrF3jPKLxSEyQ9monnsB": {
    label: "Burst-Cadence Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 338,
  },
  FHpcNSe6tb2n15bAdq4BkeYWGyZKFD7yLYrH92ng7wCT: {
    label: "Multi-Token Automated Bot",
    kind: "repeat_bot",
    canUnmaskRelayer: false,
    totalSwaps: 557_517,
  },
};

export type LatencyPresetSeconds = 10 | 30 | 60 | 180;
export type CandleResolutionStatus = "exact" | "carry_forward" | "missing";

export interface LatencyPresetSummary {
  delaySec: LatencyPresetSeconds;
  label: string;
  avgDragBps: number | null;
  medianDragBps?: number | null;
  medianDragPct?: number | null;
  dragPct: number | null;
  estimatedCostPer1000Usd: number | null;
  ohlcvMatchedCount: number;
  modeledCount: number;
  exactCandleCount?: number;
  carryForwardCount?: number;
  buyMedianDragBps?: number | null;
  buyMedianDragPct?: number | null;
  buyModeledCount?: number;
  sellMedianDragBps?: number | null;
  sellMedianDragPct?: number | null;
  sellModeledCount?: number;
}

export interface PoolFlowSummary {
  medianCandleVolumeUsd: number | null;
  minCandleVolumeUsd: number | null;
  sampleCount: number;
  excludesWalletTrade?: boolean;
  groupedByMinuteBucket?: boolean;
}

export type CopySizeCapacityStatus = "ok" | "tight" | "exceeds" | "unavailable";

export interface CopySizeCapacityAssessment {
  status: CopySizeCapacityStatus;
  shareOf1mVolPct: number | null;
  medianCandleVolumeUsd: number | null;
  headline: string;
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
  candleVolumeUsd?: number | null;
  matchMode: "ohlcv_1m" | "unmeasured" | "unpriced";
  delayedPriceBySec: Record<LatencyPresetSeconds, number | null>;
  dragBpsBySec: Record<LatencyPresetSeconds, number | null>;
  candleResolutionBySec?: Record<LatencyPresetSeconds, CandleResolutionStatus>;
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

export type SourceStatus =
  | "ok"
  | "missing"
  | "error"
  | "invalid_schema"
  | "skipped_budget";

export interface WalletSourceStatusInput {
  pnl?: SourceStatus;
  trades?: SourceStatus;
  transfers?: SourceStatus;
  balances?: SourceStatus;
  ohlcvRequested?: number;
  ohlcvRequestedPools?: string[];
  ohlcvErroredPools?: number;
  ohlcvSkippedBudget?: boolean;
}

export interface WalletCoverage {
  pnl: SourceStatus;
  trades: SourceStatus;
  transfers: SourceStatus;
  balances: SourceStatus;
  ohlcvRequested: number;
  ohlcvUsablePools: number;
  ohlcvErroredPools: number;
  ohlcvSkippedBudget: boolean;
  pricedTradeCount: number;
  ohlcvMatchedTradeCount: number;
  degraded: boolean;
  missingSources: string[];
}

export interface PreCopyCheckItem {
  status: PreBuyCheckStatus;
  headline: string;
  detail: string;
}

export interface WalletExTop1Summary {
  topTokenSymbol: string | null;
  topTokenAddress: string | null;
  topTokenPnlUsd: number | null;
  topTokenSharePct: number | null;
  realizedPnlExTop1Usd: number | null;
  isOneHitWonder: boolean;
  profitableTokenCount: number;
}

export interface WalletCadenceSummary {
  uniqueTxCount: number;
  spanHours: number | null;
  spanSeconds: number | null;
  estimatedTradesPerDay: number | null;
  totalLifetimeSwaps: number;
  hasBurst: boolean;
  buyTxCount?: number;
  sellTxCount?: number;
  pricedSellCount?: number;
  distinctTokenCount?: number;
  latestTradeAt?: string | null;
  isSmallRecentSample?: boolean;
  isExitUnverified?: boolean;
  isHighEntryDrag?: boolean;
}

export interface WalletAuditResult {
  walletAddress: string;
  fetchedAt?: string;
  copyabilityScore: number | null;
  verdictLabel: string;
  verdictTone: "green" | "amber" | "red" | "neutral";
  knownOperator: KnownOperatorInfo | null;
  coverage: WalletCoverage;
  flags: string[];
  scoreBreakdown: ScoreBreakdownItem[];
  exTop1: WalletExTop1Summary;
  cadence: WalletCadenceSummary;
  preCopyChecks: {
    humanVsBot: PreCopyCheckItem;
    skillVsOneHit: PreCopyCheckItem;
    cadenceAndFunding: PreCopyCheckItem;
    measuredDelay: PreCopyCheckItem;
  };
  lifetime: {
    realizedPnlUsd: number | null;
    unrealizedPnlUsd: number | null;
    totalTokens: number | null;
    winRatePct: number | null;
    closedTokenCount: number;
    topWinners: Array<{ symbol: string; address: string; realizedPnlUsd: number }>;
    topLosers: Array<{ symbol: string; address: string; realizedPnlUsd: number }>;
  };
  portfolio: {
    totalValueUsd: number | null;
    totalHoldings: number | null;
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
  poolFlow1m?: PoolFlowSummary;
  recentTradesCount: number;
  uniqueRecentTxCount: number;
  uniqueMeasuredTxCount: number;
  ohlcvMatchedTrades: number;
  unmeasuredTrades: number;
  modeledTrades: number;
  replays: TradeLatencyReplay[];
}

export const BENCHMARK_MINTS = new Set([
  "So11111111111111111111111111111111111111112", // Wrapped SOL
  "11111111111111111111111111111111", // Native SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

export const ALLOWED_IMAGE_HOSTS = new Set([
  "assets.coingecko.com",
  "coin-images.coingecko.com",
]);

const LATENCY_PRESETS: Array<{ delaySec: LatencyPresetSeconds; label: string }> = [
  { delaySec: 10, label: "+10s" },
  { delaySec: 30, label: "+30s" },
  { delaySec: 60, label: "+60s" },
  { delaySec: 180, label: "+3m" },
];
export const BASE_EXECUTION_FEE_BPS = 35;
const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]+$/;

export function parseNum(value: string | number | null | undefined): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value !== "string") {
    return 0;
  }
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : 0;
}

export function parseOptionalNum(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function sanitizeDisplayText(
  raw: unknown,
  fallback = "",
  maxLen = 40
): string {
  if (typeof raw !== "string") {
    return fallback;
  }
  const cleaned = raw
    .replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen)
    .trim();
  return cleaned || fallback;
}

export function formatTicker(symbol: unknown, fallback = "TOKEN"): string {
  const cleaned = sanitizeDisplayText(symbol, fallback, 20).replace(/^\$+/, "");
  return `$${cleaned || fallback}`;
}

export function isBase58String(
  value: unknown,
  minLen = 32,
  maxLen = 44
): value is string {
  if (typeof value !== "string") {
    return false;
  }
  return (
    value.length >= minLen &&
    value.length <= maxLen &&
    BASE58_REGEX.test(value)
  );
}

const SOL_DOMAIN_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.sol$/i;

export function isValidSolDomain(input: string): boolean {
  return SOL_DOMAIN_LABEL_RE.test(input.trim());
}

export function buildSolscanAccountUrl(address: unknown): string | null {
  if (!isBase58String(address, 32, 44)) {
    return null;
  }
  return `https://solscan.io/account/${encodeURIComponent(address)}`;
}

export function buildSolscanTxUrl(txHash: unknown): string | null {
  if (!isBase58String(txHash, 32, 100)) {
    return null;
  }
  return `https://solscan.io/tx/${encodeURIComponent(txHash)}`;
}

export function buildGmgnWalletUrl(address: unknown): string | null {
  if (!isBase58String(address, 32, 44)) {
    return null;
  }
  return `https://gmgn.ai/sol/address/${encodeURIComponent(address)}`;
}

export function buildGmgnTokenUrl(mintAddress: unknown): string | null {
  if (!isBase58String(mintAddress, 32, 44)) {
    return null;
  }
  return `https://gmgn.ai/sol/token/${encodeURIComponent(mintAddress)}`;
}

export function sanitizeImageUrl(rawUrl: unknown): string | null {
  if (!rawUrl || typeof rawUrl !== "string") {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    if (!ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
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

export function formatCompactUsd(
  amount: number | null | undefined,
  signed = false
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "N/A";
  }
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
    const decimals = Math.min(8, Math.max(5, 4 - Math.floor(Math.log10(price))));
    const formatted = price
      .toFixed(decimals)
      .replace(/(\.\d*?[1-9])0+$/, "$1")
      .replace(/\.0+$/, "");
    return `$${formatted}`;
  }
  if (price >= 0.00000001) {
    const decimals = Math.min(10, Math.max(8, 3 - Math.floor(Math.log10(price))));
    const fixed = price.toFixed(decimals).replace(/0+$/, "");
    return `$${fixed}`;
  }
  return `$${price.toExponential(3)}`;
}

export function classifyTopTrader(
  row: TopTraderRow,
  currentTokenPriceUsd: number,
  rank = 1
): ClassifiedTrader {
  const safeAddr = isBase58String(row?.address, 32, 44)
    ? row.address
    : sanitizeDisplayText(row?.address, "unknown", 44);
  const realizedPnlUsd = parseNum(row?.realized_pnl_usd);
  const unrealizedPnlUsd = parseNum(row?.unrealized_pnl_usd);
  const tokenBalance = parseNum(row?.token_balance);
  const avgBuyPriceUsd = Math.max(0, parseNum(row?.average_buy_price_usd));
  const avgSellPriceUsd = Math.max(0, parseNum(row?.average_sell_price_usd));
  const rawBuy = Number(row?.total_buy_count ?? 0);
  const rawSell = Number(row?.total_sell_count ?? 0);
  const buyCount = Number.isFinite(rawBuy) ? Math.max(0, Math.round(rawBuy)) : 0;
  const sellCount = Number.isFinite(rawSell)
    ? Math.max(0, Math.round(rawSell))
    : 0;
  const totalTrades = buyCount + sellCount;
  const boughtTokens = Math.max(0, parseNum(row?.total_buy_token_amount));
  const soldTokens = Math.max(0, parseNum(row?.total_sell_token_amount));
  const totalBuyUsd = Math.max(0, parseNum(row?.total_buy_usd));
  const totalSellUsd = Math.max(0, parseNum(row?.total_sell_usd));

  const soldToBoughtRatio: number | null =
    boughtTokens > 0 ? soldTokens / boughtTokens : soldTokens > 0 ? null : 0;

  const soldBelowAvgBuy =
    avgBuyPriceUsd > 0 && avgSellPriceUsd > 0 && avgSellPriceUsd < avgBuyPriceUsd;
  const realizedMultiple =
    avgBuyPriceUsd > 0 && avgSellPriceUsd > 0
      ? avgSellPriceUsd / avgBuyPriceUsd
      : null;

  // Always derive explorer link from validated address, never trust upstream URLs
  const explorerUrl = buildSolscanAccountUrl(safeAddr) ?? "";

  const base = {
    rank,
    address: safeAddr,
    explorerUrl,
    realizedPnlUsd,
    unrealizedPnlUsd,
    tokenBalance,
    onchainBalance: null as number | null,
    onchainHoldingUsd: null as number | null,
    holdingSource: "unavailable" as const,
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

  const knownRelayer = KNOWN_SOLANA_RELAYERS[safeAddr];
  if (knownRelayer) {
    return {
      ...base,
      category: "HFT_BOT",
      label: "App Relayer",
      severity: "red",
      copyable: false,
      reasons: [
        `${knownRelayer.label} co-signs orders for many app users across pools`,
        "Aggregates end-user order flow rather than a single human wallet",
      ],
    };
  }

  const knownBot = KNOWN_AUTOMATED_BOTS[safeAddr];
  if (knownBot) {
    return {
      ...base,
      category: "HFT_BOT",
      label: "Automated Bot",
      severity: "red",
      copyable: false,
      reasons: [
        `${knownBot.label} (${(knownBot.totalSwaps ?? totalTrades).toLocaleString("en-US")} swaps across Solana pools)`,
      ],
    };
  }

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
      label: "Zero-DEX-Buy Seller",
      severity: "amber",
      copyable: false,
      reasons: [
        "0 DEX buys recorded while selling tokens directly into pool liquidity",
        "Supply may stem from wallet transfers, bonding-curve mints, or pre-DEX allocations",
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
    .filter(
      (h) =>
        Boolean(h && typeof h === "object") &&
        (h.label ?? "").trim().toUpperCase() !== "LP"
    )
    .slice(0, 10);
  const sum = nonLp.reduce((acc, h) => acc + Math.max(0, parseNum(h.percentage)), 0);
  return Math.round(sum * 100) / 100;
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function analyzePoolTradesForMakerBot(
  poolTrades: PoolTradesResponse | null | undefined
): TokenPreBuyChecks["makerBot"] {
  if (!poolTrades || !Array.isArray(poolTrades.data)) {
    return {
      status: "unavailable",
      headline: "Recent buy flow unavailable",
      detail:
        "Live pool trade tape (last 300 swaps) was not loaded for this token.",
      sampleTrades: 0,
      buyCount: 0,
      sellCount: 0,
      anomalousCount: 0,
      medianBuyUsd: null,
      microBuyPct: null,
      uniqueBuyers: 0,
    };
  }

  let anomalousCount = 0;
  let sellCount = 0;
  const buyVolumesUsd: number[] = [];
  const uniqueBuyersSet = new Set<string>();

  for (const item of poolTrades.data) {
    const a = item?.attributes;
    if (!a) continue;
    if (a.is_anomalous) {
      anomalousCount += 1;
      continue;
    }
    if (a.kind === "sell") {
      sellCount += 1;
      continue;
    }
    if (a.kind === "buy") {
      const vol = parseOptionalNum(a.volume_in_usd);
      if (vol !== null && vol > 0) {
        buyVolumesUsd.push(vol);
      }
      if (typeof a.tx_from_address === "string" && a.tx_from_address.trim()) {
        uniqueBuyersSet.add(a.tx_from_address.trim());
      }
    }
  }

  const buyCount = buyVolumesUsd.length;
  const sampleTrades = buyCount + sellCount;
  const medianBuyUsd = computeMedian(buyVolumesUsd);
  const microBuys = buyVolumesUsd.filter((v) => v < 15).length;
  const microBuyPct =
    buyCount > 0 ? Math.round((microBuys / buyCount) * 1000) / 10 : null;
  const uniqueBuyers = uniqueBuyersSet.size;

  if (buyCount < 5 || medianBuyUsd === null || microBuyPct === null) {
    return {
      status: "unavailable",
      headline: `Too few recent buys (${buyCount} swaps)`,
      detail: `Only ${buyCount} non-anomalous buys in the last 300 pool swaps — cannot judge organic vs maker-bot size yet.`,
      sampleTrades,
      buyCount,
      sellCount,
      anomalousCount,
      medianBuyUsd,
      microBuyPct,
      uniqueBuyers,
    };
  }

  const medianLabel = formatCompactUsd(medianBuyUsd);
  const buysPerWallet = uniqueBuyers > 0 ? buyCount / uniqueBuyers : buyCount;
  const uniqueBuyerRatio = buyCount > 0 ? uniqueBuyers / buyCount : 0;

  if (
    buyCount >= 10 &&
    ((microBuyPct >= 60 && buysPerWallet >= 2.5) ||
      (microBuyPct >= 80 && medianBuyUsd < 10) ||
      (buyCount >= 25 &&
        uniqueBuyerRatio <= 0.18 &&
        (microBuyPct >= 30 || medianBuyUsd < 20)))
  ) {
    return {
      status: "fail",
      headline:
        buyCount >= 25 && uniqueBuyerRatio <= 0.18 && microBuyPct < 60
          ? `Concentrated maker buyers: ${buyCount} buys from ${uniqueBuyers} wallets`
          : `Maker-bot warning: ${microBuyPct.toFixed(0)}% tiny buys (<$15)`,
      detail: `Across ${buyCount} recent buys (${uniqueBuyers} unique wallets, ${buysPerWallet.toFixed(1)} buys/wallet), median buy size is ${medianLabel} (${microBuyPct.toFixed(0)}% under $15).`,
      sampleTrades,
      buyCount,
      sellCount,
      anomalousCount,
      medianBuyUsd,
      microBuyPct,
      uniqueBuyers,
    };
  }

  if (
    microBuyPct >= 50 ||
    medianBuyUsd < 15 ||
    (buyCount >= 20 && buysPerWallet >= 3.0) ||
    (buyCount >= 25 && uniqueBuyerRatio <= 0.18)
  ) {
    return {
      status: "warn",
      headline:
        (buyCount >= 20 && buysPerWallet >= 3.0 && microBuyPct < 50) ||
        (buyCount >= 25 && uniqueBuyerRatio <= 0.18 && microBuyPct < 30)
          ? `Repeated buyer wallets: ${buyCount} buys / ${uniqueBuyers} wallets (median ${medianLabel})`
          : `Small buy sizes: ${microBuyPct.toFixed(0)}% under $15 (${uniqueBuyers} wallets)`,
      detail: `${microBuyPct.toFixed(0)}% of ${buyCount} recent buys are under $15 across ${uniqueBuyers} unique buyer wallets (median ${medianLabel}, ${buysPerWallet.toFixed(1)} buys/wallet).`,
      sampleTrades,
      buyCount,
      sellCount,
      anomalousCount,
      medianBuyUsd,
      microBuyPct,
      uniqueBuyers,
    };
  }

  return {
    status: "pass",
    headline: `No micro-buy concentration (median ${medianLabel})`,
    detail: `Across ${buyCount} recent buys (${uniqueBuyers} unique wallets), ${microBuyPct.toFixed(0)}% are under $15.`,
    sampleTrades,
    buyCount,
    sellCount,
    anomalousCount,
    medianBuyUsd,
    microBuyPct,
    uniqueBuyers,
  };
}

export function analyzeCopycatClones(params: {
  tokenAddress: string;
  symbol: string;
  poolReserveUsd: number;
  totalLiquidityUsd?: number | null;
  volume24hUsd?: number | null;
  holderCount?: number | null;
  gtVerified?: boolean;
  marketCapUsd?: number | null;
  fdvUsd: number | null;
  gtScore?: number | null;
  primaryPoolCreatedAt?: string | null;
  coingeckoCoinId?: string | null;
  mintAuthority: string;
  freezeAuthority: string;
  referenceNowMs?: number | null;
  assetProfile?: TokenAssetProfile;
  searchPools:
    | {
        data?: MegafilterPoolItem[];
      }
    | null
    | undefined;
}): TokenPreBuyChecks["cloneAndLiquidity"] {
  const assetProfile =
    params.assetProfile ?? classifyTokenAssetProfile(params.tokenAddress);
  const ticker = formatTicker(params.symbol);
  const effectiveLiquidityUsd = Math.max(
    params.poolReserveUsd,
    params.totalLiquidityUsd ?? 0
  );
  const valuationUsd =
    params.marketCapUsd !== null &&
    params.marketCapUsd !== undefined &&
    params.marketCapUsd > 0
      ? params.marketCapUsd
      : params.fdvUsd;
  const valuationLabel =
    params.marketCapUsd !== null &&
    params.marketCapUsd !== undefined &&
    params.marketCapUsd > 0
      ? "MCap"
      : "FDV";
  const fdvToLiquidityRatio =
    valuationUsd !== null && valuationUsd > 0 && effectiveLiquidityUsd > 0
      ? Math.round((valuationUsd / effectiveLiquidityUsd) * 10) / 10
      : null;

  const normSymbol = params.symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const cloneMints = new Set<string>();
  let matchingPoolsCount = 0;
  let largestOtherReserveUsd: number | null = null;
  let largestOtherTokenAddress: string | null = null;
  let largestOtherPoolCreatedAtMs: number | null = null;

  if (params.searchPools && Array.isArray(params.searchPools.data) && normSymbol) {
    for (const pool of params.searchPools.data) {
      const baseId = pool?.relationships?.base_token?.data?.id ?? "";
      if (!baseId.startsWith("solana_")) continue;
      const baseAddr = baseId.replace(/^solana_/, "");
      if (!baseAddr) continue;

      const rawName = String(pool?.attributes?.name ?? "");
      const poolBaseSym = rawName
        .split("/")[0]
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
      if (poolBaseSym && poolBaseSym !== normSymbol) continue;

      matchingPoolsCount += 1;
      if (baseAddr !== params.tokenAddress) {
        cloneMints.add(baseAddr);
        const reserve = Math.max(0, parseNum(pool?.attributes?.reserve_in_usd));
        const h24Vol = parseOptionalNum(pool?.attributes?.volume_usd?.h24);
        // Ignore single-sided spoof LPs whose 24h volume is < 1% of stated reserve
        const isActiveCompetingPool =
          h24Vol === null || (h24Vol >= 25_000 && h24Vol >= reserve * 0.01);
        if (
          isActiveCompetingPool &&
          (largestOtherReserveUsd === null || reserve > largestOtherReserveUsd)
        ) {
          largestOtherReserveUsd = reserve;
          largestOtherTokenAddress = baseAddr;
          const createdMs = Date.parse(pool?.attributes?.pool_created_at ?? "");
          largestOtherPoolCreatedAtMs = Number.isFinite(createdMs)
            ? createdMs
            : null;
        }
      }
    }
  }

  const isZeroLiquidity = effectiveLiquidityUsd <= 0;
  const isThinTurnoverSpoof =
    effectiveLiquidityUsd >= 1_000_000 &&
    typeof params.volume24hUsd === "number" &&
    Number.isFinite(params.volume24hUsd) &&
    params.volume24hUsd < effectiveLiquidityUsd * 0.01 &&
    !assetProfile.expectedManagedAuthority &&
    (!params.gtVerified || effectiveLiquidityUsd >= 25_000_000);
  const isSparseHolderValuationSpoof =
    !params.gtVerified &&
    typeof params.holderCount === "number" &&
    params.holderCount > 0 &&
    params.holderCount < 100 &&
    valuationUsd !== null &&
    valuationUsd > 100_000_000;
  const isSelfSpoofedLp = isThinTurnoverSpoof || isSparseHolderValuationSpoof;

  const canonicalMintsForTicker = normSymbol
    ? CANONICAL_EXACT_TICKER_MINTS[normSymbol]
    : undefined;
  const canonicalMismatchMint =
    canonicalMintsForTicker &&
    canonicalMintsForTicker.length > 0 &&
    !canonicalMintsForTicker.some((c) => c.mint === params.tokenAddress)
      ? canonicalMintsForTicker[0].mint
      : null;

  const otherCloneMintsCount = cloneMints.size;
  const searchAvailable = Boolean(
    params.searchPools && Array.isArray(params.searchPools.data)
  );
  const isLargestLiquidityPool = searchAvailable
    ? effectiveLiquidityUsd > 0 &&
      !isSelfSpoofedLp &&
      !canonicalMismatchMint &&
      (largestOtherReserveUsd === null ||
        effectiveLiquidityUsd >= largestOtherReserveUsd)
    : null;

  const hasMutableAuth =
    params.mintAuthority.toLowerCase() === "yes" ||
    params.freezeAuthority.toLowerCase() === "yes";
  const hasUnexpectedMutableAuth =
    hasMutableAuth && !assetProfile.expectedManagedAuthority;
  const hasExpectedManagedAuth =
    hasMutableAuth && assetProfile.expectedManagedAuthority;
  const hasUnknownAuth =
    params.mintAuthority.toLowerCase() === "unknown" ||
    params.freezeAuthority.toLowerCase() === "unknown";

  const nowMs =
    typeof params.referenceNowMs === "number" &&
    Number.isFinite(params.referenceNowMs)
      ? params.referenceNowMs
      : Date.now();
  const currentCreatedMs = params.primaryPoolCreatedAt
    ? Date.parse(params.primaryPoolCreatedAt)
    : NaN;
  const currentPoolAgeDays = Number.isFinite(currentCreatedMs)
    ? Math.max(0, (nowMs - currentCreatedMs) / 86_400_000)
    : null;
  const competingPoolAgeHours =
    largestOtherPoolCreatedAtMs !== null
      ? Math.max(0, (nowMs - largestOtherPoolCreatedAtMs) / 3_600_000)
      : null;

  const hasLargerCompetingPool =
    largestOtherReserveUsd !== null &&
    effectiveLiquidityUsd > 0 &&
    largestOtherReserveUsd > effectiveLiquidityUsd;
  const hasMuchLargerCompetingPool =
    largestOtherReserveUsd !== null &&
    effectiveLiquidityUsd > 0 &&
    largestOtherReserveUsd > effectiveLiquidityUsd * 1.5;

  const isEstablishedMint = Boolean(
    (params.coingeckoCoinId && params.coingeckoCoinId.trim()) ||
      (currentPoolAgeDays !== null &&
        currentPoolAgeDays >= 7 &&
        competingPoolAgeHours !== null &&
        competingPoolAgeHours < 48)
  );

  const cloneFail = hasMuchLargerCompetingPool && !isEstablishedMint;
  const cloneWarnNewerLp = hasMuchLargerCompetingPool && isEstablishedMint;

  const gtScore = params.gtScore ?? null;
  const isLowGtFail = gtScore !== null && gtScore < 15;
  const isLowGtWarn = gtScore !== null && gtScore < 35 && !isLowGtFail;

  const isThinAbsoluteLp =
    effectiveLiquidityUsd > 0 && effectiveLiquidityUsd < 25_000;
  const isStretchedLiquidityFail =
    isThinAbsoluteLp ||
    (effectiveLiquidityUsd < 500_000 &&
      fdvToLiquidityRatio !== null &&
      fdvToLiquidityRatio > 100);
  const isStretchedLiquidityWarn =
    !isStretchedLiquidityFail &&
    effectiveLiquidityUsd < 1_000_000 &&
      fdvToLiquidityRatio !== null &&
      fdvToLiquidityRatio > 40;

  if (
    hasUnexpectedMutableAuth ||
    Boolean(canonicalMismatchMint) ||
    isSelfSpoofedLp ||
    cloneFail ||
    isStretchedLiquidityFail ||
    isZeroLiquidity ||
    isLowGtFail
  ) {
    const reasons: string[] = [];
    if (hasUnexpectedMutableAuth) {
      reasons.push("mint or freeze authority is still active");
    }
    if (canonicalMismatchMint) {
      reasons.push(
        `this mint is not the canonical verified ${ticker} Solana contract; compare against the verified mint`
      );
    }
    if (isSelfSpoofedLp) {
      reasons.push(
        isThinTurnoverSpoof
          ? `skewed/single-sided LP suspected (${formatCompactUsd(effectiveLiquidityUsd)} LP vs ${formatCompactUsd(params.volume24hUsd)} 24h vol)`
          : `${params.holderCount} holders on ${formatCompactUsd(valuationUsd)} valuation without verification`
      );
    }
    if (isZeroLiquidity) {
      reasons.push("primary pool liquidity is $0; cannot verify market depth");
    }
    if (cloneFail && largestOtherReserveUsd !== null) {
      reasons.push(
        `another ${ticker} mint has ${formatCompactUsd(largestOtherReserveUsd)} LP vs ${formatCompactUsd(effectiveLiquidityUsd)} here`
      );
    }
    if (isStretchedLiquidityFail) {
      reasons.push(
        isThinAbsoluteLp
          ? `thin total liquidity (${formatCompactUsd(effectiveLiquidityUsd)})`
          : `${valuationLabel} / Total LP is stretched (${fdvToLiquidityRatio}x)`
      );
    }
    if (isLowGtFail) {
      reasons.push(`low GeckoTerminal trust score (GT ${gtScore})`);
    }
    return {
      status: "fail",
      headline: hasUnexpectedMutableAuth
        ? "Contract authority risk (mint/freeze active)"
        : canonicalMismatchMint
          ? `Unverified ${ticker} clone (canonical mint differs)`
          : isSelfSpoofedLp
            ? `Spoofed / skewed LP detected (${formatCompactUsd(effectiveLiquidityUsd)} LP vs ${formatCompactUsd(params.volume24hUsd)} 24h vol)`
            : cloneFail
              ? `Possible clone: larger ${ticker} pool exists`
              : isZeroLiquidity
                ? "No verified pool liquidity ($0)"
                : isLowGtFail
                  ? `Very low trust score (GT ${gtScore})`
                  : "Thin liquidity relative to valuation",
      detail: `${reasons.join("; ")}.`,
      matchingPoolsCount,
      otherCloneMintsCount,
      isLargestLiquidityPool,
      largestOtherReserveUsd,
      largestOtherTokenAddress: canonicalMismatchMint ?? largestOtherTokenAddress,
      fdvToLiquidityRatio,
    };
  }

  if (
    hasExpectedManagedAuth ||
    !searchAvailable ||
    hasLargerCompetingPool ||
    otherCloneMintsCount >= 2 ||
    hasUnknownAuth ||
    isStretchedLiquidityWarn ||
    isLowGtWarn
  ) {
    const notes: string[] = [];
    if (hasExpectedManagedAuth) {
      notes.push(
        `${assetProfile.issuerNote ?? "Verified managed mint"}: active mint/freeze authority is expected for this canonical mint (always verify contract address)`
      );
    }
    if (!searchAvailable) {
      notes.push("live ticker clone search unavailable in this view");
    } else if (hasLargerCompetingPool && largestOtherReserveUsd !== null) {
      notes.push(
        cloneWarnNewerLp
          ? `newer competing ${ticker} pool has ${formatCompactUsd(largestOtherReserveUsd)} LP while this mint is established`
          : `another ${ticker} pool has larger LP (${formatCompactUsd(largestOtherReserveUsd)} vs ${formatCompactUsd(effectiveLiquidityUsd)})`
      );
    } else if (otherCloneMintsCount > 0) {
      notes.push(
        `${otherCloneMintsCount} other mint(s) share ${ticker}, but this pool holds larger liquidity (${formatCompactUsd(effectiveLiquidityUsd)})`
      );
    }
    if (isStretchedLiquidityWarn && fdvToLiquidityRatio !== null) {
      notes.push(`${valuationLabel} / Total LP = ${fdvToLiquidityRatio}x`);
    }
    if (isLowGtWarn && gtScore !== null) {
      notes.push(`GT Score ${gtScore}/100 (<35)`);
    }
    if (hasUnknownAuth) {
      notes.push("mint/freeze authority status unverified");
    }
    return {
      status: "warn",
      headline: hasExpectedManagedAuth
        ? `${assetProfile.assetClass === "tokenized_equity" ? "Issuer-Managed Equity Mint" : "Bridge / Issuer-Managed Mint"} · ${formatCompactUsd(effectiveLiquidityUsd)} LP`
        : cloneWarnNewerLp
          ? `Newer ${ticker} pool has larger LP: verify original mint`
          : hasLargerCompetingPool && largestOtherReserveUsd !== null
            ? `Competing ${ticker} pool has larger LP (${formatCompactUsd(largestOtherReserveUsd)} vs ${formatCompactUsd(effectiveLiquidityUsd)})`
            : otherCloneMintsCount >= 2 && isLargestLiquidityPool
              ? `${otherCloneMintsCount} other ${ticker} pools found (this LP leads)`
              : !searchAvailable
                ? "Liquidity & authority check partial"
                : isLowGtWarn
                  ? `Caution: low GT Score (${gtScore}/100)`
                  : "Verify liquidity depth & contract details",
      detail: notes.join(" · ") || "Verify contract address before buying.",
      matchingPoolsCount,
      otherCloneMintsCount,
      isLargestLiquidityPool,
      largestOtherReserveUsd,
      largestOtherTokenAddress,
      fdvToLiquidityRatio,
    };
  }

  return {
    status: "pass",
    headline:
      otherCloneMintsCount > 0
        ? `Main ${ticker} pool (${otherCloneMintsCount} smaller clone)`
        : `Clean authorities · ${formatCompactUsd(effectiveLiquidityUsd)} LP`,
    detail: `Mint & freeze authorities disabled${fdvToLiquidityRatio !== null ? ` · ${valuationLabel}/Total LP ${fdvToLiquidityRatio}x` : ""}${gtScore !== null ? ` · GT ${gtScore}` : ""}.`,
    matchingPoolsCount,
    otherCloneMintsCount,
    isLargestLiquidityPool,
    largestOtherReserveUsd,
    largestOtherTokenAddress,
    fdvToLiquidityRatio,
  };
}

export function finalizeTokenPreBuyChecks(params: {
  tokenAddress: string;
  symbol: string;
  assetProfile?: TokenAssetProfile;
  traders: ClassifiedTrader[];
  makerBot: TokenPreBuyChecks["makerBot"];
  cloneAndLiquidity: TokenPreBuyChecks["cloneAndLiquidity"];
  hasRpcBalances: boolean;
  gtVerified?: boolean;
  effectiveLiquidityUsd?: number;
  mintAuthority?: string;
  freezeAuthority?: string;
  topTradersUnavailableReason?: string | null;
  degraded?: boolean;
}): {
  assetProfile: TokenAssetProfile;
  preBuyChecks: TokenPreBuyChecks;
  botsAndAppsCount: number;
  botsAndAppsPnlUsd: number;
  noDexBuyCount: number;
  noDexBuyPnlUsd: number;
  realHumanCount: number;
  realHumanPnlUsd: number;
} {
  const assetProfile =
    params.assetProfile ?? classifyTokenAssetProfile(params.tokenAddress);
  const ticker = formatTicker(params.symbol);
  const traders = params.traders;

  let makerBot = params.makerBot;
  if (assetProfile.assetClass === "stablecoin" && makerBot.status === "fail") {
    makerBot = {
      ...makerBot,
      status: "warn",
      headline: `Routine stablecoin swap flow (${makerBot.buyCount} buys / ${makerBot.uniqueBuyers} wallets)`,
      detail: `Small swaps (<$15) are normal on regulated stablecoin pools (${assetProfile.issuerNote ?? "stablecoin"}); not memecoin maker-bot spam.`,
    };
  } else if (
    assetProfile.isArbDominatedPoolClass &&
    makerBot.status === "fail" &&
    (makerBot.microBuyPct === null || makerBot.microBuyPct < 45)
  ) {
    makerBot = {
      ...makerBot,
      status: "warn",
      headline: `Arb/MM order flow (${makerBot.buyCount} buys / ${makerBot.uniqueBuyers} wallets)`,
      detail: `Repeated institutional/arbitrage buys are normal on ${assetProfile.issuerNote ?? "CEX/bridged pools"}; not memecoin micro-buy spam.`,
    };
  }

  let botsAndAppsCount = 0;
  let botsAndAppsPnlUsd = 0;
  let noDexBuyCount = 0;
  let noDexBuyPnlUsd = 0;
  let realHumanCount = 0;
  let realHumanPnlUsd = 0;

  for (const t of traders) {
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

  const isCleanDeepVerifiedToken =
    Boolean(params.gtVerified) &&
    (params.effectiveLiquidityUsd ?? 0) >= 500_000 &&
    params.mintAuthority?.toLowerCase() === "no" &&
    params.freezeAuthority?.toLowerCase() === "no" &&
    makerBot.status !== "fail" &&
    params.cloneAndLiquidity.status !== "fail";

  const leaderboardQuality: TokenPreBuyChecks["leaderboardQuality"] =
    traders.length === 0
      ? {
          status: "unavailable",
          headline: "Top trader breakdown unavailable",
          detail:
            params.topTradersUnavailableReason ||
            "No top trader wallets were returned for this token.",
          botsAndAppsCount: 0,
          botsAndAppsPnlUsd: 0,
          noDexBuyCount: 0,
          noDexBuyPnlUsd: 0,
          realHumanCount: 0,
          realHumanPnlUsd: 0,
        }
      : realHumanCount === 0 && assetProfile.isArbDominatedPoolClass
        ? {
            status: "warn",
            headline: `0 of ${traders.length} DEX leaders are retail (Arb/MM pool)`,
            detail: `Expected for ${assetProfile.issuerNote ?? "this asset class"}: ${botsAndAppsCount} arb/MM bots (${formatCompactUsd(botsAndAppsPnlUsd)}), ${noDexBuyCount} bridge/CEX sellers (${formatCompactUsd(noDexBuyPnlUsd)}). Skip copy-trading this leaderboard.`,
            botsAndAppsCount,
            botsAndAppsPnlUsd,
            noDexBuyCount,
            noDexBuyPnlUsd,
            realHumanCount,
            realHumanPnlUsd,
          }
        : realHumanCount === 0 && isCleanDeepVerifiedToken
          ? {
              status: "warn",
              headline: `0 of ${traders.length} top traders look human (skip copy-trading)`,
              detail: `${botsAndAppsCount} bots/app relayers (${formatCompactUsd(botsAndAppsPnlUsd)}), ${noDexBuyCount} non-DEX sellers (${formatCompactUsd(noDexBuyPnlUsd)}). Contract & LP checks pass, but Top-20 DEX wallets are unsuitable for copy-trading.`,
              botsAndAppsCount,
              botsAndAppsPnlUsd,
              noDexBuyCount,
              noDexBuyPnlUsd,
              realHumanCount,
              realHumanPnlUsd,
            }
          : {
              status:
                realHumanCount === 0
                  ? "fail"
                  : realHumanCount <= 3
                    ? "warn"
                    : "pass",
              headline:
                realHumanCount === 0
                  ? `0 of ${traders.length} top traders look human`
                  : `${realHumanCount} of ${traders.length} top traders look human`,
              detail: `${botsAndAppsCount} bots/app relayers (${formatCompactUsd(botsAndAppsPnlUsd)}), ${noDexBuyCount} non-DEX sellers (${formatCompactUsd(noDexBuyPnlUsd)}), ${realHumanCount} human-paced (${formatCompactUsd(realHumanPnlUsd)}).`,
              botsAndAppsCount,
              botsAndAppsPnlUsd,
              noDexBuyCount,
              noDexBuyPnlUsd,
              realHumanCount,
              realHumanPnlUsd,
            };

  const humanTraders = traders.filter((t) => t.copyable);
  let stillHoldingCount = 0;
  let dustCount = 0;
  let soldOutCount = 0;
  let totalHoldingUsd = 0;
  if (params.hasRpcBalances) {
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

  const humanHolding: TokenPreBuyChecks["humanHolding"] =
    traders.length === 0
      ? {
          status: "unavailable",
          headline: "Top trader holdings unavailable",
          detail: "Need top traders list to check whether human winners exited.",
          stillHoldingCount: 0,
          dustCount: 0,
          soldOutCount: 0,
          totalHoldingUsd: 0,
          holdingSource: "unavailable",
        }
      : humanTraders.length === 0 && assetProfile.isArbDominatedPoolClass
        ? {
            status: "unavailable",
            headline: "Not applicable (Arb/MM leaderboard)",
            detail:
              assetProfile.assetClass === "tokenized_equity"
                ? "Top-20 DEX PnL on this pool comes from market makers and equity-price arbitrageurs rather than copyable retail buyers."
                : "Top-20 DEX PnL on this pool comes from cross-chain/CEX arbitrageurs and market makers rather than copyable retail DEX buyers.",
            stillHoldingCount: 0,
            dustCount: 0,
            soldOutCount: 0,
            totalHoldingUsd: 0,
            holdingSource: params.hasRpcBalances ? "rpc_ata" : "unavailable",
          }
        : humanTraders.length === 0 && isCleanDeepVerifiedToken
        ? {
            status: "unavailable",
            headline: "No human-paced Top-20 wallets to track",
            detail:
              "No human-paced retail buyers appear in this token's Top-20 DEX leaderboard.",
            stillHoldingCount: 0,
            dustCount: 0,
            soldOutCount: 0,
            totalHoldingUsd: 0,
            holdingSource: params.hasRpcBalances ? "rpc_ata" : "unavailable",
          }
        : humanTraders.length === 0
          ? {
              status: "fail",
              headline: "No human-paced winners in Top 20",
              detail:
                "All profitable Top 20 wallets are flagged as bots, app relayers, or non-DEX sellers.",
              stillHoldingCount: 0,
              dustCount: 0,
              soldOutCount: 0,
              totalHoldingUsd: 0,
              holdingSource: params.hasRpcBalances ? "rpc_ata" : "unavailable",
            }
          : !params.hasRpcBalances
            ? {
                status: "unavailable",
                headline: "On-chain holdings unverified",
                detail:
                  "Solana RPC ATA balance check was unavailable; CoinGecko historical balance is omitted to prevent stale exit counts.",
                stillHoldingCount: 0,
                dustCount: 0,
                soldOutCount: 0,
                totalHoldingUsd: 0,
                holdingSource: "unavailable",
              }
            : stillHoldingCount === 0
              ? {
                  status: "warn",
                  headline: `0 of ${humanTraders.length} humans still hold size (RPC)`,
                  detail:
                    dustCount > 0
                      ? `${dustCount} human(s) hold dust (<$100) and ${soldOutCount} hold 0 tokens on-chain.`
                      : `All ${humanTraders.length} human-paced Top 20 wallets hold 0 ${ticker} on-chain.`,
                  stillHoldingCount: 0,
                  dustCount,
                  soldOutCount,
                  totalHoldingUsd,
                  holdingSource: "rpc_ata",
                }
              : {
                  status: "pass",
                  headline: `${stillHoldingCount} of ${humanTraders.length} humans still hold (~${formatCompactUsd(totalHoldingUsd)})`,
                  detail: `Verified via Solana RPC ATA balances: ${stillHoldingCount} holding >=$100, ${dustCount} dust (<$100), ${soldOutCount} at 0 on-chain.`,
                  stillHoldingCount,
                  dustCount,
                  soldOutCount,
                  totalHoldingUsd,
                  holdingSource: "rpc_ata",
                };

  const hasFail =
    makerBot.status === "fail" ||
    params.cloneAndLiquidity.status === "fail" ||
    leaderboardQuality.status === "fail";

  let verdict: TokenPreBuyChecks["verdict"];
  if (!hasFail && assetProfile.expectedManagedAuthority) {
    if (assetProfile.assetClass === "tokenized_equity") {
      verdict = {
        tone: "neutral",
        title: "Tokenized US Equity · MM / Arb Pool",
        summary:
          traders.length === 0
            ? `${assetProfile.issuerNote ?? "Verified Token-2022 equity wrapper"}. CoinGecko Top Traders is unavailable for this asset; canonical contract verified.`
            : "Regulated Token-2022 stock wrapper with issuer controls. Top DEX wallets are market makers tracking equity prices, not retail copy targets.",
      };
    } else if (assetProfile.assetClass === "stablecoin") {
      verdict = {
        tone: "neutral",
        title: "Regulated Stablecoin · MM / Arb Pool",
        summary:
          traders.length === 0
            ? `${assetProfile.issuerNote ?? "Verified managed stablecoin"}. CoinGecko Top Traders is unavailable for this asset; canonical contract verified.`
            : `${assetProfile.issuerNote ?? "Verified managed stablecoin"}. Top DEX wallets are liquidity routers and arbitrage desks, not retail copy targets.`,
      };
    } else {
      verdict = {
        tone: "neutral",
        title: "Bridged Asset · MM / Arb Pool",
        summary:
          traders.length === 0
            ? `${assetProfile.issuerNote ?? "Verified bridged mint"}. CoinGecko Top Traders is unavailable for this asset; canonical contract verified.`
            : `${assetProfile.issuerNote ?? "Verified bridged mint"}. Top DEX wallets are cross-chain and CEX arbitrageurs, not retail copy targets.`,
      };
    }
  } else if (
    !hasFail &&
    assetProfile.assetClass === "protocol_alt" &&
    traders.length === 0
  ) {
    verdict = {
      tone: params.cloneAndLiquidity.status === "pass" ? "neutral" : "amber",
      title: "Protocol Token · Top-20 Unavailable",
      summary: `${params.cloneAndLiquidity.headline} · CoinGecko Top Traders is unavailable for this token; contract & recent pool flow checked.`,
    };
  } else if (
    !hasFail &&
    assetProfile.assetClass === "protocol_alt" &&
    realHumanCount === 0
  ) {
    verdict = {
      tone: params.cloneAndLiquidity.status === "pass" ? "neutral" : "amber",
      title: "Protocol Token · MM / Arb Leaderboard",
      summary: `${params.cloneAndLiquidity.headline} · Top-20 DEX wallets are market makers & CEX/vesting flow rather than retail copy-trade targets.`,
    };
  } else {
    const hasWarn =
      makerBot.status === "warn" ||
      params.cloneAndLiquidity.status === "warn" ||
      leaderboardQuality.status === "warn" ||
      humanHolding.status === "warn" ||
      makerBot.status === "unavailable" ||
      leaderboardQuality.status === "unavailable" ||
      humanHolding.status === "unavailable" ||
      Boolean(params.degraded);

    const verdictTone: "green" | "amber" | "red" = hasFail
      ? "red"
      : hasWarn
        ? "amber"
        : "green";

    const verdictTitle =
      verdictTone === "red"
        ? "Caution · Trap Signals Flagged"
        : verdictTone === "amber"
          ? "Mixed Signals · Check Details"
          : "Cleaner Structure · Verify Entry";

    verdict = {
      tone: verdictTone,
      title: verdictTitle,
      summary: [
        makerBot.headline,
        params.cloneAndLiquidity.headline,
        humanHolding.headline,
      ].join(" · "),
    };
  }

  return {
    assetProfile,
    preBuyChecks: {
      verdict,
      makerBot,
      cloneAndLiquidity: params.cloneAndLiquidity,
      leaderboardQuality,
      humanHolding,
    },
    botsAndAppsCount,
    botsAndAppsPnlUsd,
    noDexBuyCount,
    noDexBuyPnlUsd,
    realHumanCount,
    realHumanPnlUsd,
  };
}

/**
 * Computes price dispersion across active CoinGecko-indexed Solana pools from
 * `top_pools`, checking `base_token` vs `quote_token` orientation before reading
 * USD prices and filtering out dust/spoof pools.
 */
export function computeCrossPoolSpread(
  tokenAddress: string,
  includedPools: MegafilterPoolItem[],
  spotPriceUsd: number
): CrossPoolSpreadSummary {
  const targetId = `solana_${tokenAddress}`;
  const byPool = new Map<string, PoolPriceQuote>();

  for (const pool of includedPools) {
    if (!pool?.attributes) continue;
    const poolAddr =
      typeof pool.attributes.address === "string" && pool.attributes.address.trim()
        ? pool.attributes.address.trim()
        : typeof pool.id === "string"
          ? pool.id.replace(/^solana_/, "")
          : "";
    if (!poolAddr || byPool.has(poolAddr)) continue;

    const baseId = pool.relationships?.base_token?.data?.id ?? "";
    const quoteId = pool.relationships?.quote_token?.data?.id ?? "";
    let rawPrice: number | null = null;
    if (baseId === targetId) {
      rawPrice = parseOptionalNum(pool.attributes.base_token_price_usd);
    } else if (quoteId === targetId) {
      rawPrice = parseOptionalNum(pool.attributes.quote_token_price_usd);
    } else {
      continue;
    }

    if (rawPrice === null || !Number.isFinite(rawPrice) || rawPrice <= 0) {
      continue;
    }

    const reserveUsd = Math.max(0, parseNum(pool.attributes.reserve_in_usd));
    const h24VolumeUsd = Math.max(0, parseNum(pool.attributes.volume_usd?.h24));
    if (
      reserveUsd < 10_000 ||
      h24VolumeUsd < 10_000 ||
      h24VolumeUsd < reserveUsd * 0.01
    ) {
      continue;
    }

    if (
      spotPriceUsd > 0 &&
      Math.abs(Math.log10(rawPrice / spotPriceUsd)) > Math.log10(10)
    ) {
      continue;
    }

    byPool.set(poolAddr, {
      poolAddress: poolAddr,
      poolName: sanitizeDisplayText(pool.attributes.name, poolAddr.slice(0, 8), 36),
      dexId: sanitizeDisplayText(pool.relationships?.dex?.data?.id, "solana", 24),
      priceUsd: rawPrice,
      reserveUsd,
      h24VolumeUsd,
    });
  }

  const quotes = Array.from(byPool.values()).sort(
    (a, b) => a.priceUsd - b.priceUsd
  );

  if (quotes.length < 2) {
    const only = quotes[0] ?? null;
    return {
      status: "single_pool",
      activePoolCount: quotes.length,
      spreadBps: null,
      spreadPct: null,
      cheapestPool: only,
      priciestPool: only,
      headline:
        quotes.length === 1
          ? "Single active pool observed"
          : "Insufficient active pools for spread check",
    };
  }

  const cheapestPool = quotes[0];
  const priciestPool = quotes[quotes.length - 1];
  const spreadBps = Math.round(
    ((priciestPool.priceUsd - cheapestPool.priceUsd) / cheapestPool.priceUsd) *
      10_000
  );
  const spreadPct = Math.round((spreadBps / 100) * 100) / 100;

  if (spreadBps >= 150) {
    return {
      status: "wide",
      activePoolCount: quotes.length,
      spreadBps,
      spreadPct,
      cheapestPool,
      priciestPool,
      headline: `Wide ${spreadPct.toFixed(2)}% cross-pool spread across ${quotes.length} active pools — route carefully`,
    };
  }

  if (spreadBps >= 40) {
    return {
      status: "moderate",
      activePoolCount: quotes.length,
      spreadBps,
      spreadPct,
      cheapestPool,
      priciestPool,
      headline: `${spreadPct.toFixed(2)}% price gap across ${quotes.length} active pools — compare execution venue`,
    };
  }

  return {
    status: "tight",
    activePoolCount: quotes.length,
    spreadBps,
    spreadPct,
    cheapestPool,
    priciestPool,
    headline: `Tight cross-pool pricing (${spreadPct.toFixed(2)}% across ${quotes.length} active pools)`,
  };
}

export function summarizeTokenAudit(params: {
  tokenAddress: string;
  tokenOverview: TokenOverviewResponse | null;
  tokenInfo: TokenInfoResponse | null;
  topHolders: TopHoldersResponse | null;
  topTraders: TopTradersResponse | null;
  topTradersUnavailableReason?: string | null;
  degraded?: boolean;
  missingSources?: string[];
  rpcMintCheck?: {
    mintAuthorityPresent?: boolean;
    freezeAuthorityPresent?: boolean;
    tokenProgramId?: string;
    tokenExtensions?: Token2022ExtensionsSummary | null;
  };
  rpcBalancesByOwner?: Record<string, number> | null;
  totalLiquidityUsd?: number | null;
  primaryPoolCreatedAt?: string | null;
  coingeckoCoinId?: string | null;
  fetchedAt?: string;
  poolTrades?: PoolTradesResponse | null;
  searchPools?: { data?: MegafilterPoolItem[] } | null;
}): TokenAuditResult {
  const overviewAttrs = params.tokenOverview?.data?.attributes;
  const infoAttrs = params.tokenInfo?.data?.attributes;
  const includedPools = Array.isArray(params.tokenOverview?.included)
    ? params.tokenOverview.included
    : [];
  const primaryPool: MegafilterPoolItem | null = includedPools[0] ?? null;

  const rawSymbol = sanitizeDisplayText(
    overviewAttrs?.symbol || infoAttrs?.symbol,
    "UNKNOWN",
    20
  );
  const symbol = rawSymbol.replace(/^\$+/, "") || "UNKNOWN";
  const name = sanitizeDisplayText(
    overviewAttrs?.name || infoAttrs?.name || symbol,
    symbol,
    48
  );
  const imageUrl = sanitizeImageUrl(
    overviewAttrs?.image_url ?? infoAttrs?.image_url
  );
  const priceUsd = Math.max(
    0,
    parseNum(
      overviewAttrs?.price_usd ?? primaryPool?.attributes?.base_token_price_usd
    )
  );
  const rawMc = parseOptionalNum(
    overviewAttrs?.market_cap_usd ?? primaryPool?.attributes?.market_cap_usd
  );
  const marketCapUsd = rawMc !== null && rawMc > 0 ? rawMc : null;
  const rawFdv = parseOptionalNum(
    overviewAttrs?.fdv_usd ?? primaryPool?.attributes?.fdv_usd
  );
  const fdvUsd = rawFdv !== null && rawFdv > 0 ? rawFdv : null;
  const volume24hUsd = Math.max(
    0,
    parseNum(
      overviewAttrs?.volume_usd?.h24 ?? primaryPool?.attributes?.volume_usd?.h24
    )
  );

  const rawTradersList = params.topTraders?.data?.attributes?.traders;
  const rawTraders = Array.isArray(rawTradersList)
    ? rawTradersList.filter(
        (row): row is TopTraderRow =>
          Boolean(row && typeof row === "object" && typeof row.address === "string")
      )
    : [];
  const hasRpcBalances = Boolean(
    params.rpcBalancesByOwner && typeof params.rpcBalancesByOwner === "object"
  );
  const traders = rawTraders.map((row, idx) => {
    const baseTrader = classifyTopTrader(row, priceUsd, idx + 1);
    if (!hasRpcBalances || !params.rpcBalancesByOwner) {
      return baseTrader;
    }
    const rawBal = params.rpcBalancesByOwner[baseTrader.address];
    const onchainBal =
      typeof rawBal === "number" && Number.isFinite(rawBal) && rawBal > 0
        ? rawBal
        : 0;
    const onchainUsd = priceUsd > 0 ? onchainBal * priceUsd : 0;
    return {
      ...baseTrader,
      onchainBalance: onchainBal,
      onchainHoldingUsd: onchainUsd,
      holdingSource: "rpc_ata" as const,
    };
  });

  const headlinePnlUsd = traders.reduce((acc, t) => acc + t.realizedPnlUsd, 0);
  const humanCopyablePnlUsd = traders
    .filter((t) => t.copyable)
    .reduce((acc, t) => acc + t.realizedPnlUsd, 0);
  const uncopyablePnlUsd = headlinePnlUsd - humanCopyablePnlUsd;

  const humanCount = traders.filter((t) => t.copyable).length;
  const dumperUnboughtCount = traders.filter(
    (t) =>
      t.category === "ZERO_BUY_DUMPER" ||
      t.category === "UNBOUGHT_INVENTORY" ||
      t.category === "PRICE_ANOMALY_ROUTER"
  ).length;
  const botRouterCount = traders.length - humanCount - dumperUnboughtCount;
  const uncopyablePct =
    traders.length > 0
      ? Math.round(((traders.length - humanCount) / traders.length) * 100)
      : 0;

  let mintAuthority = sanitizeDisplayText(
    infoAttrs?.mint_authority,
    "unknown",
    16
  );
  if (infoAttrs?.mint_authority?.trim() === "11111111111111111111111111111111") {
    mintAuthority = "no";
  }
  if (typeof params.rpcMintCheck?.mintAuthorityPresent === "boolean") {
    mintAuthority = params.rpcMintCheck.mintAuthorityPresent ? "yes" : "no";
  }

  let freezeAuthority = sanitizeDisplayText(
    infoAttrs?.freeze_authority,
    "unknown",
    16
  );
  if (infoAttrs?.freeze_authority?.trim() === "11111111111111111111111111111111") {
    freezeAuthority = "no";
  }
  if (typeof params.rpcMintCheck?.freezeAuthorityPresent === "boolean") {
    freezeAuthority = params.rpcMintCheck.freezeAuthorityPresent ? "yes" : "no";
  }

  const rawGtScore = parseOptionalNum(infoAttrs?.gt_score);
  const gtScore = rawGtScore !== null ? Math.round(rawGtScore * 10) / 10 : null;
  const rawHolderCount = parseOptionalNum(infoAttrs?.holders?.count);
  const rawDevPct = parseOptionalNum(infoAttrs?.developer_holding_percentage);
  const poolNameRaw = primaryPool?.attributes?.name;
  const dexIdRaw = primaryPool?.relationships?.dex?.data?.id;
  const poolReserveUsd = Math.max(
    0,
    parseNum(
      primaryPool?.attributes?.reserve_in_usd ??
        overviewAttrs?.total_reserve_in_usd
    )
  );
  const includedReserveSum = includedPools.reduce(
    (acc, p) => acc + Math.max(0, parseNum(p?.attributes?.reserve_in_usd)),
    0
  );
  const overviewTotalReserve = Math.max(
    0,
    parseNum(overviewAttrs?.total_reserve_in_usd)
  );
  const computedTotalLiq = Math.max(
    poolReserveUsd,
    overviewTotalReserve,
    includedReserveSum,
    params.totalLiquidityUsd ?? 0
  );
  const totalLiquidityUsd = computedTotalLiq > 0 ? computedTotalLiq : null;
  const primaryPoolCreatedAt =
    params.primaryPoolCreatedAt ?? primaryPool?.attributes?.pool_created_at ?? null;
  const coingeckoCoinId =
    params.coingeckoCoinId ?? infoAttrs?.coingecko_coin_id ?? null;

  const gtVerified = Boolean(infoAttrs?.gt_verified) && rawGtScore !== null;
  const holderCount = rawHolderCount !== null ? Math.round(rawHolderCount) : null;
  const rawMeasuredVol24h = parseOptionalNum(
    overviewAttrs?.volume_usd?.h24 ?? primaryPool?.attributes?.volume_usd?.h24
  );
  const measuredVolume24hUsd =
    rawMeasuredVol24h !== null ? Math.max(0, rawMeasuredVol24h) : null;
  const effectiveLiquidityUsd = Math.max(
    poolReserveUsd,
    totalLiquidityUsd ?? 0
  );

  const assetProfile = classifyTokenAssetProfile(params.tokenAddress);
  const poolSpread = computeCrossPoolSpread(
    params.tokenAddress,
    includedPools,
    priceUsd
  );
  const makerBot = analyzePoolTradesForMakerBot(params.poolTrades);
  const cloneAndLiquidity = analyzeCopycatClones({
    tokenAddress: params.tokenAddress,
    symbol,
    poolReserveUsd,
    totalLiquidityUsd,
    volume24hUsd: measuredVolume24hUsd,
    holderCount,
    gtVerified,
    marketCapUsd,
    fdvUsd,
    gtScore,
    primaryPoolCreatedAt,
    coingeckoCoinId,
    mintAuthority,
    freezeAuthority,
    assetProfile,
    searchPools: params.searchPools,
  });

  const { preBuyChecks } = finalizeTokenPreBuyChecks({
    tokenAddress: params.tokenAddress,
    symbol,
    assetProfile,
    traders,
    makerBot,
    cloneAndLiquidity,
    hasRpcBalances,
    gtVerified,
    effectiveLiquidityUsd,
    mintAuthority,
    freezeAuthority,
    topTradersUnavailableReason: params.topTradersUnavailableReason,
    degraded: params.degraded,
  });

  return {
    tokenAddress: params.tokenAddress,
    symbol,
    name,
    imageUrl,
    priceUsd,
    marketCapUsd,
    fdvUsd,
    volume24hUsd,
    fetchedAt: params.fetchedAt ?? new Date().toISOString(),
    safety: {
      gtScore,
      gtVerified,
      mintAuthority,
      freezeAuthority,
      isHoneypot: sanitizeDisplayText(infoAttrs?.is_honeypot, "unknown", 16),
      holderCount,
      devHoldingPct: rawDevPct,
      nonLpTop10Pct: computeNonLpTop10Pct(params.topHolders),
      poolReserveUsd,
      totalLiquidityUsd,
      poolAddress: isBase58String(primaryPool?.attributes?.address, 32, 44)
        ? primaryPool.attributes.address
        : null,
      poolName: poolNameRaw ? sanitizeDisplayText(poolNameRaw, "", 48) || null : null,
      dexId: dexIdRaw ? sanitizeDisplayText(dexIdRaw, "", 24) || null : null,
      tokenProgramStandard:
        params.rpcMintCheck?.tokenProgramId ===
        "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
          ? "token-2022"
          : params.rpcMintCheck?.tokenProgramId ===
              "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
            ? "spl-token"
            : null,
      tokenExtensions: params.rpcMintCheck?.tokenExtensions ?? null,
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
    degraded: Boolean(params.degraded),
    missingSources: Array.isArray(params.missingSources)
      ? params.missingSources
      : [],
    assetProfile,
    poolSpread,
    preBuyChecks,
    traders,
  };
}

function getTradeTargetLeg(
  trade: WalletTradesResponse["data"][number]["attributes"]
): { tokenAddress: string; priceUsd: number | null; tokenAmount: number } {
  if (trade.kind === "buy") {
    const p = parseNum(trade.price_to_in_usd);
    return {
      tokenAddress:
        typeof trade.to_token_address === "string" ? trade.to_token_address : "",
      priceUsd: p > 0 ? p : null,
      tokenAmount: Math.max(0, parseNum(trade.to_token_amount)),
    };
  }
  const p = parseNum(trade.price_from_in_usd);
  return {
    tokenAddress:
      typeof trade.from_token_address === "string"
        ? trade.from_token_address
        : "",
    priceUsd: p > 0 ? p : null,
    tokenAmount: Math.max(0, parseNum(trade.from_token_amount)),
  };
}

export function isValidCandleTuple(c: unknown): c is OhlcvCandleTuple {
  if (!Array.isArray(c) || c.length < 5) {
    return false;
  }
  const [ts, open, high, low, close] = c;
  if (
    typeof ts !== "number" ||
    !Number.isFinite(ts) ||
    ts <= 0 ||
    typeof open !== "number" ||
    !Number.isFinite(open) ||
    open <= 0 ||
    typeof high !== "number" ||
    !Number.isFinite(high) ||
    high <= 0 ||
    typeof low !== "number" ||
    !Number.isFinite(low) ||
    low <= 0 ||
    typeof close !== "number" ||
    !Number.isFinite(close) ||
    close <= 0
  ) {
    return false;
  }
  return high >= low;
}

export function buildCandleMap(
  candles: OhlcvCandleTuple[]
): Map<number, OhlcvCandleTuple> {
  const map = new Map<number, OhlcvCandleTuple>();
  if (!Array.isArray(candles)) {
    return map;
  }
  for (const c of candles) {
    if (isValidCandleTuple(c)) {
      map.set(c[0], c);
    }
  }
  return map;
}

export interface PrimaryOhlcvWindowTarget {
  poolAddress: string;
  beforeTimestamp: number;
  txCount: number;
  totalVolumeUsd: number;
}

/**
 * Filter out anomalous/malformed trades BEFORE slicing the recent 20-leg window so
 * fetch targets and replay scoring always operate on the exact same trade slice.
 */
export function selectRecentValidWalletTrades(
  rawTrades: WalletTradeItem[] | null | undefined,
  limit = 40
): WalletTradeItem[] {
  if (!Array.isArray(rawTrades) || limit <= 0) {
    return [];
  }
  return rawTrades
    .filter(
      (t): t is WalletTradeItem =>
        Boolean(t && typeof t === "object" && t.attributes) &&
        !t.attributes.is_anomalous
    )
    .slice(0, limit);
}

/**
 * Deduplicate multi-hop swap legs into 1 primary leg per unique tx, then
 * partition each pool's primary legs into 15-hour 1m-OHLCV clusters ranked
 * by tx count and USD volume.
 */
export function selectPrimaryOhlcvWindows(
  rawTrades: WalletTradeItem[],
  maxWindows = 8
): PrimaryOhlcvWindowTarget[] {
  if (!Array.isArray(rawTrades) || rawTrades.length === 0 || maxWindows <= 0) {
    return [];
  }

  interface PrimaryLegEntry {
    poolAddress: string;
    epochSec: number;
    isBench: boolean;
    volumeUsd: number;
  }

  const recent = selectRecentValidWalletTrades(rawTrades, 40);
  const primaryByTx = new Map<string, PrimaryLegEntry>();

  for (let idx = 0; idx < recent.length; idx += 1) {
    const item = recent[idx];
    const a = item?.attributes;
    if (!a || typeof a.pool_address !== "string") continue;
    const poolAddress = a.pool_address.trim();
    if (!poolAddress) continue;
    const epochSec = Math.floor(Date.parse(a.block_timestamp) / 1_000);
    if (!Number.isFinite(epochSec)) continue;

    const leg = getTradeTargetLeg(a);
    const isBench = BENCHMARK_MINTS.has(leg.tokenAddress);
    const volumeUsd = Math.max(0, parseNum(a.volume_in_usd));
    const txKey =
      typeof a.tx_hash === "string" && a.tx_hash.trim()
        ? a.tx_hash.trim()
        : `row-${idx}`;

    const prev = primaryByTx.get(txKey);
    if (
      !prev ||
      (!isBench && prev.isBench) ||
      (isBench === prev.isBench && volumeUsd > prev.volumeUsd)
    ) {
      primaryByTx.set(txKey, { poolAddress, epochSec, isBench, volumeUsd });
    }
  }

  const byPool = new Map<string, PrimaryLegEntry[]>();
  for (const entry of primaryByTx.values()) {
    const list = byPool.get(entry.poolAddress) ?? [];
    list.push(entry);
    byPool.set(entry.poolAddress, list);
  }

  const FIFTEEN_HOURS_SEC = 54_000;
  const clusters: PrimaryOhlcvWindowTarget[] = [];

  for (const [poolAddress, entries] of byPool.entries()) {
    entries.sort((a, b) => b.epochSec - a.epochSec);
    let currentMaxEpoch = -1;
    let txCount = 0;
    let totalVolumeUsd = 0;

    for (const entry of entries) {
      if (txCount === 0 || currentMaxEpoch - entry.epochSec > FIFTEEN_HOURS_SEC) {
        if (txCount > 0) {
          clusters.push({
            poolAddress,
            beforeTimestamp: currentMaxEpoch + 600,
            txCount,
            totalVolumeUsd,
          });
        }
        currentMaxEpoch = entry.epochSec;
        txCount = 1;
        totalVolumeUsd = entry.volumeUsd;
      } else {
        txCount += 1;
        totalVolumeUsd += entry.volumeUsd;
      }
    }

    if (txCount > 0) {
      clusters.push({
        poolAddress,
        beforeTimestamp: currentMaxEpoch + 600,
        txCount,
        totalVolumeUsd,
      });
    }
  }

  clusters.sort(
    (a, b) =>
      b.txCount - a.txCount ||
      b.totalVolumeUsd - a.totalVolumeUsd ||
      b.beforeTimestamp - a.beforeTimestamp
  );

  return clusters.slice(0, maxWindows);
}

/**
 * Merge multiple 1m-OHLCV time windows for the same pool into one sorted tuple list.
 */
export function mergeOhlcvPoolData(
  existing: OhlcvPoolData | undefined,
  incoming: OhlcvPoolData
): OhlcvPoolData {
  if (!existing) {
    return incoming;
  }
  const merged = new Map<number, OhlcvCandleTuple>();
  for (const c of existing.candles ?? []) {
    if (isValidCandleTuple(c)) merged.set(c[0], c);
  }
  for (const c of incoming.candles ?? []) {
    if (isValidCandleTuple(c)) merged.set(c[0], c);
  }
  return {
    candles: Array.from(merged.values()).sort((a, b) => b[0] - a[0]),
    baseAddress: existing.baseAddress ?? incoming.baseAddress,
    baseSymbol: existing.baseSymbol ?? incoming.baseSymbol,
    quoteAddress: existing.quoteAddress ?? incoming.quoteAddress,
    quoteSymbol: existing.quoteSymbol ?? incoming.quoteSymbol,
  };
}

export interface UniqueReplaySummary {
  uniqueReplays: TradeLatencyReplay[];
  measuredCount: number;
  best: { dragBps: number; tokenSymbol: string } | null;
  medianDragBps: number | null;
  worst: { dragBps: number; tokenSymbol: string } | null;
}

function computeMedianBps(sortedAsc: number[]): number | null {
  if (sortedAsc.length === 0) return null;
  const mid = Math.floor(sortedAsc.length / 2);
  return sortedAsc.length % 2 === 1
    ? sortedAsc[mid]
    : Math.round((sortedAsc[mid - 1] + sortedAsc[mid]) / 2);
}

function bpsToPct(bps: number | null): number | null {
  if (bps === null || !Number.isFinite(bps)) return null;
  return Math.round((bps / 100) * 100) / 100;
}

function deduplicateReplaysByTx(replays: TradeLatencyReplay[]): TradeLatencyReplay[] {
  const byTx = new Map<string, TradeLatencyReplay>();

  for (let idx = 0; idx < replays.length; idx += 1) {
    const r = replays[idx];
    const key = r.txHash?.trim() || `row-${idx}`;
    const prev = byTx.get(key);
    if (!prev) {
      byTx.set(key, r);
      continue;
    }
    const currMeasured = r.matchMode === "ohlcv_1m";
    const prevMeasured = prev.matchMode === "ohlcv_1m";
    const currBench = BENCHMARK_MINTS.has(r.tokenAddress);
    const prevBench = BENCHMARK_MINTS.has(prev.tokenAddress);

    if (
      (currMeasured && !prevMeasured) ||
      (currMeasured === prevMeasured &&
        ((!currBench && prevBench) ||
          (currBench === prevBench && r.volumeUsd > prev.volumeUsd)))
    ) {
      byTx.set(key, r);
    }
  }

  return Array.from(byTx.values());
}

/**
 * Deduplicate trade replay legs by txHash (preferring OHLCV-measured non-benchmark
 * legs) and compute best, median, and worst drag stats for the active delay preset
 * and optional trade side filter.
 */
export function summarizeUniqueTradeReplays(
  replays: TradeLatencyReplay[],
  delaySec: LatencyPresetSeconds,
  sideFilter: "all" | "buy" | "sell" = "all"
): UniqueReplaySummary {
  const deduped = deduplicateReplaysByTx(replays);
  const uniqueReplays =
    sideFilter === "all"
      ? deduped
      : deduped.filter((r) => r.kind === sideFilter);
  const measured = uniqueReplays
    .map((r) => ({
      dragBps: r.dragBpsBySec[delaySec],
      tokenSymbol: r.tokenSymbol,
    }))
    .filter(
      (item): item is { dragBps: number; tokenSymbol: string } =>
        typeof item.dragBps === "number" && Number.isFinite(item.dragBps)
    )
    .sort((a, b) => a.dragBps - b.dragBps);

  if (measured.length === 0) {
    return {
      uniqueReplays,
      measuredCount: 0,
      best: null,
      medianDragBps: null,
      worst: null,
    };
  }

  const medianDragBps = computeMedianBps(measured.map((item) => item.dragBps));

  return {
    uniqueReplays,
    measuredCount: measured.length,
    best: measured[0],
    medianDragBps,
    worst: measured[measured.length - 1],
  };
}

export interface PoolFlowBucketBreakdown {
  bucketCount: number;
  medianExternalVolUsd: number | null;
  minExternalVolUsd: number | null;
  zeroExternalFlowBuckets: number;
}

function collectPoolFlowBucketVolumes(
  uniqueReplays: TradeLatencyReplay[]
): number[] {
  const buckets = new Map<string, { candleVol: number; ownVolSum: number }>();

  for (const r of uniqueReplays) {
    if (
      r.matchMode !== "ohlcv_1m" ||
      typeof r.candleVolumeUsd !== "number" ||
      !Number.isFinite(r.candleVolumeUsd) ||
      r.candleVolumeUsd <= 0
    ) {
      continue;
    }

    const parsedMs = Date.parse(r.timestamp);
    const bucketKey = Number.isFinite(parsedMs)
      ? `${r.poolAddress}:${Math.floor(parsedMs / 60_000)}`
      : `${r.poolAddress}:tx:${r.txHash}`;

    const ownVol =
      typeof r.volumeUsd === "number" &&
      Number.isFinite(r.volumeUsd) &&
      r.volumeUsd > 0
        ? r.volumeUsd
        : 0;

    const existing = buckets.get(bucketKey);
    if (existing) {
      existing.candleVol = Math.max(existing.candleVol, r.candleVolumeUsd);
      existing.ownVolSum += ownVol;
    } else {
      buckets.set(bucketKey, {
        candleVol: r.candleVolumeUsd,
        ownVolSum: ownVol,
      });
    }
  }

  return Array.from(buckets.values())
    .map((bucket) => Math.max(0, bucket.candleVol - bucket.ownVolSum))
    .sort((a, b) => a - b);
}

/**
 * Re-computes per-minute external pool flow buckets from raw or deduplicated replays,
 * surfacing how many sampled minutes had $0 external flow after subtracting the wallet's swap.
 */
export function summarizePoolFlowBuckets(
  replays: TradeLatencyReplay[]
): PoolFlowBucketBreakdown {
  const uniqueReplays = deduplicateReplaysByTx(replays);
  const volumes = collectPoolFlowBucketVolumes(uniqueReplays);
  if (volumes.length === 0) {
    return {
      bucketCount: 0,
      medianExternalVolUsd: null,
      minExternalVolUsd: null,
      zeroExternalFlowBuckets: 0,
    };
  }
  const mid = Math.floor(volumes.length / 2);
  const rawMedian =
    volumes.length % 2 === 1
      ? volumes[mid]
      : (volumes[mid - 1] + volumes[mid]) / 2;
  const zeroExternalFlowBuckets = volumes.filter((v) => v <= 0).length;

  return {
    bucketCount: volumes.length,
    medianExternalVolUsd: Math.round(rawMedian * 100) / 100,
    minExternalVolUsd: Math.round(volumes[0] * 100) / 100,
    zeroExternalFlowBuckets,
  };
}

function summarizePoolFlowFromReplays(
  uniqueReplays: TradeLatencyReplay[]
): PoolFlowSummary {
  const volumes = collectPoolFlowBucketVolumes(uniqueReplays);

  if (volumes.length === 0) {
    return {
      medianCandleVolumeUsd: null,
      minCandleVolumeUsd: null,
      sampleCount: 0,
      excludesWalletTrade: true,
      groupedByMinuteBucket: true,
    };
  }

  const mid = Math.floor(volumes.length / 2);
  const rawMedian =
    volumes.length % 2 === 1
      ? volumes[mid]
      : (volumes[mid - 1] + volumes[mid]) / 2;

  return {
    medianCandleVolumeUsd: Math.round(rawMedian * 100) / 100,
    minCandleVolumeUsd: Math.round(volumes[0] * 100) / 100,
    sampleCount: volumes.length,
    excludesWalletTrade: true,
    groupedByMinuteBucket: true,
  };
}

/**
 * Returns the 1m pool USD volume summary (ex-wallet trade) for a wallet audit,
 * recomputing from deduplicated replays when older snapshots included the wallet's own swap
 * or subtracted multi-swap same-minute buckets individually.
 */
export function derivePoolFlowSummary(audit: WalletAuditResult): PoolFlowSummary {
  if (
    audit.poolFlow1m &&
    audit.poolFlow1m.excludesWalletTrade === true &&
    audit.poolFlow1m.groupedByMinuteBucket === true
  ) {
    return audit.poolFlow1m;
  }
  return summarizePoolFlowFromReplays(deduplicateReplaysByTx(audit.replays));
}

/**
 * Formats copy participation vs. 1m external pool flow cleanly, capping extreme >1,000% ratios
 * so thin-minute pools don't read like a display bug.
 */
export function formatParticipationShare(
  shareOf1mVolPct: number | null | undefined
): string {
  if (typeof shareOf1mVolPct !== "number" || !Number.isFinite(shareOf1mVolPct)) {
    return "N/A";
  }
  if (shareOf1mVolPct > 1000) {
    const multiple = Math.round(shareOf1mVolPct / 100);
    return `>1,000% (~${multiple}x)`;
  }
  if (shareOf1mVolPct >= 100) {
    return `${Math.round(shareOf1mVolPct)}%`;
  }
  return `${shareOf1mVolPct}%`;
}

/**
 * Evaluates a user's reference copy size against the median 1m external USD pool volume
 * observed on the wallet's aligned swaps (participation warning, not AMM simulation).
 */
export function evaluateCopySizeCapacity(
  copySizeUsd: number,
  medianCandleVolumeUsd: number | null | undefined,
  sampleCount?: number
): CopySizeCapacityAssessment {
  if (
    !Number.isFinite(copySizeUsd) ||
    copySizeUsd <= 0 ||
    typeof medianCandleVolumeUsd !== "number" ||
    !Number.isFinite(medianCandleVolumeUsd) ||
    medianCandleVolumeUsd < 0 ||
    (medianCandleVolumeUsd === 0 && !(typeof sampleCount === "number" && sampleCount > 0))
  ) {
    return {
      status: "unavailable",
      shareOf1mVolPct: null,
      medianCandleVolumeUsd: null,
      headline: "1m pool flow unavailable",
    };
  }

  if (medianCandleVolumeUsd === 0) {
    return {
      status: "exceeds",
      shareOf1mVolPct: 100,
      medianCandleVolumeUsd: 0,
      headline:
        "High participation: target was ~100% of sampled 1m vol (0 external flow)",
    };
  }

  const rawSharePct = (copySizeUsd / medianCandleVolumeUsd) * 100;
  const shareOf1mVolPct = Math.round(rawSharePct * 10) / 10;

  if (rawSharePct >= 35) {
    return {
      status: "exceeds",
      shareOf1mVolPct,
      medianCandleVolumeUsd,
      headline: `High participation: ${formatParticipationShare(shareOf1mVolPct)} of sampled 1m vol ex-wallet (${formatCompactUsd(medianCandleVolumeUsd)}/min) · linear drag understates impact`,
    };
  }

  if (rawSharePct > 10) {
    return {
      status: "tight",
      shareOf1mVolPct,
      medianCandleVolumeUsd,
      headline: `~${Math.round(shareOf1mVolPct)}% of sampled 1m vol ex-wallet (${formatCompactUsd(medianCandleVolumeUsd)}/min) · watch slippage`,
    };
  }

  return {
    status: "ok",
    shareOf1mVolPct,
    medianCandleVolumeUsd,
    headline: `Within 1m vol ex-wallet (${formatCompactUsd(medianCandleVolumeUsd)}/min)`,
  };
}

/**
 * Estimates max single-order copy size staying under the 10% (`tight`) threshold
 * of median external 1m pool flow observed across the wallet's aligned swaps.
 */
export function estimateSafeCopySizeUsd(
  medianCandleVolumeUsd: number | null | undefined
): number | null {
  if (
    typeof medianCandleVolumeUsd !== "number" ||
    !Number.isFinite(medianCandleVolumeUsd) ||
    medianCandleVolumeUsd <= 0
  ) {
    return null;
  }
  return Math.floor(medianCandleVolumeUsd * 0.1);
}

export interface PresetSideSplitStats {
  buyMedianDragBps: number | null;
  buyMedianDragPct: number | null;
  buyModeledCount: number;
  sellMedianDragBps: number | null;
  sellMedianDragPct: number | null;
  sellModeledCount: number;
}

/**
 * Reads Buy Entry vs Sell Exit median drag metrics for `delaySec`, deriving them
 * from deduplicated replays when reading older snapshot payloads.
 */
export function resolvePresetSideStats(
  audit: WalletAuditResult,
  delaySec: LatencyPresetSeconds
): PresetSideSplitStats {
  const preset = audit.latencyPresets.find((p) => p.delaySec === delaySec);
  if (
    preset &&
    typeof preset.buyModeledCount === "number" &&
    typeof preset.sellModeledCount === "number"
  ) {
    return {
      buyMedianDragBps: preset.buyMedianDragBps ?? null,
      buyMedianDragPct:
        preset.buyMedianDragPct ?? bpsToPct(preset.buyMedianDragBps ?? null),
      buyModeledCount: preset.buyModeledCount,
      sellMedianDragBps: preset.sellMedianDragBps ?? null,
      sellMedianDragPct:
        preset.sellMedianDragPct ?? bpsToPct(preset.sellMedianDragBps ?? null),
      sellModeledCount: preset.sellModeledCount,
    };
  }

  const buySummary = summarizeUniqueTradeReplays(audit.replays, delaySec, "buy");
  const sellSummary = summarizeUniqueTradeReplays(
    audit.replays,
    delaySec,
    "sell"
  );

  return {
    buyMedianDragBps: buySummary.medianDragBps,
    buyMedianDragPct: bpsToPct(buySummary.medianDragBps),
    buyModeledCount: buySummary.measuredCount,
    sellMedianDragBps: sellSummary.medianDragBps,
    sellMedianDragPct: bpsToPct(sellSummary.medianDragBps),
    sellModeledCount: sellSummary.measuredCount,
  };
}

export function findOhlcvWindow(
  candleMap: Map<number, OhlcvCandleTuple>,
  tradeEpochSec: number
): {
  c0: OhlcvCandleTuple;
  c1: OhlcvCandleTuple | null;
  c3: OhlcvCandleTuple | null;
  hasExactC1: boolean;
  hasExactC3: boolean;
} | null {
  if (candleMap.size === 0 || !Number.isFinite(tradeEpochSec)) {
    return null;
  }
  const bucketSec = Math.floor(tradeEpochSec / 60) * 60;
  const c0 = candleMap.get(bucketSec);
  if (!c0) {
    return null;
  }
  const c1 = candleMap.get(bucketSec + 60) ?? null;
  const c3 = candleMap.get(bucketSec + 180) ?? null;
  return {
    c0,
    c1,
    c3,
    hasExactC1: Boolean(c1),
    hasExactC3: Boolean(c3),
  };
}

export function computeDelayedTradeOutcome(
  kind: string,
  basePrice: number | null,
  tradeSecIntoMinute: number,
  ohlcvWindow: {
    c0: OhlcvCandleTuple;
    c1: OhlcvCandleTuple | null;
    c3: OhlcvCandleTuple | null;
    hasExactC1: boolean;
    hasExactC3: boolean;
  } | null
): {
  matchMode: "ohlcv_1m" | "unmeasured" | "unpriced";
  delayedPriceBySec: Record<LatencyPresetSeconds, number | null>;
  dragBpsBySec: Record<LatencyPresetSeconds, number | null>;
  candleResolutionBySec: Record<LatencyPresetSeconds, CandleResolutionStatus>;
} {
  if (basePrice === null || !Number.isFinite(basePrice) || basePrice <= 0) {
    return {
      matchMode: "unpriced",
      delayedPriceBySec: { 10: null, 30: null, 60: null, 180: null },
      dragBpsBySec: { 10: null, 30: null, 60: null, 180: null },
      candleResolutionBySec: {
        10: "missing",
        30: "missing",
        60: "missing",
        180: "missing",
      },
    };
  }

  const isBuy = kind === "buy";

  if (ohlcvWindow) {
    const [, , high0, low0, close0] = ohlcvWindow.c0;
    const close1 = ohlcvWindow.c1 ? (ohlcvWindow.c1[4] ?? close0) : close0;
    const close3 = ohlcvWindow.c3 ? (ohlcvWindow.c3[4] ?? close1) : null;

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
            adversePrice = Math.max(basePrice, close3 ?? close1, close1);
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
            adversePrice = Math.min(basePrice, close3 ?? close1, close1);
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
      const b60 = ohlcvWindow.hasExactC1 ? Math.max(b30, rawBps(60)) : null;
      const b180 = ohlcvWindow.hasExactC3
        ? Math.max(b60 ?? b30, rawBps(180))
        : null;

      const applyBps = (bps: number | null) =>
        bps === null
          ? null
          : isBuy
            ? basePrice * (1 + bps / 10_000)
            : basePrice * Math.max(0.05, 1 - bps / 10_000);

      const subMinuteRes: CandleResolutionStatus = ohlcvWindow.hasExactC1
        ? "exact"
        : "carry_forward";

      return {
        matchMode: "ohlcv_1m",
        dragBpsBySec: { 10: b10, 30: b30, 60: b60, 180: b180 },
        delayedPriceBySec: {
          10: applyBps(b10),
          30: applyBps(b30),
          60: applyBps(b60),
          180: applyBps(b180),
        },
        candleResolutionBySec: {
          10: subMinuteRes,
          30: subMinuteRes,
          60: ohlcvWindow.hasExactC1 ? "exact" : "missing",
          180: ohlcvWindow.hasExactC3 ? "exact" : "missing",
        },
      };
    }
  }

  // Never fabricate delay slippage with guessed constants when 1m candles are absent
  return {
    matchMode: "unmeasured",
    dragBpsBySec: { 10: null, 30: null, 60: null, 180: null },
    delayedPriceBySec: { 10: null, 30: null, 60: null, 180: null },
    candleResolutionBySec: {
      10: "missing",
      30: "missing",
      60: "missing",
      180: "missing",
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
  sourceStatus?: WalletSourceStatusInput;
  knownOperator?: KnownOperatorInfo | null;
  fetchedAt?: string;
}): WalletAuditResult {
  const symbolByMint = new Map<string, string>([
    ["So11111111111111111111111111111111111111112", "SOL"],
    ["11111111111111111111111111111111", "SOL"],
    ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "USDC"],
    ["Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", "USDT"],
  ]);

  const pnlStatus: SourceStatus =
    params.sourceStatus?.pnl ?? (params.walletPnl ? "ok" : "missing");
  const tradesStatus: SourceStatus =
    params.sourceStatus?.trades ?? (params.walletTrades ? "ok" : "missing");
  const transfersStatus: SourceStatus =
    params.sourceStatus?.transfers ??
    (params.walletTransfers ? "ok" : "missing");
  const balancesStatus: SourceStatus =
    params.sourceStatus?.balances ?? (params.walletBalances ? "ok" : "missing");

  const pnlAttrs = params.walletPnl?.data?.attributes;
  const realizedPnlUsd =
    pnlStatus === "ok"
      ? parseOptionalNum(pnlAttrs?.total_realized_pnl_usd)
      : null;
  const unrealizedPnlUsd =
    pnlStatus === "ok"
      ? parseOptionalNum(pnlAttrs?.total_unrealized_pnl_usd)
      : null;
  const totalTokens =
    pnlStatus === "ok" ? parseOptionalNum(pnlAttrs?.total_tokens) : null;

  const rawTokenStats = Array.isArray(pnlAttrs?.token_stats)
    ? pnlAttrs.token_stats.filter(
        (s) => Boolean(s && typeof s === "object" && typeof s.address === "string")
      )
    : [];
  for (const s of rawTokenStats) {
    if (s.address && s.symbol) {
      symbolByMint.set(
        s.address,
        sanitizeDisplayText(s.symbol, s.address.slice(0, 6), 16)
      );
    }
  }

  const nonBenchmarkStats = rawTokenStats.filter(
    (s) => !BENCHMARK_MINTS.has(s.address)
  );
  const totalLifetimeSwaps = nonBenchmarkStats.reduce((acc, s) => {
    const buys = Number(s.total_buy_count ?? 0);
    const sells = Number(s.total_sell_count ?? 0);
    return (
      acc +
      (Number.isFinite(buys) ? Math.max(0, buys) : 0) +
      (Number.isFinite(sells) ? Math.max(0, sells) : 0)
    );
  }, 0);
  const maxSingleTokenSwaps = nonBenchmarkStats.reduce((mx, s) => {
    const buys = Number(s.total_buy_count ?? 0);
    const sells = Number(s.total_sell_count ?? 0);
    const tot =
      (Number.isFinite(buys) ? Math.max(0, buys) : 0) +
      (Number.isFinite(sells) ? Math.max(0, sells) : 0);
    return Math.max(mx, tot);
  }, 0);
  const maxSingleTokenBuys = nonBenchmarkStats.reduce((mx, s) => {
    const buys = Number(s.total_buy_count ?? 0);
    return Math.max(mx, Number.isFinite(buys) ? Math.max(0, buys) : 0);
  }, 0);

  const registryOperator =
    params.knownOperator ??
    KNOWN_SOLANA_RELAYERS[params.walletAddress] ??
    KNOWN_AUTOMATED_BOTS[params.walletAddress] ??
    null;

  const balAttrs = params.walletBalances?.data?.attributes;
  const rawBalances = Array.isArray(balAttrs?.balances)
    ? balAttrs.balances.filter(
        (b) => Boolean(b && typeof b === "object" && typeof b.address === "string")
      )
    : [];
  for (const b of rawBalances) {
    if (b.address && b.symbol) {
      symbolByMint.set(
        b.address,
        sanitizeDisplayText(b.symbol, b.address.slice(0, 6), 16)
      );
    }
  }

  const candleMapsByPool = new Map<string, Map<number, OhlcvCandleTuple>>();
  for (const [poolAddr, poolData] of Object.entries(params.ohlcvByPool ?? {})) {
    if (!poolData || typeof poolData !== "object") continue;
    if (poolData.baseAddress && poolData.baseSymbol) {
      symbolByMint.set(
        poolData.baseAddress,
        sanitizeDisplayText(poolData.baseSymbol, poolData.baseAddress.slice(0, 6), 16)
      );
    }
    if (poolData.quoteAddress && poolData.quoteSymbol) {
      symbolByMint.set(
        poolData.quoteAddress,
        sanitizeDisplayText(
          poolData.quoteSymbol,
          poolData.quoteAddress.slice(0, 6),
          16
        )
      );
    }
    candleMapsByPool.set(poolAddr, buildCandleMap(poolData.candles));
  }

  const rawTransfers = Array.isArray(params.walletTransfers?.data)
    ? params.walletTransfers.data.filter(
        (t) => Boolean(t && typeof t === "object" && t.attributes)
      )
    : [];
  for (const t of rawTransfers) {
    if (t.attributes.token_address && t.attributes.symbol) {
      symbolByMint.set(
        t.attributes.token_address,
        sanitizeDisplayText(
          t.attributes.symbol,
          t.attributes.token_address.slice(0, 6),
          16
        )
      );
    }
  }

  const tokenStats = rawTokenStats.filter((s) => !BENCHMARK_MINTS.has(s.address));
  const closedStats = tokenStats.filter((s) => {
    const val = parseOptionalNum(s.realized_pnl_usd);
    return val !== null && Math.abs(val) >= 1;
  });
  const wins = closedStats.filter(
    (s) => (parseOptionalNum(s.realized_pnl_usd) ?? 0) > 0
  );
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
      symbol: sanitizeDisplayText(t.symbol, "TOKEN", 16),
      address: t.address,
      realizedPnlUsd: parseNum(t.realized_pnl_usd),
    }));
  const topLosers = [...sortedByPnl]
    .reverse()
    .filter((t) => parseNum(t.realized_pnl_usd) < 0)
    .slice(0, 3)
    .map((t) => ({
      symbol: sanitizeDisplayText(t.symbol, "TOKEN", 16),
      address: t.address,
      realizedPnlUsd: parseNum(t.realized_pnl_usd),
    }));

  // ex-Top1 skill vs one-hit wonder analysis
  const positiveTokenStats = sortedByPnl.filter(
    (t) => parseNum(t.realized_pnl_usd) > 0
  );
  const sumPositivePnl = positiveTokenStats.reduce(
    (acc, t) => acc + parseNum(t.realized_pnl_usd),
    0
  );
  const bestToken = positiveTokenStats[0] ?? null;
  const bestTokenPnl = bestToken ? parseNum(bestToken.realized_pnl_usd) : null;
  const topTokenSharePct =
    bestTokenPnl !== null && sumPositivePnl > 0
      ? Math.round((bestTokenPnl / sumPositivePnl) * 1000) / 10
      : null;
  const realizedPnlExTop1Usd =
    realizedPnlUsd !== null && bestTokenPnl !== null
      ? realizedPnlUsd - bestTokenPnl
      : realizedPnlUsd;
  const isOneHitWonder = Boolean(
    bestToken &&
      ((topTokenSharePct !== null && topTokenSharePct >= 70) ||
        (realizedPnlUsd !== null &&
          realizedPnlUsd > 0 &&
          realizedPnlExTop1Usd !== null &&
          realizedPnlExTop1Usd <= 0))
  );
  const exTop1: WalletExTop1Summary = {
    topTokenSymbol: bestToken
      ? sanitizeDisplayText(bestToken.symbol, "TOKEN", 16)
      : null,
    topTokenAddress: bestToken?.address ?? null,
    topTokenPnlUsd: bestTokenPnl,
    topTokenSharePct,
    realizedPnlExTop1Usd,
    isOneHitWonder,
    profitableTokenCount: positiveTokenStats.length,
  };

  const totalPortfolioUsd =
    balancesStatus === "ok"
      ? parseOptionalNum(balAttrs?.total_value_usd)
      : null;
  const totalHoldings =
    balancesStatus === "ok"
      ? parseOptionalNum(balAttrs?.total_holdings) ?? rawBalances.length
      : null;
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
    .map((b) => {
      const sym = sanitizeDisplayText(b.symbol, "SPL", 16);
      return {
        symbol: sym,
        name: sanitizeDisplayText(b.name || b.symbol, sym, 40),
        address: b.address,
        valueUsd: parseNum(b.value_usd),
        priceUsd: parseNum(b.price_usd),
        h24ChangePct: parseOptionalNum(b.h24_price_change_percentage),
        reserveUsd: parseOptionalNum(b.total_reserve_in_usd),
      };
    });

  const allWalletTrades = Array.isArray(params.walletTrades?.data)
    ? params.walletTrades.data
    : [];
  const dexReceivedByTxMint = new Map<string, number>();
  const seenCreditTradeIds = new Set<string>();
  for (const item of allWalletTrades) {
    const a = item?.attributes;
    if (!a || a.is_anomalous) continue;
    const itemId = typeof item.id === "string" ? item.id.trim() : "";
    if (itemId) {
      if (seenCreditTradeIds.has(itemId)) continue;
      seenCreditTradeIds.add(itemId);
    }
    const txHash = typeof a.tx_hash === "string" ? a.tx_hash.trim() : "";
    const toMint =
      typeof a.to_token_address === "string" ? a.to_token_address.trim() : "";
    const toAmt = Math.max(0, parseNum(a.to_token_amount));
    if (!txHash || !toMint || BENCHMARK_MINTS.has(toMint) || toAmt <= 0) continue;
    const key = `${txHash}:${toMint}`;
    dexReceivedByTxMint.set(key, (dexReceivedByTxMint.get(key) ?? 0) + toAmt);
  }

  const recentTrades = selectRecentValidWalletTrades(params.walletTrades?.data, 40);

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
    const amt = Math.max(0, parseNum(a.from_token_amount));
    const prev = soldStatsByToken.get(addr);
    soldStatsByToken.set(addr, {
      latestSellMs: Math.max(
        prev?.latestSellMs ?? 0,
        Number.isFinite(ms) ? ms : 0
      ),
      soldAmount: (prev?.soldAmount ?? 0) + amt,
    });
  }

  const inbound = rawTransfers.filter((t) => t.attributes.direction === "in");
  const outbound = rawTransfers.filter((t) => t.attributes.direction === "out");

  const inboundAmountPriorByToken = new Map<string, number>();
  for (const t of inbound) {
    const addr = t.attributes.token_address;
    if (!addr || BENCHMARK_MINTS.has(addr)) continue;
    const soldInfo = soldStatsByToken.get(addr);
    if (!soldInfo) continue;
    const txMs = Date.parse(t.attributes.block_timestamp);
    if (
      Number.isFinite(txMs) &&
      soldInfo.latestSellMs > 0 &&
      txMs > soldInfo.latestSellMs
    ) {
      continue;
    }
    const transferAmt = Math.max(0, parseNum(t.attributes.amount));
    if (transferAmt <= 0) continue;
    const txHash =
      typeof t.attributes.tx_hash === "string" ? t.attributes.tx_hash.trim() : "";
    const key = txHash ? `${txHash}:${addr}` : "";
    const dexCredit = key ? (dexReceivedByTxMint.get(key) ?? 0) : 0;
    let unexplainedAmt = transferAmt;
    if (dexCredit > 0) {
      if (transferAmt <= dexCredit * 1.01) {
        unexplainedAmt = 0;
        dexReceivedByTxMint.set(key, Math.max(0, dexCredit - transferAmt));
      } else {
        unexplainedAmt = Math.max(0, transferAmt - dexCredit);
        dexReceivedByTxMint.set(key, 0);
      }
    }
    if (unexplainedAmt <= 0) continue;
    inboundAmountPriorByToken.set(
      addr,
      (inboundAmountPriorByToken.get(addr) ?? 0) + unexplainedAmt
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
    const secIntoMin = Number.isFinite(epochSec)
      ? ((epochSec % 60) + 60) % 60
      : 0;
    const leg = getTradeTargetLeg(a);
    const volumeUsd = Math.max(0, parseNum(a.volume_in_usd));
    const poolAddr = typeof a.pool_address === "string" ? a.pool_address : "";
    const poolData = params.ohlcvByPool?.[poolAddr];
    const candleMap = candleMapsByPool.get(poolAddr);

    // Require explicit baseAddress match so reversed/unknown pools never distort OHLCV drag
    const poolAligned = Boolean(
      poolData?.baseAddress &&
        leg.tokenAddress &&
        poolData.baseAddress === leg.tokenAddress
    );
    const window =
      poolAligned && candleMap && Number.isFinite(epochSec)
        ? findOhlcvWindow(candleMap, epochSec)
        : null;

    const outcome = computeDelayedTradeOutcome(
      a.kind,
      leg.priceUsd,
      secIntoMin,
      window
    );

    const tokenSymbol =
      symbolByMint.get(leg.tokenAddress) ||
      sanitizeDisplayText(leg.tokenAddress.slice(0, 6), "SPL", 16);

    const rawCandleVol =
      outcome.matchMode === "ohlcv_1m" && window?.c0 ? window.c0[5] : null;
    const candleVolumeUsd =
      typeof rawCandleVol === "number" &&
      Number.isFinite(rawCandleVol) &&
      rawCandleVol > 0
        ? Math.round(rawCandleVol * 100) / 100
        : null;

    return {
      id: item.id || `${a.tx_hash || "tx"}-${idx}`,
      txHash: typeof a.tx_hash === "string" ? a.tx_hash : "",
      timestamp: typeof a.block_timestamp === "string" ? a.block_timestamp : "",
      kind: a.kind === "buy" || a.kind === "sell" ? a.kind : sanitizeDisplayText(a.kind, "swap", 12),
      tokenAddress: leg.tokenAddress,
      tokenSymbol,
      poolAddress: poolAddr,
      poolDex: sanitizeDisplayText(a.pool_dex, "solana", 24),
      volumeUsd,
      walletPriceUsd: leg.priceUsd,
      candleVolumeUsd,
      matchMode: outcome.matchMode,
      delayedPriceBySec: outcome.delayedPriceBySec,
      dragBpsBySec: outcome.dragBpsBySec,
      candleResolutionBySec: outcome.candleResolutionBySec,
    };
  });

  const ohlcvReplays = replays.filter(
    (r) => r.matchMode === "ohlcv_1m" && r.dragBpsBySec[10] !== null
  );
  // Deduplicate multi-leg router splits sharing one txHash before modeling slippage presets
  const uniqueOhlcvReplays = deduplicateReplaysByTx(ohlcvReplays);
  const poolFlow1m = summarizePoolFlowFromReplays(uniqueOhlcvReplays);
  const ohlcvMatchedTrades = ohlcvReplays.length;
  const uniqueMeasuredTxCount = uniqueOhlcvReplays.length;
  const unmeasuredTrades = replays.filter(
    (r) => r.matchMode === "unmeasured"
  ).length;
  // All aligned 1m-OHLCV swaps use the worst-case delay model; unmatched legs stay null
  const modeledTrades = ohlcvMatchedTrades;
  const pricedReplays = replays.filter((r) => r.matchMode !== "unpriced");

  // Summarize modeled drag (median primary + mean fallback) strictly across aligned 1m OHLCV txs
  const latencyPresets: LatencyPresetSummary[] = LATENCY_PRESETS.map(
    ({ delaySec, label }) => {
      const validValues = uniqueOhlcvReplays
        .map((r) => r.dragBpsBySec[delaySec])
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
        .sort((a, b) => a - b);

      const buyValues = uniqueOhlcvReplays
        .filter((r) => r.kind === "buy")
        .map((r) => r.dragBpsBySec[delaySec])
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
        .sort((a, b) => a - b);

      const sellValues = uniqueOhlcvReplays
        .filter((r) => r.kind === "sell")
        .map((r) => r.dragBpsBySec[delaySec])
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
        .sort((a, b) => a - b);

      const exactCandleCount = uniqueOhlcvReplays.filter(
        (r) => r.candleResolutionBySec?.[delaySec] === "exact"
      ).length;
      const carryForwardCount = uniqueOhlcvReplays.filter(
        (r) => r.candleResolutionBySec?.[delaySec] === "carry_forward"
      ).length;

      const buyMedianDragBps = computeMedianBps(buyValues);
      const sellMedianDragBps = computeMedianBps(sellValues);

      if (validValues.length === 0) {
        return {
          delaySec,
          label,
          avgDragBps: null,
          medianDragBps: null,
          medianDragPct: null,
          dragPct: null,
          estimatedCostPer1000Usd: null,
          ohlcvMatchedCount: 0,
          modeledCount: 0,
          exactCandleCount: 0,
          carryForwardCount: 0,
          buyMedianDragBps: null,
          buyMedianDragPct: null,
          buyModeledCount: 0,
          sellMedianDragBps: null,
          sellMedianDragPct: null,
          sellModeledCount: 0,
        };
      }

      const avgDragBps = Math.round(
        validValues.reduce((acc, v) => acc + v, 0) / validValues.length
      );
      const medianDragBps = computeMedianBps(validValues)!;
      const medianDragPct = bpsToPct(medianDragBps)!;

      return {
        delaySec,
        label,
        avgDragBps,
        medianDragBps,
        medianDragPct,
        dragPct: medianDragPct,
        estimatedCostPer1000Usd: Math.round((1000 * medianDragBps) / 10_000),
        ohlcvMatchedCount: ohlcvMatchedTrades,
        modeledCount: validValues.length,
        exactCandleCount,
        carryForwardCount,
        buyMedianDragBps,
        buyMedianDragPct: bpsToPct(buyMedianDragBps),
        buyModeledCount: buyValues.length,
        sellMedianDragBps,
        sellMedianDragPct: bpsToPct(sellMedianDragBps),
        sellModeledCount: sellValues.length,
      };
    }
  );

  // Group multi-hop swap events by txHash before checking burst frequency, fill coverage, and cadence
  const txTimestampsMs = Array.from(
    replays
      .reduce((map, r, idx) => {
        const ms = Date.parse(r.timestamp);
        const key = r.txHash || `row-${idx}`;
        if (Number.isFinite(ms) && !map.has(key)) {
          map.set(key, ms);
        }
        return map;
      }, new Map<string, number>())
      .values()
  ).sort((a, b) => b - a);
  const uniqueRecentTxCount = txTimestampsMs.length;

  const isSprayBot =
    (totalTokens !== null && totalTokens >= 2_500 && totalLifetimeSwaps >= 10_000) ||
    maxSingleTokenSwaps >= 1_000 ||
    maxSingleTokenBuys >= 350;
  const isAutomatedOperator = Boolean(registryOperator || isSprayBot);
  const effectiveOperator: KnownOperatorInfo | null = registryOperator
    ? registryOperator
    : isSprayBot
      ? {
          label: "Automated High-Frequency Bot",
          kind: "repeat_bot",
          canUnmaskRelayer: false,
          totalSwaps: Math.max(maxSingleTokenSwaps, totalLifetimeSwaps),
        }
      : null;

  const effectivePnlStatus: SourceStatus =
    pnlStatus === "ok" && realizedPnlUsd === null ? "invalid_schema" : pnlStatus;

  const usablePoolsSet = new Set(
    replays
      .filter((r) => r.matchMode === "ohlcv_1m" && r.poolAddress)
      .map((r) => r.poolAddress)
  );
  const ohlcvRequested =
    params.sourceStatus?.ohlcvRequested ??
    params.sourceStatus?.ohlcvRequestedPools?.length ??
    Object.keys(params.ohlcvByPool ?? {}).length;
  const ohlcvErroredPools = params.sourceStatus?.ohlcvErroredPools ?? 0;
  const ohlcvUsablePools = usablePoolsSet.size;
  const ohlcvSkippedBudget = Boolean(params.sourceStatus?.ohlcvSkippedBudget);

  const fillCoverageRatio =
    uniqueRecentTxCount > 0 ? uniqueMeasuredTxCount / uniqueRecentTxCount : 0;
  const hasZeroFillCoverage =
    uniqueRecentTxCount > 0 && uniqueMeasuredTxCount === 0;
  const hasLowFillCoverage =
    uniqueRecentTxCount > 0 &&
    uniqueMeasuredTxCount > 0 &&
    fillCoverageRatio < 0.4;

  const hasNoRecentSwaps =
    effectivePnlStatus === "ok" &&
    realizedPnlUsd !== null &&
    tradesStatus === "ok" &&
    recentTrades.length === 0 &&
    totalLifetimeSwaps > 0 &&
    !isAutomatedOperator;
  const hasUnpricedRecentSwaps =
    effectivePnlStatus === "ok" &&
    realizedPnlUsd !== null &&
    tradesStatus === "ok" &&
    recentTrades.length > 0 &&
    pricedReplays.length === 0 &&
    !isAutomatedOperator;
  const isHistoricalOnlyUnavailable = hasNoRecentSwaps || hasUnpricedRecentSwaps;

  const missingSources: string[] = [];
  if (effectivePnlStatus !== "ok")
    missingSources.push(`Wallet PnL (${effectivePnlStatus})`);
  if (tradesStatus !== "ok")
    missingSources.push(`Wallet Trades (${tradesStatus})`);
  if (transfersStatus !== "ok")
    missingSources.push(`Token Transfers (${transfersStatus})`);
  if (balancesStatus !== "ok")
    missingSources.push(`Token Balances (${balancesStatus})`);
  if (ohlcvSkippedBudget) {
    missingSources.push("1m OHLCV (latency budget)");
  }
  if (ohlcvErroredPools > 0) {
    missingSources.push(
      `Pool 1m OHLCV (${ohlcvErroredPools}/${Math.max(ohlcvRequested, ohlcvErroredPools)} failed)`
    );
  }
  if (
    ohlcvRequested > 0 &&
    ohlcvUsablePools < ohlcvRequested &&
    !ohlcvSkippedBudget &&
    ohlcvUsablePools + ohlcvErroredPools < ohlcvRequested
  ) {
    missingSources.push(
      ohlcvUsablePools === 0
        ? "Pool 1m OHLCV (no aligned candles)"
        : `Pool 1m OHLCV (${ohlcvUsablePools}/${ohlcvRequested} pools matched)`
    );
  }
  if (hasZeroFillCoverage) {
    missingSources.push(
      `1m OHLCV Fill Coverage (0/${uniqueRecentTxCount} unique txs matched)`
    );
  } else if (hasLowFillCoverage) {
    missingSources.push(
      `1m OHLCV Fill Coverage (${uniqueMeasuredTxCount}/${uniqueRecentTxCount} unique txs)`
    );
  }
  if (hasNoRecentSwaps) {
    missingSources.push("Recent DEX Swaps (No recent swaps in live window)");
  } else if (hasUnpricedRecentSwaps) {
    missingSources.push(
      "Recent DEX Swaps (Recent swaps found, execution price unavailable)"
    );
  }

  const coverage: WalletCoverage = {
    pnl: effectivePnlStatus,
    trades: tradesStatus,
    transfers: transfersStatus,
    balances: balancesStatus,
    ohlcvRequested,
    ohlcvUsablePools,
    ohlcvErroredPools,
    ohlcvSkippedBudget,
    pricedTradeCount: pricedReplays.length,
    ohlcvMatchedTradeCount: ohlcvMatchedTrades,
    degraded: missingSources.length > 0,
    missingSources,
  };

  let hasBurst = false;
  for (let i = 0; i <= txTimestampsMs.length - 6; i += 1) {
    if (txTimestampsMs[i] - txTimestampsMs[i + 5] < 120_000) {
      hasBurst = true;
      break;
    }
  }

  const spanSeconds =
    txTimestampsMs.length >= 2
      ? Math.max(0, Math.round((txTimestampsMs[0] - txTimestampsMs[txTimestampsMs.length - 1]) / 1_000))
      : null;
  const spanHours =
    spanSeconds !== null ? Math.round((spanSeconds / 3_600) * 100) / 100 : null;
  const estimatedTradesPerDay =
    spanSeconds !== null && spanSeconds >= 3_600 && txTimestampsMs.length >= 2
      ? Math.round((txTimestampsMs.length / (spanSeconds / 86_400)) * 10) / 10
      : null;
  const formattedSpanLabel =
    spanSeconds === null
      ? ""
      : spanSeconds < 120
        ? `${spanSeconds}s`
        : spanSeconds < 7_200
          ? `${Math.max(1, Math.round(spanSeconds / 60))}m`
          : `${(spanSeconds / 3_600).toFixed(1)}h`;

  const uniqueRecentReplays = summarizeUniqueTradeReplays(replays, 30).uniqueReplays;
  let buyTxCount = 0;
  let sellTxCount = 0;
  const distinctTokenAddrs = new Set<string>();
  let latestTradeMs = -1;
  let latestTradeAt: string | null = null;
  for (const r of uniqueRecentReplays) {
    if (r.kind === "buy") buyTxCount += 1;
    else if (r.kind === "sell") sellTxCount += 1;
    if (r.tokenAddress && !BENCHMARK_MINTS.has(r.tokenAddress)) {
      distinctTokenAddrs.add(r.tokenAddress);
    }
    const ms = Date.parse(r.timestamp);
    if (Number.isFinite(ms) && ms > latestTradeMs) {
      latestTradeMs = ms;
      latestTradeAt = r.timestamp;
    }
  }
  const distinctTokenCount = distinctTokenAddrs.size;
  const preset30Meta = latencyPresets.find((p) => p.delaySec === 30);
  const buyDrag30Bps = preset30Meta?.buyMedianDragBps ?? null;
  const buyModeled30 = preset30Meta?.buyModeledCount ?? 0;
  const isSingleTokenNarrow =
    distinctTokenCount === 1 &&
    (spanSeconds === null || spanSeconds < 21_600);
  const isShortSpanSample =
    uniqueRecentTxCount > 0 && (spanSeconds === null || spanSeconds < 3_600);
  const isTooFewObservedBuys = uniqueRecentTxCount > 0 && buyTxCount < 2;
  const isTooFewModeledBuys = uniqueRecentTxCount > 0 && buyModeled30 < 2;
  const isTooFewBuys = isTooFewObservedBuys || isTooFewModeledBuys;
  const isTooFewTxs = uniqueRecentTxCount > 0 && uniqueRecentTxCount < 5;
  const isSmallRecentSample = Boolean(
    uniqueRecentTxCount > 0 &&
      (isTooFewTxs || isSingleTokenNarrow || isShortSpanSample || isTooFewBuys)
  );
  const isHighEntryDrag = Boolean(
    !isAutomatedOperator &&
      buyModeled30 > 0 &&
      buyDrag30Bps !== null &&
      buyDrag30Bps >= 500
  );
  const pricedSellCount = uniqueOhlcvReplays.filter(
    (r) =>
      r.kind === "sell" &&
      typeof r.dragBpsBySec[30] === "number" &&
      Number.isFinite(r.dragBpsBySec[30])
  ).length;
  const isExitUnverified = Boolean(
    !isAutomatedOperator &&
      uniqueRecentTxCount > 0 &&
      (sellTxCount === 0 || pricedSellCount === 0)
  );

  const cadence: WalletCadenceSummary = {
    uniqueTxCount: txTimestampsMs.length,
    spanHours,
    spanSeconds,
    estimatedTradesPerDay,
    totalLifetimeSwaps: Math.max(
      totalLifetimeSwaps,
      effectiveOperator?.totalSwaps ?? 0
    ),
    hasBurst,
    buyTxCount,
    sellTxCount,
    pricedSellCount,
    distinctTokenCount,
    latestTradeAt,
    isSmallRecentSample,
    isExitUnverified,
    isHighEntryDrag,
  };

  const buildPreCopyChecks = (
    overrideMeasuredDelay?: PreCopyCheckItem
  ): WalletAuditResult["preCopyChecks"] => {
    const humanVsBot: PreCopyCheckItem = effectiveOperator
      ? {
          status: "fail",
          headline: effectiveOperator.label,
          detail:
            effectiveOperator.kind === "app_relayer"
              ? `Shared app co-signer across ${effectiveOperator.poolCount ?? "multiple"} pools (${cadence.totalLifetimeSwaps.toLocaleString("en-US")} sampled swaps). Its PnL mixes many end-users, not one human trader.`
              : `Executed ${cadence.totalLifetimeSwaps.toLocaleString("en-US")} swaps in sampled stats (automated bot cadence).`,
        }
      : hasBurst
        ? {
            status: "warn",
            headline: "Burst swap activity detected",
            detail:
              "6+ distinct tx swaps fired under 2 minutes — fast execution required.",
          }
        : isSmallRecentSample
          ? {
              status: "warn",
              headline:
                isTooFewModeledBuys && !isTooFewObservedBuys
                  ? "Insufficient buy-side evidence (verify cadence)"
                  : distinctTokenCount <= 1
                    ? "Narrow 1-token sample (verify cadence)"
                    : "Small recent sample (verify cadence)",
              detail:
                isTooFewModeledBuys && !isTooFewObservedBuys
                  ? `Only ${buyModeled30} of ${buyTxCount} recent buys matched 1m OHLCV candles (<2 modeled buys required for green).`
                  : spanSeconds !== null
                    ? `${uniqueRecentTxCount} unique txs in ${formattedSpanLabel} across ${distinctTokenCount} token${distinctTokenCount === 1 ? "" : "s"} - too narrow to confirm repeatable human copyability.`
                    : `Only ${uniqueRecentTxCount} unique recent tx - too narrow to confirm repeatable human copyability.`,
            }
        : replays.length === 0 && cadence.totalLifetimeSwaps === 0
          ? {
              status: "unavailable",
              headline: "No DEX swap history found",
              detail:
                "Neither lifetime PnL tokens nor recent live DEX swaps recorded any trades for this address.",
            }
          : replays.length === 0
            ? {
                status: "warn",
                headline: "No recent swaps in live window",
                detail: `${cadence.totalLifetimeSwaps.toLocaleString("en-US")} swaps recorded in Top-30 lifetime token stats, but 0 recent swaps returned to verify live cadence.`,
              }
            : pricedReplays.length === 0
              ? {
                  status: "warn",
                  headline: "Recent swaps found, execution price unavailable",
                  detail: `${replays.length} recent swap${replays.length === 1 ? "" : "s"} returned, but none carried valid USD execution pricing to model live copyability.`,
                }
              : {
                status: "pass",
                headline: "Human-paced swap cadence",
                detail: `${cadence.totalLifetimeSwaps > 0 ? `${cadence.totalLifetimeSwaps.toLocaleString("en-US")} sampled swaps` : `${uniqueRecentTxCount} recent txs`} with no automated burst.`,
              };

    const skillVsOneHit: PreCopyCheckItem =
      effectiveOperator?.kind === "app_relayer"
        ? {
            status: "fail",
            headline: "Aggregated operator PnL (not 1 trader)",
            detail: `Headline ${formatCompactUsd(realizedPnlUsd, true)} combines fills from thousands of app users; repeatable skill check does not apply.`,
          }
        : realizedPnlUsd === null
          ? {
              status: "unavailable",
              headline: "Lifetime PnL unavailable",
              detail: "Upstream wallet PnL was not returned.",
            }
          : exTop1.profitableTokenCount === 0 && realizedPnlUsd === 0
            ? {
                status: "unavailable",
                headline: "No profitable closed tokens in sample",
                detail: "0 realized profit across sampled Solana token stats.",
              }
            : realizedPnlUsd < 0
              ? {
                  status: "fail",
                  headline: `Negative realized PnL (${formatCompactUsd(realizedPnlUsd, true)})`,
                  detail: "Lifetime DEX realized PnL is below $0.",
                }
              : exTop1.isOneHitWonder
                ? {
                    status: "warn",
                    headline: `One-hit wonder: ${exTop1.topTokenSharePct?.toFixed(0) ?? ">70"}% from ${formatTicker(exTop1.topTokenSymbol, "1 coin")}`,
                    detail: `Total realized ${formatCompactUsd(realizedPnlUsd, true)} drops to ${formatCompactUsd(exTop1.realizedPnlExTop1Usd, true)} excluding ${formatTicker(exTop1.topTokenSymbol)} (top-30 sampled tokens).`,
                  }
                : {
                    status: "pass",
                    headline: `Diversified across ${exTop1.profitableTokenCount} winners (top-30 sample)`,
                    detail: `Total realized ${formatCompactUsd(realizedPnlUsd, true)} · Ex-Top1 ${formatCompactUsd(exTop1.realizedPnlExTop1Usd, true)} across top-30 sampled tokens.`,
                  };

    const cadenceAndFunding: PreCopyCheckItem = hasBurst
      ? {
          status: "fail",
          headline: `Burst pace: ${txTimestampsMs.length} txs in ${formattedSpanLabel}`,
          detail:
            "6+ distinct transactions landed inside 2 minutes — manual copy-trading cannot match this execution burst.",
        }
      : inboundFundedSymbols.length > 0
        ? {
            status: "warn",
            headline: `Inbound transfers matched sold tokens (${inboundFundedSymbols.slice(0, 3).join(", ")})`,
            detail:
              "Some sold tokens arrived via wallet transfers prior to recent sells rather than clean standalone DEX buys; verify token origin before following.",
          }
        : isSmallRecentSample
          ? {
              status: "warn",
              headline:
                isTooFewModeledBuys && !isTooFewObservedBuys
                  ? `Only ${buyModeled30} modeled buy${buyModeled30 === 1 ? "" : "s"} across ${buyTxCount} observed buys (narrow sample)`
                  : spanSeconds !== null
                    ? `${txTimestampsMs.length} unique txs in ${formattedSpanLabel} (narrow sample)`
                    : `Only ${uniqueRecentTxCount} recent tx (narrow sample)`,
              detail:
                isTooFewModeledBuys && !isTooFewObservedBuys
                  ? `Only ${buyModeled30} of ${buyTxCount} recent buys had 1m OHLCV coverage; buy-side entry drag cannot be confirmed for green copyability.`
                  : estimatedTradesPerDay !== null
                    ? `Approx. ${estimatedTradesPerDay.toFixed(1)} txs/day across ${distinctTokenCount} token${distinctTokenCount === 1 ? "" : "s"} - sample too narrow for green copyability.`
                    : "Recent sample is under 1 hour or has fewer than 2 txs; daily trade rate is not extrapolated.",
            }
          : isExitUnverified
            ? {
                status: "warn",
                headline: "Exit unverified (0 measured sells)",
                detail:
                  sellTxCount === 0
                    ? `${buyTxCount} recent buy${buyTxCount === 1 ? "" : "s"} and 0 sells; exit slippage and profit realization cannot be verified.`
                    : "Recent sells lacked aligned 1m pool candles; exit slippage cannot be verified.",
              }
          : spanSeconds !== null
            ? {
                status: "pass",
                headline: `${txTimestampsMs.length} unique txs across ${formattedSpanLabel}`,
                detail:
                  estimatedTradesPerDay !== null
                    ? `Approx. ${estimatedTradesPerDay.toFixed(1)} txs/day pace · No inbound dump matches.`
                    : "Short recent window (<1h); no inbound dump matches.",
              }
          : {
              status: "unavailable",
              headline: "Recent swap cadence sparse",
              detail: "Too few recent unique swaps to compute time span.",
            };

    const preset30 = latencyPresets.find((p) => p.delaySec === 30);
    const drag30Val = preset30?.medianDragBps ?? preset30?.avgDragBps ?? null;
    const measuredDelay: PreCopyCheckItem = overrideMeasuredDelay
      ? overrideMeasuredDelay
      : uniqueRecentTxCount === 0
        ? {
            status: "unavailable",
            headline: "No recent swaps to model delay",
            detail:
              "0 recent DEX swaps returned in CoinGecko's live window; latency drag cannot be modeled.",
          }
        : uniqueMeasuredTxCount === 0 || drag30Val === null
          ? {
              status: "unavailable",
              headline: "No 1m candles matched recent swaps",
              detail: `${unmeasuredTrades} recent swap legs fell outside CoinGecko's 1m OHLCV window. We show "No 1m candle" instead of guessing.`,
            }
          : hasLowFillCoverage
            ? {
                status: drag30Val >= 400 ? "fail" : "warn",
                headline: `+30s median modeled drag: -${(drag30Val / 100).toFixed(2)}% (low sample n=${uniqueMeasuredTxCount}/${uniqueRecentTxCount} txs)`,
                detail: `Only ${uniqueMeasuredTxCount} of ${uniqueRecentTxCount} unique txs matched 1m OHLCV candles (${Math.round(fillCoverageRatio * 100)}%). Green status withheld until >=40% of recent txs match.`,
              }
            : {
                status: drag30Val >= 400 ? "fail" : drag30Val >= 275 ? "warn" : "pass",
                headline: `+30s median modeled drag: -${(drag30Val / 100).toFixed(2)}% (n=${uniqueMeasuredTxCount}/${uniqueRecentTxCount} txs)`,
                detail: `Modeled conservative 1m drag (incl. 35 bps fee floor) from aligned CoinGecko 1m pool candles (${unmeasuredTrades} unmatched legs excluded).`,
              };

    return {
      humanVsBot,
      skillVsOneHit,
      cadenceAndFunding,
      measuredDelay,
    };
  };

  // Fail-closed Copyability Score: require valid PnL, valid Trades, finite realized PnL,
  // and either >=1 priced swap OR an automated bot/relayer flag
  const hasCoreCoverage =
    effectivePnlStatus === "ok" &&
    realizedPnlUsd !== null &&
    tradesStatus === "ok" &&
    (pricedReplays.length > 0 || isAutomatedOperator);

  if (!hasCoreCoverage) {
    const insufficientFlags: string[] = [];
    if (effectivePnlStatus !== "ok" || tradesStatus !== "ok") {
      insufficientFlags.push(
        `Insufficient upstream data (${missingSources.join(", ")}) to score copyability safely`
      );
    } else if (hasNoRecentSwaps) {
      insufficientFlags.push(
        "No recent swaps in live window; current copyability unavailable (historical PnL shown below)"
      );
    } else if (hasUnpricedRecentSwaps) {
      insufficientFlags.push(
        "Recent swaps found, execution price unavailable; current copyability unavailable"
      );
    } else if (replays.length === 0) {
      insufficientFlags.push(
        "No DEX swap history available to score copyability safely"
      );
    } else {
      insufficientFlags.push(
        "Recent DEX swaps lacked valid USD fill pricing to model execution delay"
      );
    }
    if (inboundFundedSymbols.length > 0) {
      insufficientFlags.push(
        `Inbound token transfers matched sold tokens (${inboundFundedSymbols.slice(0, 3).join(", ")})`
      );
    }

    return {
      walletAddress: params.walletAddress,
      fetchedAt: params.fetchedAt ?? new Date().toISOString(),
      copyabilityScore: null,
      verdictLabel: isHistoricalOnlyUnavailable
        ? "Current copyability unavailable · Historical Only"
        : "Insufficient Data",
      verdictTone: "neutral",
      knownOperator: effectiveOperator,
      coverage,
      flags: insufficientFlags,
      scoreBreakdown: [],
      exTop1,
      cadence,
      preCopyChecks: buildPreCopyChecks(),
      lifetime: {
        realizedPnlUsd,
        unrealizedPnlUsd,
        totalTokens: totalTokens !== null ? Math.round(totalTokens) : null,
        winRatePct,
        closedTokenCount: closedStats.length,
        topWinners,
        topLosers,
      },
      portfolio: {
        totalValueUsd: totalPortfolioUsd,
        totalHoldings: totalHoldings !== null ? Math.round(totalHoldings) : null,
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
      uniqueRecentTxCount,
      uniqueMeasuredTxCount,
      ohlcvMatchedTrades,
      unmeasuredTrades,
      modeledTrades,
      replays,
    };
  }

  let score = 82;
  const flags: string[] = [];
  const scoreBreakdown: ScoreBreakdownItem[] = [{ label: "Base Score", delta: 82 }];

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

  if (realizedPnlUsd !== null && realizedPnlUsd < 0) {
    score -= 20;
    scoreBreakdown.push({ label: "Negative lifetime realized PnL", delta: -20 });
    flags.push("Negative lifetime realized PnL on Solana");
  }

  const preset30Summary = latencyPresets.find((p) => p.delaySec === 30);
  const drag30 =
    preset30Summary?.medianDragBps ?? preset30Summary?.avgDragBps ?? null;
  if (drag30 !== null) {
    if (drag30 >= 400) {
      score -= 22;
      scoreBreakdown.push({
        label: "Severe +30s modeled drag (conservative 1m heuristic)",
        delta: -22,
      });
      flags.push(
        `Severe +30s modeled median drag (-${(drag30 / 100).toFixed(2)}% across ${uniqueMeasuredTxCount} unique txs)`
      );
    } else if (drag30 >= 275) {
      score -= 10;
      scoreBreakdown.push({
        label: "Elevated +30s modeled drag (conservative 1m heuristic)",
        delta: -10,
      });
      flags.push(
        `Elevated +30s modeled median drag (-${(drag30 / 100).toFixed(2)}% across ${uniqueMeasuredTxCount} unique txs)`
      );
    }
  }

  if (
    balancesStatus === "ok" &&
    totalPortfolioUsd !== null &&
    thinLiquidityCount >= 2 &&
    totalPortfolioUsd >= 100 &&
    thinLiquidityValueUsd >= totalPortfolioUsd * 0.25
  ) {
    score -= 10;
    scoreBreakdown.push({
      label: "Portfolio concentrated in low-LP pools (<$10K)",
      delta: -10,
    });
    flags.push(
      `${thinLiquidityCount} holdings (>=25% of portfolio) sit in low-liquidity pools (<$10K reserve)`
    );
  }

  if (
    winRatePct !== null &&
    winRatePct >= 55 &&
    realizedPnlUsd !== null &&
    realizedPnlUsd > 0 &&
    !isAutomatedOperator
  ) {
    score += 8;
    scoreBreakdown.push({
      label: "Strong win rate & profitable lifetime",
      delta: 8,
    });
  }

  if (exTop1.isOneHitWonder && !isAutomatedOperator) {
    score -= 15;
    scoreBreakdown.push({
      label: `One-hit wonder (${exTop1.topTokenSharePct?.toFixed(0) ?? ">70"}% from ${formatTicker(exTop1.topTokenSymbol, "top token")})`,
      delta: -15,
    });
    flags.push(
      `One-hit wonder: ${exTop1.topTokenSharePct?.toFixed(0) ?? ">70"}% of positive top-30 PnL came from ${formatTicker(exTop1.topTokenSymbol)} (ex-Top1: ${formatCompactUsd(exTop1.realizedPnlExTop1Usd, true)})`
    );
  }

  if (hasBurst) {
    score -= 25;
    scoreBreakdown.push({
      label: "6+ distinct tx swaps inside 2 minutes",
      delta: -25,
    });
    flags.push(
      "High-frequency burst detected (6+ distinct tx swaps under 2 minutes)"
    );
  } else if (isSmallRecentSample && !isAutomatedOperator) {
    flags.push(
      isTooFewModeledBuys && !isTooFewObservedBuys
        ? `Insufficient buy-side evidence (${buyModeled30} modeled buy${buyModeled30 === 1 ? "" : "s"} across ${buyTxCount} observed buys) - verify entry slippage before copying`
        : `Narrow recent sample (${uniqueRecentTxCount} tx${uniqueRecentTxCount === 1 ? "" : "s"}${formattedSpanLabel ? ` in ${formattedSpanLabel}` : ""}, ${distinctTokenCount} token${distinctTokenCount === 1 ? "" : "s"}) - verify repeat behavior before copying`
    );
  }

  const clampedScore = Math.max(5, Math.min(98, Math.round(score)));
  let copyabilityScore = clampedScore;
  let verdictTone: "green" | "amber" | "red";
  let verdictLabel: string;

  if (effectiveOperator) {
    const cap = effectiveOperator.kind === "app_relayer" ? 12 : 20;
    copyabilityScore = Math.min(cap, clampedScore);
    if (copyabilityScore < clampedScore) {
      scoreBreakdown.push({
        label:
          effectiveOperator.kind === "app_relayer"
            ? "Hard cap: Shared App Relayer"
            : "Hard cap: Multi-pool / HFT Bot",
        delta: copyabilityScore - clampedScore,
      });
    }
    verdictTone = "red";
    verdictLabel =
      effectiveOperator.kind === "app_relayer"
        ? "Do Not Copy · App Relayer"
        : "Do Not Copy · Automated Bot";
    flags.unshift(
      effectiveOperator.kind === "app_relayer"
        ? `Not a trader: ${effectiveOperator.label} co-signs orders for many app users across ${effectiveOperator.poolCount ?? "multiple"} pools.`
        : `Automated operator: ${cadence.totalLifetimeSwaps.toLocaleString("en-US")} sampled swaps cannot be copied manually.`
    );
  } else if (coverage.degraded) {
    const maxCap = 69;
    copyabilityScore = Math.min(maxCap, clampedScore);
    if (clampedScore > maxCap) {
      scoreBreakdown.push({
        label: "Partial coverage cap (incomplete 1m candle / upstream checks)",
        delta: copyabilityScore - clampedScore,
      });
    }
    verdictTone = copyabilityScore >= 45 ? "amber" : "red";
    verdictLabel =
      copyabilityScore >= 45
        ? "Partial Coverage · Verify Manually"
        : "Uncopyable / High Risk";
    flags.unshift(
      `Partial upstream coverage (${coverage.missingSources.join(", ")}); green Copyable status withheld`
    );
  } else if (
    exTop1.isOneHitWonder &&
    exTop1.realizedPnlExTop1Usd !== null &&
    exTop1.realizedPnlExTop1Usd <= 0
  ) {
    copyabilityScore = Math.min(68, clampedScore);
    if (copyabilityScore < clampedScore) {
      scoreBreakdown.push({
        label: "Amber cap: Negative PnL excluding #1 token",
        delta: copyabilityScore - clampedScore,
      });
    }
    verdictTone = copyabilityScore >= 45 ? "amber" : "red";
    verdictLabel = "One-Hit Wonder · Verify Before Copying";
  } else if (
    isSmallRecentSample &&
    (clampedScore > 68 || (inboundFundedSymbols.length === 0 && !hasBurst))
  ) {
    copyabilityScore = Math.min(68, clampedScore);
    if (copyabilityScore < clampedScore) {
      scoreBreakdown.push({
        label:
          isTooFewModeledBuys && !isTooFewObservedBuys
            ? "Amber cap: <2 modeled buys with 1m OHLCV coverage"
            : "Amber cap: Narrow recent sample (verify before copying)",
        delta: copyabilityScore - clampedScore,
      });
    }
    verdictTone = copyabilityScore >= 45 ? "amber" : "red";
    verdictLabel = "Narrow Sample · Verify Before Copying";
  } else if (isExitUnverified && (clampedScore > 68 || (inboundFundedSymbols.length === 0 && !hasBurst))) {
    copyabilityScore = Math.min(68, clampedScore);
    if (copyabilityScore < clampedScore) {
      scoreBreakdown.push({
        label: "Amber cap: Exit unverified (0 measured sells)",
        delta: copyabilityScore - clampedScore,
      });
    }
    verdictTone = copyabilityScore >= 45 ? "amber" : "red";
    verdictLabel = "Exit Unverified · Verify Before Copying";
    flags.push(
      sellTxCount === 0
        ? `Exit unverified (0 measured sells across ${buyTxCount} recent buy${buyTxCount === 1 ? "" : "s"})`
        : "Exit unverified (0 measured sell fills with 1m OHLCV candles)"
    );
  } else if (
    isHighEntryDrag &&
    (clampedScore > 68 || (inboundFundedSymbols.length === 0 && !hasBurst))
  ) {
    copyabilityScore = Math.min(68, clampedScore);
    if (copyabilityScore < clampedScore) {
      scoreBreakdown.push({
        label: "Amber cap: High +30s buy-entry drag (>=5.00%)",
        delta: copyabilityScore - clampedScore,
      });
    }
    verdictTone = copyabilityScore >= 45 ? "amber" : "red";
    verdictLabel = "High Entry Drag · Verify Before Copying";
    flags.push(
      `High +30s buy-entry median drag (-${((buyDrag30Bps ?? 0) / 100).toFixed(2)}% across ${buyModeled30} buy${buyModeled30 === 1 ? "" : "s"})`
    );
  } else {
    verdictTone =
      copyabilityScore >= 70 ? "green" : copyabilityScore >= 45 ? "amber" : "red";
    if (verdictTone === "green") {
      verdictLabel = "Copyable Cadence";
    } else if (verdictTone === "amber") {
      const candidates: Array<{ penalty: number; label: string }> = [
        {
          penalty:
            inboundFundedSymbols.length > 0
              ? Math.min(30, inboundFundedSymbols.length * 15)
              : 0,
          label: "Transfer-Funded Sells · Verify Before Copying",
        },
        {
          penalty: hasBurst ? 25 : 0,
          label: "Burst Cadence · Verify Before Copying",
        },
        {
          penalty:
            drag30 !== null && drag30 >= 400
              ? 22
              : drag30 !== null && drag30 >= 275
                ? 10
                : 0,
          label: "High Latency Friction",
        },
        {
          penalty: realizedPnlUsd !== null && realizedPnlUsd < 0 ? 20 : 0,
          label: "Negative Realized PnL · Verify Before Copying",
        },
        {
          penalty: exTop1.isOneHitWonder ? 15 : 0,
          label: "One-Hit Wonder · Verify Before Copying",
        },
        {
          penalty:
            balancesStatus === "ok" &&
            totalPortfolioUsd !== null &&
            thinLiquidityCount >= 2 &&
            totalPortfolioUsd >= 100 &&
            thinLiquidityValueUsd >= totalPortfolioUsd * 0.25
              ? 10
              : 0,
          label: "Thin-LP Exposure · Verify Before Copying",
        },
      ];
      candidates.sort((a, b) => b.penalty - a.penalty);
      verdictLabel =
        candidates[0] && candidates[0].penalty > 0
          ? candidates[0].label
          : "Caution · Verify Before Copying";
    } else {
      verdictLabel = "Uncopyable / High Risk";
    }
  }

  if (flags.length === 0) {
    flags.push("Human-paced swap spacing with diversified realized PnL");
  }

  return {
    walletAddress: params.walletAddress,
    fetchedAt: params.fetchedAt ?? new Date().toISOString(),
    copyabilityScore,
    verdictLabel,
    verdictTone,
    knownOperator: effectiveOperator,
    coverage,
    flags,
    scoreBreakdown,
    exTop1,
    cadence,
    preCopyChecks: buildPreCopyChecks(),
    lifetime: {
      realizedPnlUsd,
      unrealizedPnlUsd,
      totalTokens: totalTokens !== null ? Math.round(totalTokens) : null,
      winRatePct,
      closedTokenCount: closedStats.length,
      topWinners,
      topLosers,
    },
    portfolio: {
      totalValueUsd: totalPortfolioUsd,
      totalHoldings: totalHoldings !== null ? Math.round(totalHoldings) : null,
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
    poolFlow1m,
    recentTradesCount: replays.length,
    uniqueRecentTxCount,
    uniqueMeasuredTxCount,
    ohlcvMatchedTrades,
    unmeasuredTrades,
    modeledTrades,
    replays,
  };
}

/**
 * Parses a comma-separated `?compare=` URL query parameter into distinct trimmed
 * values, capped at `maxCount` (default 3). Preserves invalid strings so the UI
 * can show explicit per-slot validation feedback instead of silently dropping them.
 */
export function parseCompareAddressesParam(
  raw: string | null | undefined,
  maxCount = 3
): string[] {
  if (!raw || typeof raw !== "string") {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    const dedupKey = isValidSolDomain(trimmed) ? trimmed.toLowerCase() : trimmed;
    if (!trimmed || seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    out.push(isValidSolDomain(trimmed) ? trimmed.toLowerCase() : trimmed);
    if (out.length >= maxCount) break;
  }
  return out;
}

export interface WalletCompareEntry {
  walletAddress: string;
  rank: number;
  eligibleWinner: boolean;
  copyabilityScore: number | null;
  delayAdjustedScore?: number | null;
  effectiveTone?: WalletAuditResult["verdictTone"];
  verdictTone: WalletAuditResult["verdictTone"];
  verdictLabel: string;
  selectedDelayDragBps: number | null;
  selectedDelayMeanDragBps?: number | null;
  selectedDelayDragPct: number | null;
  worstTradeDragBps: number | null;
  worstTradeSymbol: string | null;
  exTop1PnlUsd: number | null;
  realizedPnlUsd: number | null;
  uniqueMeasuredTxCount: number;
  uniqueRecentTxCount: number;
  disqualifyReason: string | null;
}

export interface WalletCompareRanking {
  delaySec: LatencyPresetSeconds;
  winnerAddress: string | null;
  winnerReason: string;
  entries: WalletCompareEntry[];
}

function formatDelayPresetLabel(delaySec: LatencyPresetSeconds): string {
  return LATENCY_PRESETS.find((p) => p.delaySec === delaySec)?.label ?? `+${delaySec}s`;
}

function getCompareToneRank(tone: WalletAuditResult["verdictTone"]): number {
  switch (tone) {
    case "green":
      return 3;
    case "amber":
      return 2;
    case "neutral":
      return 1;
    default:
      return 0;
  }
}

function dragPenaltyForBps(dragBps: number | null): number {
  if (dragBps === null || !Number.isFinite(dragBps)) return 0;
  if (dragBps >= 400) return 22;
  if (dragBps >= 275) return 10;
  return 0;
}

/**
 * Ranks 2-3 audited Solana wallets head-to-head for manual copy-trading at
 * `delaySec` using median modeled drag. Fail-closed: automated operators, shared
 * relayers, degraded wallets, red (<45) wallets, and wallets lacking 1m candle
 * data at `delaySec` are never crowned as a winner.
 */
export function rankComparedWallets(
  audits: WalletAuditResult[],
  delaySec: LatencyPresetSeconds = 30
): WalletCompareRanking {
  const deduped: WalletAuditResult[] = [];
  const seen = new Set<string>();
  for (const audit of audits) {
    if (!audit?.walletAddress || seen.has(audit.walletAddress)) continue;
    seen.add(audit.walletAddress);
    deduped.push(audit);
  }

  const delayLabel = formatDelayPresetLabel(delaySec);

  const rawEntries: Array<
    WalletCompareEntry & { _sortTone: WalletAuditResult["verdictTone"] }
  > = deduped.map((audit) => {
    const preset30 = audit.latencyPresets.find((p) => p.delaySec === 30);
    const summary30 = summarizeUniqueTradeReplays(audit.replays, 30);
    const drag30Bps =
      preset30?.medianDragBps ?? summary30.medianDragBps ?? preset30?.avgDragBps ?? null;

    const preset = audit.latencyPresets.find((p) => p.delaySec === delaySec);
    const replaySummary = summarizeUniqueTradeReplays(audit.replays, delaySec);
    const selectedDelayDragBps =
      preset?.medianDragBps ?? replaySummary.medianDragBps ?? preset?.avgDragBps ?? null;
    const selectedDelayMeanDragBps = preset?.avgDragBps ?? null;
    const selectedDelayDragPct =
      selectedDelayDragBps !== null
        ? Math.round((selectedDelayDragBps / 100) * 100) / 100
        : preset?.dragPct ?? null;

    const horizonSellModeledCount: number | null =
      typeof preset?.sellModeledCount === "number"
        ? preset.sellModeledCount
        : replaySummary.measuredCount > 0
          ? summarizeUniqueTradeReplays(audit.replays, delaySec, "sell").measuredCount
          : null;
    const isHorizonExitUnverified = horizonSellModeledCount === 0;

    let delayAdjustedScore: number | null = audit.copyabilityScore;
    let effectiveTone = audit.verdictTone;
    if (
      audit.copyabilityScore !== null &&
      !audit.knownOperator &&
      !audit.coverage.degraded &&
      selectedDelayDragBps !== null
    ) {
      const shifted = Math.max(
        5,
        Math.min(
          98,
          audit.copyabilityScore +
            dragPenaltyForBps(drag30Bps) -
            dragPenaltyForBps(selectedDelayDragBps)
        )
      );
      const isOneHitCapped =
        audit.exTop1.isOneHitWonder &&
        audit.exTop1.realizedPnlExTop1Usd !== null &&
        audit.exTop1.realizedPnlExTop1Usd <= 0;
      const isNarrowCapped = Boolean(audit.cadence.isSmallRecentSample);
      const isHorizonTooFewModeledBuys = Boolean(
        audit.uniqueRecentTxCount > 0 &&
          !audit.knownOperator &&
          !audit.coverage.degraded &&
          typeof preset?.buyModeledCount === "number" &&
          preset.buyModeledCount < 2
      );
      const isExitUnverifiedCapped = Boolean(
        audit.cadence.isExitUnverified ||
          isHorizonExitUnverified ||
          (audit.cadence.sellTxCount === 0 && (audit.cadence.buyTxCount ?? 0) > 0)
      );
      const isHorizonHighEntryDrag = Boolean(
        typeof preset?.buyMedianDragBps === "number" &&
          Number.isFinite(preset.buyMedianDragBps) &&
          preset.buyMedianDragBps >= 500 &&
          (preset.buyModeledCount ?? 0) > 0
      );
      const isBuyDragCapped = Boolean(
        audit.cadence.isHighEntryDrag || isHorizonHighEntryDrag
      );
      delayAdjustedScore =
        isOneHitCapped ||
        isNarrowCapped ||
        isHorizonTooFewModeledBuys ||
        isExitUnverifiedCapped ||
        isBuyDragCapped
          ? Math.min(68, shifted)
          : shifted;
      if (effectiveTone !== "neutral") {
        effectiveTone =
          delayAdjustedScore >= 70
            ? "green"
            : delayAdjustedScore >= 45
              ? "amber"
              : "red";
      }
    }

    const isHorizonTooFewModeledBuysVerdict = Boolean(
      audit.uniqueRecentTxCount > 0 &&
        !audit.knownOperator &&
        !audit.coverage.degraded &&
        typeof preset?.buyModeledCount === "number" &&
        preset.buyModeledCount < 2
    );
    const isHorizonBuyDragVerdict = Boolean(
      typeof preset?.buyMedianDragBps === "number" &&
        Number.isFinite(preset.buyMedianDragBps) &&
        preset.buyMedianDragBps >= 500 &&
        (preset.buyModeledCount ?? 0) > 0
    );
    const effectiveVerdictLabel =
      isHorizonExitUnverified &&
      !audit.knownOperator &&
      !audit.coverage.degraded &&
      audit.verdictTone === "green"
        ? "Exit Unverified · Verify Before Copying"
        : isHorizonTooFewModeledBuysVerdict &&
            audit.verdictTone === "green"
          ? "Narrow Sample · Verify Before Copying"
          : isHorizonBuyDragVerdict &&
              !audit.knownOperator &&
              !audit.coverage.degraded &&
              audit.verdictTone === "green"
            ? "High Entry Drag · Verify Before Copying"
            : audit.verdictLabel;

    const effectiveScore = delayAdjustedScore ?? audit.copyabilityScore;
    const eligibleWinner =
      audit.copyabilityScore !== null &&
      audit.copyabilityScore >= 45 &&
      audit.verdictTone !== "red" &&
      audit.verdictTone !== "neutral" &&
      effectiveScore !== null &&
      effectiveScore >= 45 &&
      effectiveTone !== "red" &&
      !audit.knownOperator &&
      !audit.coverage.degraded &&
      selectedDelayDragBps !== null;

    let disqualifyReason: string | null = null;
    if (audit.knownOperator) {
      disqualifyReason =
        audit.knownOperator.kind === "app_relayer"
          ? "Shared app relayer (not 1 human wallet)"
          : "Automated / HFT bot operator";
    } else if (audit.copyabilityScore === null || audit.verdictTone === "neutral") {
      disqualifyReason = "Insufficient verified swap/PnL coverage";
    } else if (audit.coverage.degraded) {
      disqualifyReason =
        audit.coverage.missingSources.length > 0
          ? `Incomplete coverage (${audit.coverage.missingSources[0]})`
          : "Incomplete verification coverage";
    } else if (selectedDelayDragBps === null) {
      disqualifyReason = `No 1m candle data at ${delayLabel}`;
    } else if (audit.verdictTone === "red" || audit.copyabilityScore < 45) {
      disqualifyReason = "Uncopyable / high-risk verdict (<45/100)";
    } else if (effectiveScore !== null && effectiveScore < 45) {
      disqualifyReason = `Uncopyable at ${delayLabel} (${effectiveScore}/100)`;
    }

    return {
      walletAddress: audit.walletAddress,
      rank: 0,
      eligibleWinner,
      copyabilityScore: audit.copyabilityScore,
      delayAdjustedScore,
      effectiveTone,
      verdictTone: audit.verdictTone,
      verdictLabel: effectiveVerdictLabel,
      selectedDelayDragBps,
      selectedDelayMeanDragBps,
      selectedDelayDragPct,
      worstTradeDragBps: replaySummary.worst?.dragBps ?? null,
      worstTradeSymbol: replaySummary.worst?.tokenSymbol ?? null,
      exTop1PnlUsd: audit.exTop1.realizedPnlExTop1Usd,
      realizedPnlUsd: audit.lifetime.realizedPnlUsd,
      uniqueMeasuredTxCount: audit.uniqueMeasuredTxCount,
      uniqueRecentTxCount: audit.uniqueRecentTxCount,
      disqualifyReason,
      _sortTone: effectiveTone,
    };
  });

  rawEntries.sort((a, b) => {
    if (a.eligibleWinner !== b.eligibleWinner) {
      return a.eligibleWinner ? -1 : 1;
    }
    const toneDiff =
      getCompareToneRank(b._sortTone) - getCompareToneRank(a._sortTone);
    if (toneDiff !== 0) return toneDiff;

    const scoreA = a.delayAdjustedScore ?? a.copyabilityScore ?? -1;
    const scoreB = b.delayAdjustedScore ?? b.copyabilityScore ?? -1;
    if (scoreB !== scoreA) return scoreB - scoreA;

    const dragA = a.selectedDelayDragBps ?? Number.POSITIVE_INFINITY;
    const dragB = b.selectedDelayDragBps ?? Number.POSITIVE_INFINITY;
    if (dragA !== dragB) return dragA - dragB;

    const exTopA = a.exTop1PnlUsd ?? Number.NEGATIVE_INFINITY;
    const exTopB = b.exTop1PnlUsd ?? Number.NEGATIVE_INFINITY;
    if (exTopB !== exTopA) return exTopB - exTopA;

    const pnlA = a.realizedPnlUsd ?? Number.NEGATIVE_INFINITY;
    const pnlB = b.realizedPnlUsd ?? Number.NEGATIVE_INFINITY;
    if (pnlB !== pnlA) return pnlB - pnlA;

    return a.walletAddress.localeCompare(b.walletAddress);
  });

  const entries: WalletCompareEntry[] = rawEntries.map((raw, idx) => {
    const { _sortTone, ...entry } = raw;
    void _sortTone;
    return {
      ...entry,
      rank: idx + 1,
    };
  });

  if (entries.length < 2) {
    return {
      delaySec,
      winnerAddress: null,
      winnerReason:
        entries.length === 0
          ? "Add 2 to 3 Solana wallets to compare head-to-head."
          : "Add at least 1 more valid Solana wallet to crown a Head-to-Head Pick.",
      entries,
    };
  }

  const top = entries[0];
  if (!top.eligibleWinner) {
    return {
      delaySec,
      winnerAddress: null,
      winnerReason:
        "No clean copyable winner in this set. Every compared wallet is flagged high-risk, automated, or lacks verified data.",
      entries,
    };
  }

  let winnerReason: string;
  if (!entries[1].eligibleWinner) {
    const topScore = top.delayAdjustedScore ?? top.copyabilityScore;
    winnerReason =
      top.effectiveTone === "green"
        ? `Only clean copyable candidate (${topScore}/100 ${top.verdictLabel}); other compared wallet(s) disqualified (${entries[1].disqualifyReason}).`
        : `Highest non-disqualified score in this set (${topScore}/100 ${top.verdictLabel}, amber caution); other compared wallet(s) disqualified (${entries[1].disqualifyReason}).`;
  } else {
    const runner = entries[1];
    const topScore = top.delayAdjustedScore ?? top.copyabilityScore;
    const runnerScore = runner.delayAdjustedScore ?? runner.copyabilityScore;
    const parts = [
      `Highest Copyability at ${delayLabel} (${topScore} vs ${runnerScore}/100, ${top.verdictLabel})`,
    ];
    if (
      top.selectedDelayDragPct !== null &&
      runner.selectedDelayDragPct !== null
    ) {
      parts.push(
        `-${top.selectedDelayDragPct.toFixed(2)}% vs -${runner.selectedDelayDragPct.toFixed(2)}% median modeled drag`
      );
    } else if (top.selectedDelayDragPct !== null) {
      parts.push(
        `modeled -${top.selectedDelayDragPct.toFixed(2)}% median drag at ${delayLabel}`
      );
    }
    if (top.verdictTone === "green" && runner.verdictTone === "amber") {
      parts.push("verified green cadence over amber caution");
    }
    winnerReason = `${parts.join("; ")}.`;
  }

  return {
    delaySec,
    winnerAddress: top.walletAddress,
    winnerReason,
    entries,
  };
}

export type TickDelayHorizon = 2 | 5 | 10;

export interface TickDelayMatch {
  delaySec: TickDelayHorizon;
  matchType: "same_side" | "any_side" | "no_trade_in_window" | "incomplete_tape";
  refPriceUsd: number | null;
  dragBps: number | null;
  refTxHash: string | null;
  refTimestampSec: number | null;
  actualLagSec: number | null;
  slotGap: number | null;
}

export interface TickReplayResult {
  txHash: string;
  poolAddress: string;
  swapTimestampSec: number;
  swapBlockNumber: number | null;
  kind: "buy" | "sell";
  walletPriceUsd: number;
  poolTradesScanned: number;
  truncated: boolean;
  windowIncomplete: boolean;
  partial: boolean;
  pagesFetched: number;
  targetTxFound: boolean;
  horizons: Record<TickDelayHorizon, TickDelayMatch>;
}

/**
 * Computes on-demand second-level (+2s / +5s / +10s) tick tape copy fills from CoinGecko
 * /pools/{pool}/trades/range, preferring same-side fills within [t+D, t+D+15s].
 */
export function computeTickDelayReplay(params: {
  txHash: string;
  swapTimestampSec: number;
  kind: "buy" | "sell";
  tokenAddress: string;
  walletAddress: string;
  walletPriceUsd: number;
  poolTrades: PoolTradeItem[];
  poolAddress?: string;
  truncated?: boolean;
  windowIncomplete?: boolean;
  effectiveToSec?: number;
  pagesFetched?: number;
}): TickReplayResult {
  const walletTrimmed = params.walletAddress.trim();
  const targetMintTrimmed = params.tokenAddress.trim();
  const targetTxTrimmed = params.txHash.trim();

  let swapBlockNumber: number | null = null;
  let targetTxFound = false;
  let matchedSwapSec: number | null = null;
  const parsedTrades: Array<{
    txHash: string;
    sec: number;
    blockNumber: number | null;
    kind: string;
    priceUsd: number;
  }> = [];

  for (const item of params.poolTrades) {
    const attrs = item?.attributes;
    if (!attrs) continue;
    const itemTx = typeof attrs.tx_hash === "string" ? attrs.tx_hash.trim() : "";
    const bn =
      typeof attrs.block_number === "number" && Number.isFinite(attrs.block_number)
        ? attrs.block_number
        : null;
    const ms = Date.parse(attrs.block_timestamp);
    const validMs = Number.isFinite(ms);
    const sec = validMs ? Math.floor(ms / 1000) : 0;

    if (itemTx && itemTx === targetTxTrimmed) {
      targetTxFound = true;
      if (bn !== null) {
        swapBlockNumber = bn;
      }
      if (validMs && matchedSwapSec === null) {
        matchedSwapSec = sec;
      }
    }

    if (attrs.is_anomalous) continue;
    if (itemTx && itemTx === targetTxTrimmed) continue;
    const trader =
      typeof attrs.tx_from_address === "string"
        ? attrs.tx_from_address.trim()
        : "";
    if (trader && trader === walletTrimmed) continue;
    if (!validMs) continue;

    const fromAddr =
      typeof attrs.from_token_address === "string"
        ? attrs.from_token_address.trim()
        : "";
    const toAddr =
      typeof attrs.to_token_address === "string"
        ? attrs.to_token_address.trim()
        : "";
    let rawPriceStr: string | null | undefined = null;
    if (toAddr === targetMintTrimmed) {
      rawPriceStr = attrs.price_to_in_usd;
    } else if (fromAddr === targetMintTrimmed) {
      rawPriceStr = attrs.price_from_in_usd;
    }
    const priceUsd =
      typeof rawPriceStr === "string" || typeof rawPriceStr === "number"
        ? Number(rawPriceStr)
        : NaN;
    if (!Number.isFinite(priceUsd) || priceUsd <= 0) continue;

    parsedTrades.push({
      txHash: itemTx,
      sec,
      blockNumber: bn,
      kind: typeof attrs.kind === "string" ? attrs.kind.toLowerCase() : "",
      priceUsd,
    });
  }

  parsedTrades.sort((a, b) => {
    if (a.sec !== b.sec) return a.sec - b.sec;
    return (a.blockNumber ?? 0) - (b.blockNumber ?? 0);
  });

  const effectiveSwapSec =
    matchedSwapSec !== null &&
    Math.abs(matchedSwapSec - params.swapTimestampSec) <= 120
      ? matchedSwapSec
      : params.swapTimestampSec;

  const truncated = Boolean(params.truncated);
  const windowIncomplete = Boolean(
    params.windowIncomplete ||
      (params.effectiveToSec !== undefined &&
        params.effectiveToSec < effectiveSwapSec + 25)
  );
  const partial = truncated || windowIncomplete;

  const horizons = {} as Record<TickDelayHorizon, TickDelayMatch>;
  for (const D of [2, 5, 10] as const) {
    const startSec = effectiveSwapSec + D;
    const endSec = startSec + 15;
    const inWindow = parsedTrades.filter(
      (t) => t.sec >= startSec && t.sec <= endSec
    );
    const sameSide = inWindow.find((t) => t.kind === params.kind);
    const chosen = sameSide ?? inWindow[0] ?? null;

    if (!chosen) {
      const horizonPartial =
        truncated ||
        (params.effectiveToSec !== undefined && params.effectiveToSec < endSec);
      horizons[D] = {
        delaySec: D,
        matchType: horizonPartial ? "incomplete_tape" : "no_trade_in_window",
        refPriceUsd: null,
        dragBps: null,
        refTxHash: null,
        refTimestampSec: null,
        actualLagSec: null,
        slotGap: null,
      };
      continue;
    }

    const rawDragBps =
      params.kind === "buy"
        ? ((chosen.priceUsd - params.walletPriceUsd) / params.walletPriceUsd) * 10_000
        : ((params.walletPriceUsd - chosen.priceUsd) / params.walletPriceUsd) * 10_000;
    const dragBps = Math.round(rawDragBps * 10) / 10;

    horizons[D] = {
      delaySec: D,
      matchType: sameSide ? "same_side" : "any_side",
      refPriceUsd: chosen.priceUsd,
      dragBps,
      refTxHash: chosen.txHash || null,
      refTimestampSec: chosen.sec,
      actualLagSec: Math.max(D, chosen.sec - effectiveSwapSec),
      slotGap:
        swapBlockNumber !== null && chosen.blockNumber !== null
          ? Math.max(0, chosen.blockNumber - swapBlockNumber)
          : null,
    };
  }

  return {
    txHash: params.txHash,
    poolAddress: params.poolAddress ?? "",
    swapTimestampSec: effectiveSwapSec,
    swapBlockNumber,
    kind: params.kind,
    walletPriceUsd: params.walletPriceUsd,
    poolTradesScanned: parsedTrades.length,
    truncated,
    windowIncomplete,
    partial,
    pagesFetched: params.pagesFetched ?? 1,
    targetTxFound,
    horizons,
  };
}

const VALID_AUDIT_DELAY_PRESETS: readonly LatencyPresetSeconds[] = [10, 30, 60, 180];
const VALID_AUDIT_COPY_SIZES: readonly number[] = [25, 500, 1000, 5000];

export function resolveInitialWalletAuditControls(opts?: {
  copySizeUsd?: number;
  delaySec?: LatencyPresetSeconds;
}): { copySizeUsd: number; delaySec: LatencyPresetSeconds } {
  const delaySec =
    opts?.delaySec !== undefined &&
    VALID_AUDIT_DELAY_PRESETS.includes(opts.delaySec)
      ? opts.delaySec
      : 30;
  const copySizeUsd =
    typeof opts?.copySizeUsd === "number" &&
    VALID_AUDIT_COPY_SIZES.includes(opts.copySizeUsd)
      ? opts.copySizeUsd
      : 1000;
  return { copySizeUsd, delaySec };
}
