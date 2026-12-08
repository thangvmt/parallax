"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Check,
  Download,
  ExternalLink,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
  Zap,
} from "lucide-react";
import type { ApiXrayTrace } from "@/lib/coingecko-types";
import {
  type ClassifiedTrader,
  type PreBuyCheckStatus,
  type TokenAuditResult,
  buildGmgnTokenUrl,
  buildGmgnWalletUrl,
  buildSolscanAccountUrl,
  formatCompactUsd,
  formatTicker,
  formatTokenPriceUsd,
  sanitizeImageUrl,
} from "@/lib/forensics";
import { exportTokenReceiptPng } from "@/lib/export-receipt";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const QUOTE_SIZES = [500, 1000, 5000] as const;

interface LiveJupiterQuote {
  mint: string;
  sizeUsd: number;
  effectiveBuyPriceUsd: number | null;
  effectiveSellPriceUsd: number | null;
  roundTripReturnUsd: number;
  roundTripLossUsd: number;
  roundTripCostBps: number;
  buyPriceImpactPct: number | null;
  sellPriceImpactPct: number | null;
  buyRouteLabels: string[];
  sellRouteLabels: string[];
  buyContextSlot?: number | null;
  sellContextSlot?: number | null;
  contextSlot: number | null;
  fetchedAt: string;
}

interface TokenAuditViewProps {
  audit: TokenAuditResult;
  demoMode: boolean;
  isSnapshot?: boolean;
  onRefreshLive?: () => void;
  demoWalletAddresses: Set<string>;
  onSelectToken?: (tokenAddress: string) => void;
  onSelectWallet: (walletAddress: string) => void;
  onAppendXray?: (trace: ApiXrayTrace) => void;
  compareQueue?: string[];
  onToggleCompare?: (walletAddress: string) => void;
}

type FilterTab = "HUMAN" | "ALL" | "BOTS" | "DUMPERS";

function statusMeta(status: PreBuyCheckStatus) {
  switch (status) {
    case "pass":
      return {
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
        label: "PASS",
        Icon: CheckCircle2,
        iconColor: "text-emerald-600",
      };
    case "fail":
      return {
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        label: "FLAG",
        Icon: XCircle,
        iconColor: "text-rose-600",
      };
    case "warn":
      return {
        badge: "bg-amber-50 text-amber-700 border-amber-200",
        label: "WARN",
        Icon: AlertTriangle,
        iconColor: "text-amber-600",
      };
    default:
      return {
        badge: "bg-slate-100 text-slate-600 border-slate-200",
        label: "N/A",
        Icon: HelpCircle,
        iconColor: "text-slate-400",
      };
  }
}

function getPillClass(severity: ClassifiedTrader["severity"]): string {
  switch (severity) {
    case "green":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "amber":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "danger":
      return "bg-red-100 text-red-800 border-red-300";
    default:
      return "bg-rose-50 text-rose-700 border-rose-200";
  }
}

function getRowBgClass(trader: ClassifiedTrader): string {
  if (trader.copyable) return "bg-[#F2FCF6]";
  if (trader.category === "ZERO_BUY_DUMPER") return "bg-[#FFF6F6]";
  return "bg-white";
}

function getAuthorityStyle(value: string): string {
  const norm = value.toLowerCase();
  if (norm === "no") return "text-emerald-700";
  if (norm === "yes") return "text-rose-700";
  return "text-slate-600";
}

export function TokenAuditView({
  audit,
  demoMode,
  isSnapshot = false,
  onRefreshLive,
  demoWalletAddresses,
  onSelectToken,
  onSelectWallet,
  onAppendXray,
  compareQueue = [],
  onToggleCompare,
}: TokenAuditViewProps) {
  const [filter, setFilter] = useState<FilterTab>(
    audit.humanCount > 0 ? "HUMAN" : "ALL"
  );
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);
  const [erroredImageSrc, setErroredImageSrc] = useState<string | null>(null);
  const [quoteSizeUsd, setQuoteSizeUsd] = useState<number>(1000);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteResult, setQuoteResult] = useState<LiveJupiterQuote | null>(null);
  const quoteAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      quoteAbortRef.current?.abort();
    };
  }, []);

  async function handleRunJupiterQuote(targetSize = quoteSizeUsd) {
    if (audit.tokenAddress === USDC_MINT) return;
    quoteAbortRef.current?.abort();
    const controller = new AbortController();
    quoteAbortRef.current = controller;

    setQuoteSizeUsd(targetSize);
    setQuoteLoading(true);
    setQuoteError(null);
    try {
      const decParam =
        typeof audit.safety.tokenDecimals === "number"
          ? `&decimals=${audit.safety.tokenDecimals}`
          : "";
      const res = await fetch(
        `/api/quote?mint=${encodeURIComponent(audit.tokenAddress)}&sizeUsd=${targetSize}${decParam}`,
        { signal: controller.signal }
      );
      const json = (await res.json()) as {
        quote?: LiveJupiterQuote;
        xray?: ApiXrayTrace;
        error?: string;
      };
      if (controller.signal.aborted) return;
      if (json.xray) {
        onAppendXray?.(json.xray);
      }
      if (!res.ok || !json.quote) {
        throw new Error(json.error || "Failed to fetch live Jupiter Swap v1 quote.");
      }
      setQuoteResult(json.quote);
    } catch (err) {
      if (controller.signal.aborted) return;
      setQuoteResult(null);
      setQuoteError(
        err instanceof Error ? err.message : "Failed to fetch Jupiter quote."
      );
    } finally {
      if (!controller.signal.aborted) {
        setQuoteLoading(false);
      }
    }
  }

  const filteredTraders = useMemo(() => {
    switch (filter) {
      case "HUMAN":
        return audit.traders.filter((t) => t.copyable);
      case "BOTS":
        return audit.traders.filter(
          (t) =>
            t.category === "HFT_BOT" ||
            t.category === "HIGH_FREQ_TRADER" ||
            t.category === "NO_TRADES"
        );
      case "DUMPERS":
        return audit.traders.filter(
          (t) =>
            t.category === "ZERO_BUY_DUMPER" ||
            t.category === "UNBOUGHT_INVENTORY" ||
            t.category === "PRICE_ANOMALY_ROUTER"
        );
      default:
        return audit.traders;
    }
  }, [audit.traders, filter]);

  const safeImageUrl = sanitizeImageUrl(audit.imageUrl);
  const gmgnTokenUrl = buildGmgnTokenUrl(audit.tokenAddress);
  const checks = audit.preBuyChecks;
  const ticker = formatTicker(audit.symbol);
  const showSnapshotTag = demoMode || isSnapshot;
  const fetchedLabel = audit.fetchedAt
    ? showSnapshotTag
      ? `Snapshot ${audit.fetchedAt.slice(0, 10)}`
      : `Fetched ${audit.fetchedAt.slice(11, 16)} UTC`
    : showSnapshotTag
      ? "Snapshot"
      : "Fetched";

  const dexNorm = (audit.safety.dexId ?? "").toLowerCase();
  const isBondingCurvePool =
    dexNorm === "pump-fun" ||
    dexNorm === "pumpfun" ||
    dexNorm.includes("bonding");
  const primaryLpUsd =
    audit.safety.poolReserveUsd > 0
      ? audit.safety.poolReserveUsd
      : (audit.safety.totalLiquidityUsd ?? 0);
  const hasKnownPoolLp =
    Boolean(audit.safety.poolAddress) ||
    audit.safety.poolReserveUsd > 0 ||
    (audit.safety.totalLiquidityUsd ?? 0) > 0;
  const isShallowPool =
    hasKnownPoolLp &&
    primaryLpUsd < 10_000 &&
    !audit.assetProfile?.expectedManagedAuthority;
  const displayVerdict =
    checks.verdict.tone === "green" && (isBondingCurvePool || isShallowPool)
      ? {
          tone: "amber" as const,
          title: "Shallow / Bonding-Curve Pool · Check Individual Wallets",
          summary: `${
            isBondingCurvePool
              ? "Pump.fun bonding-curve pool"
              : `Primary pool LP under $10K (${formatCompactUsd(primaryLpUsd)})`
          } · ${checks.verdict.summary}`,
        }
      : checks.verdict;

  const verdictBadge =
    displayVerdict.tone === "red"
      ? "bg-[#FFF1F2] text-[#9F1239] border-[#FECDD3]"
      : displayVerdict.tone === "amber"
        ? "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]"
        : displayVerdict.tone === "neutral"
          ? "bg-[#F1F3F8] text-[#474F66] border-[#E4E7F0]"
          : "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]";

  const assetClassBadgeLabel = (() => {
    switch (audit.assetProfile?.assetClass) {
      case "bridged_major":
        return "Bridged Major";
      case "stablecoin":
        return "Stablecoin";
      case "tokenized_equity":
        return "Tokenized Equity";
      case "protocol_alt":
        return "Protocol Token";
      default:
        return null;
    }
  })();

  async function copyAddress(addr: string) {
    try {
      await navigator.clipboard.writeText(addr);
      setCopiedAddr(addr);
      setTimeout(() => setCopiedAddr((p) => (p === addr ? null : p)), 1500);
    } catch {
      // Ignore
    }
  }

  const leaderboardDisplayItem = {
    ...checks.leaderboardQuality,
    headline: checks.leaderboardQuality.headline.replace(
      /top traders look human/i,
      "show human-scale swap counts (click Check Wallet for full audit)"
    ),
  };

  const checkCards = [
    { title: "1. Recent Buys: Real vs Maker-Bot", item: checks.makerBot },
    { title: "2. Main Pool vs Clones & Authority", item: checks.cloneAndLiquidity },
    { title: "3. Top 20 Traders Breakdown", item: leaderboardDisplayItem },
    { title: "4. Are Top Humans Still Holding?", item: checks.humanHolding },
  ];

  return (
    <div className="space-y-5">
      {audit.degraded ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-xs font-medium text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <strong className="font-bold">Partial Upstream Coverage:</strong>{" "}
            {audit.missingSources.join(", ")}. Some checks below may be incomplete.
          </div>
        </div>
      ) : null}

      {/* Top Identity + Verdict + Live Size Quote */}
      <section className="grid gap-4 lg:grid-cols-[1.15fr_1fr] items-start">
        <div className="ceramic-card rounded-[22px] p-6 flex flex-col gap-4">
          <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              {safeImageUrl && erroredImageSrc !== safeImageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={safeImageUrl}
                  alt={audit.symbol}
                  referrerPolicy="no-referrer"
                  onError={() => setErroredImageSrc(safeImageUrl)}
                  className="h-12 w-12 rounded-2xl border border-slate-200 object-cover bg-slate-100 shrink-0"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF0FF] font-bold text-[#4F5BFF] shrink-0">
                  {audit.symbol.slice(0, 2)}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-extrabold tracking-tight text-[#111526]">
                    {ticker}
                  </h2>
                  <span className="text-sm font-semibold text-slate-500">
                    {audit.name}
                  </span>
                  {assetClassBadgeLabel ? (
                    <span className="rounded-full bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-bold text-[#4F5BFF]">
                      {assetClassBadgeLabel}
                    </span>
                  ) : null}
                  {audit.safety.tokenProgramStandard === "token-2022" ? (
                    <span
                      title="Solana Token-2022 (Token Extensions) program"
                      className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700"
                    >
                      Token-2022
                    </span>
                  ) : audit.safety.tokenProgramStandard === "spl-token" ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      SPL Token
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500">
                  <span>
                    {audit.tokenAddress.slice(0, 6)}...
                    {audit.tokenAddress.slice(-6)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyAddress(audit.tokenAddress)}
                    className="inline-flex items-center gap-1 text-[11px] font-sans font-bold text-slate-500 hover:text-[#4F5BFF]"
                  >
                    {copiedAddr === audit.tokenAddress ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy
                  </button>
                  {gmgnTokenUrl ? (
                    <a
                      href={gmgnTokenUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-bold text-slate-700 hover:bg-[#EEF0FF] hover:text-[#4F5BFF]"
                    >
                      GMGN
                    </a>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isSnapshot && !demoMode && onRefreshLive ? (
                <button
                  type="button"
                  onClick={onRefreshLive}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F5BFF] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#3E4AE8] transition"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh Live
                </button>
              ) : null}
              <button
                type="button"
                onClick={() =>
                  void exportTokenReceiptPng(
                    audit,
                    showSnapshotTag ? "demo" : "live"
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#111526] shadow-xs hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
              >
                <Download className="h-3.5 w-3.5" />
                Export PNG
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {audit.safety.tokenExtensions?.status === "verified_present" ? (
              <>
                {audit.safety.tokenExtensions.transferFeeRatesDiffer &&
                audit.safety.tokenExtensions.olderTransferFeeBps != null &&
                audit.safety.tokenExtensions.newerTransferFeeBps != null ? (
                  <span
                    title="Token-2022 transferFeeConfig defines two differing configured fee rates; active fee depends on current cluster epoch"
                    className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700"
                  >
                    Transfer Fee {(audit.safety.tokenExtensions.olderTransferFeeBps / 100).toFixed(2)}% / {(audit.safety.tokenExtensions.newerTransferFeeBps / 100).toFixed(2)}%
                    {audit.safety.tokenExtensions.newerTransferFeeEpoch != null
                      ? ` (ep. ${audit.safety.tokenExtensions.newerTransferFeeEpoch})`
                      : ""}
                  </span>
                ) : audit.safety.tokenExtensions.transferFeeRatesDiffer &&
                  audit.safety.tokenExtensions.newerTransferFeeBps != null ? (
                  <span
                    title="Token-2022 transferFeeConfig schedules rate at activation epoch; active fee depends on current cluster epoch"
                    className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700"
                  >
                    Transfer Fee {(audit.safety.tokenExtensions.newerTransferFeeBps / 100).toFixed(2)}%
                    {audit.safety.tokenExtensions.newerTransferFeeEpoch != null
                      ? ` (ep. ${audit.safety.tokenExtensions.newerTransferFeeEpoch})`
                      : ""}
                  </span>
                ) : audit.safety.tokenExtensions.transferFeeBps !== null ? (
                  <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                    Transfer Fee {(audit.safety.tokenExtensions.transferFeeBps / 100).toFixed(2)}%
                  </span>
                ) : null}
                {audit.safety.tokenExtensions.permanentDelegate ? (
                  <span
                    title="Issuer/delegate can transfer or burn tokens from holder accounts"
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                  >
                    Permanent Delegate
                  </span>
                ) : null}
                {audit.safety.tokenExtensions.pausable ? (
                  <span
                    title="Issuer can pause token transfers on-chain"
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                  >
                    Pausable
                  </span>
                ) : null}
                {audit.safety.tokenExtensions.transferHook ? (
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    Transfer Hook
                  </span>
                ) : null}
                {audit.safety.tokenExtensions.scaledUiAmount ? (
                  <span
                    title="UI balance scales dynamically (e.g. corporate splits/dividends)"
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                  >
                    Scaled UI
                  </span>
                ) : null}
              </>
            ) : audit.safety.tokenExtensions?.status === "verified_none" ? (
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                0 Active Extensions
              </span>
            ) : null}
            {audit.safety.gtVerified && audit.safety.gtScore !== null ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                <ShieldCheck className="h-3 w-3 text-emerald-600" />
                GT Verified ({audit.safety.gtScore})
              </span>
            ) : null}
            <span className="font-mono text-[10px] font-medium text-slate-400 sm:ml-auto">
              {fetchedLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 pt-2 border-t border-slate-100 tabular-nums">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Spot Price
              </div>
              <div className="mt-0.5 text-base font-extrabold text-[#111526]">
                {formatTokenPriceUsd(audit.priceUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Market Cap
              </div>
              <div className="mt-0.5 text-base font-extrabold text-[#111526]">
                {formatCompactUsd(audit.marketCapUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                24h Volume
              </div>
              <div className="mt-0.5 text-base font-extrabold text-[#111526]">
                {formatCompactUsd(audit.volume24hUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {audit.safety.totalLiquidityUsd &&
                audit.safety.totalLiquidityUsd > audit.safety.poolReserveUsd * 1.1
                  ? "Total LP (Primary)"
                  : "Pool LP"}
              </div>
              <div className="mt-0.5 text-base font-extrabold text-[#111526]">
                {audit.safety.totalLiquidityUsd &&
                audit.safety.totalLiquidityUsd > audit.safety.poolReserveUsd * 1.1
                  ? `${formatCompactUsd(audit.safety.totalLiquidityUsd)} (${formatCompactUsd(audit.safety.poolReserveUsd)})`
                  : formatCompactUsd(audit.safety.poolReserveUsd)}
              </div>
            </div>
          </div>

          {audit.poolSpread &&
          audit.poolSpread.activePoolCount >= 2 &&
          audit.poolSpread.spreadPct !== null &&
          audit.poolSpread.cheapestPool &&
          audit.poolSpread.priciestPool ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2 text-xs tabular-nums">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                    audit.poolSpread.status === "wide"
                      ? "border-rose-200 bg-rose-50 text-rose-700"
                      : audit.poolSpread.status === "moderate"
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {audit.poolSpread.status === "wide"
                    ? "Wide Dispersion"
                    : audit.poolSpread.status === "moderate"
                      ? "Moderate Gap"
                      : "Tight Dispersion"}
                </span>
                <span className="font-bold text-[#111526]">
                  Indexed pool price dispersion: {audit.poolSpread.spreadPct.toFixed(2)}% (
                  {audit.poolSpread.activePoolCount} active pools)
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-600">
                {audit.poolSpread.cheapestPool.poolName} (
                {audit.poolSpread.cheapestPool.dexId}){" "}
                {formatTokenPriceUsd(audit.poolSpread.cheapestPool.priceUsd)} vs{" "}
                {audit.poolSpread.priciestPool.poolName} (
                {audit.poolSpread.priciestPool.dexId}){" "}
                {formatTokenPriceUsd(audit.poolSpread.priciestPool.priceUsd)}
              </span>
              <div className="w-full text-[10px] text-slate-500">
                Spot reference across indexed pools. Excludes order size, fees, and price impact.
              </div>
            </div>
          ) : null}

          {audit.rwaBenchmark ? (
            <div className="rounded-xl border border-[#C7CEFF] bg-[#F8F9FB] px-3.5 py-2.5 text-xs space-y-2 tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[#C7CEFF] bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#4F5BFF]">
                    Global RWA Benchmark
                  </span>
                  {audit.rwaBenchmark.premiumVsGlobalPct !== null ? (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                        Math.abs(audit.rwaBenchmark.premiumVsGlobalPct) >= 1
                          ? "border-amber-200 bg-amber-50 text-amber-800"
                          : Math.abs(audit.rwaBenchmark.premiumVsGlobalPct) < 0.5
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      Token vs Composite:{" "}
                      {audit.rwaBenchmark.premiumVsGlobalPct > 0 ? "+" : ""}
                      {audit.rwaBenchmark.premiumVsGlobalPct.toFixed(2)}%
                      {audit.rwaBenchmark.lastUpdated &&
                      audit.rwaBenchmark.lastUpdated.length >= 16
                        ? ` (as of ${audit.rwaBenchmark.lastUpdated.slice(11, 16)} UTC)`
                        : ""}
                    </span>
                  ) : null}
                </div>
                {audit.rwaBenchmark.tokenizedPriceUsd !== null ? (
                  <span className="font-mono font-bold text-[#111526]">
                    Global Composite {formatTokenPriceUsd(audit.rwaBenchmark.tokenizedPriceUsd)} (
                    {audit.rwaBenchmark.issuerCount}{" "}
                    {audit.rwaBenchmark.issuerCount === 1 ? "issuer" : "issuers"}
                    {typeof audit.rwaBenchmark.tokenListingsCount === "number" &&
                    audit.rwaBenchmark.tokenListingsCount > audit.rwaBenchmark.issuerCount
                      ? `, ${audit.rwaBenchmark.tokenListingsCount} listings`
                      : ""}
                    )
                  </span>
                ) : (
                  <span className="font-mono text-[11px] text-slate-600">
                    {audit.rwaBenchmark.issuerCount} tracked{" "}
                    {audit.rwaBenchmark.issuerCount === 1 ? "issuer" : "issuers"}
                  </span>
                )}
              </div>

              {audit.rwaBenchmark.scaledUiAmountMultiplier &&
              audit.rwaBenchmark.adjustedSolanaPriceUsd !== null &&
              audit.rwaBenchmark.adjustedSolanaPriceUsd !== undefined ? (
                <div className="rounded-lg border border-[#C7CEFF]/70 bg-white px-2.5 py-1.5 text-[11px] text-slate-700 font-mono">
                  Token-2022 <span className="font-bold text-[#4F5BFF]">scaledUiAmount</span>{" "}
                  {audit.rwaBenchmark.scaledUiAmountMultiplier.toFixed(4)}x · Adjusted{" "}
                  <strong className="text-[#111526]">
                    {formatTokenPriceUsd(audit.rwaBenchmark.adjustedSolanaPriceUsd)}
                  </strong>
                  {audit.rwaBenchmark.rawPremiumVsGlobalPct !== null &&
                  audit.rwaBenchmark.rawPremiumVsGlobalPct !== undefined
                    ? ` (raw spot gap ${audit.rwaBenchmark.rawPremiumVsGlobalPct > 0 ? "+" : ""}${audit.rwaBenchmark.rawPremiumVsGlobalPct.toFixed(2)}%)`
                    : ""}
                </div>
              ) : null}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                {audit.rwaBenchmark.tokenizedVolume24hUsd !== null ? (
                  <div>
                    <span className="text-slate-500 block text-[10px]">
                      Global Tokenized 24h Vol
                    </span>
                    <span className="font-mono font-bold text-[#111526]">
                      {formatCompactUsd(audit.rwaBenchmark.tokenizedVolume24hUsd)}
                    </span>
                  </div>
                ) : null}
                {audit.rwaBenchmark.tokenizedMarketCapUsd !== null ? (
                  <div>
                    <span className="text-slate-500 block text-[10px]">
                      Tokenized Market Cap
                    </span>
                    <span className="font-mono font-bold text-[#111526]">
                      {formatCompactUsd(audit.rwaBenchmark.tokenizedMarketCapUsd)}
                    </span>
                  </div>
                ) : null}
                {audit.rwaBenchmark.perpsVolume24hUsd !== null &&
                audit.rwaBenchmark.perpsVolume24hUsd > 0 ? (
                  <div>
                    <span className="text-slate-500 block text-[10px]">
                      Global Perps 24h Vol
                    </span>
                    <span className="font-mono font-bold text-[#111526]">
                      {formatCompactUsd(audit.rwaBenchmark.perpsVolume24hUsd)}
                    </span>
                  </div>
                ) : null}
              </div>

              {audit.rwaBenchmark.topIssuers.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Issuers:
                  </span>
                  {audit.rwaBenchmark.topIssuers.map((issuer) => (
                    <span
                      key={issuer}
                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                    >
                      {issuer}
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="text-[10px] text-slate-500">
                Cross-issuer tokenized benchmark via CoinGecko /rwas; not a live NYSE/Nasdaq feed.
              </div>
            </div>
          ) : audit.rwaBenchmarkUnavailable ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-[11px] text-slate-500">
              Global RWA composite benchmark temporarily unavailable (fail-open; Solana pool checks remain live).
            </div>
          ) : null}

          {audit.assetProfile?.assetClass === "tokenized_equity" &&
          audit.humanCount === 0 &&
          audit.totalTradersAnalyzed > 0 ? (
            <div className="rounded-xl border border-[#C7CEFF] bg-[#EEF0FF]/60 px-3.5 py-2 text-[11px] font-medium text-[#111526]">
              <strong>Token-2022 Equity:</strong> UI balances can scale on corporate splits or dividends; issuer retains pause and delegate controls.
            </div>
          ) : null}
        </div>

        {/* Right Column: Compact Pre-Buy Verdict + Jupiter Quote Card */}
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-[#D5D9E6] bg-white p-5 text-[#111526] flex flex-col gap-4 tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5C647D]">
                Pre-Buy Verdict
              </span>
              <span
                className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold uppercase ${verdictBadge}`}
              >
                {displayVerdict.tone === "neutral" ? "INFO" : displayVerdict.tone}
              </span>
            </div>

            <div>
              <div className="flex items-center gap-2 text-lg sm:text-xl font-bold text-[#111526]">
                <ShieldAlert className="h-5 w-5 shrink-0 text-[#4F5BFF]" />
                <span>{displayVerdict.title}</span>
              </div>
              <p className="mt-1.5 text-xs text-[#5C647D] leading-relaxed">
                {displayVerdict.summary}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 border-t border-[#E4E7F0] pt-3 text-xs">
              <div>
                <span className="text-[#5C647D] block">Human-Paced</span>
                {audit.totalTradersAnalyzed === 0 ? (
                  <span className="text-sm font-bold text-[#5C647D]">N/A</span>
                ) : (
                  <span className="text-sm font-bold text-[#059669]">
                    {audit.humanCount} / {audit.totalTradersAnalyzed}
                  </span>
                )}
              </div>
              <div>
                <span className="text-[#5C647D] block">Still Holding</span>
                <span className="text-sm font-bold text-[#111526]">
                  {audit.totalTradersAnalyzed === 0
                    ? "N/A"
                    : `${checks.humanHolding.stillHoldingCount} human(s)`}
                </span>
              </div>
              <div>
                <span className="text-[#5C647D] block">Human Realized</span>
                <span className="text-sm font-bold text-[#111526]">
                  {audit.totalTradersAnalyzed === 0
                    ? "N/A"
                    : formatCompactUsd(audit.humanCopyablePnlUsd, true)}
                </span>
              </div>
            </div>
          </div>

          {audit.tokenAddress !== USDC_MINT ? (
            <div className="ceramic-card rounded-[22px] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#111526]">
                    <Zap className="h-3.5 w-3.5 text-[#4F5BFF]" />
                    Two-Quote Round-Trip Estimate (Jupiter v1)
                  </span>
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
                    {QUOTE_SIZES.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setQuoteSizeUsd(sz)}
                        className={`rounded-md px-2 py-0.5 transition tabular-nums ${
                          quoteSizeUsd === sz
                            ? "bg-[#111526] text-white"
                            : "text-slate-600 hover:text-[#111526]"
                        }`}
                      >
                        ${sz.toLocaleString("en-US")}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={quoteLoading}
                  onClick={() => void handleRunJupiterQuote(quoteSizeUsd)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F5BFF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#3E4AE8] disabled:opacity-60 transition"
                >
                  {quoteLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : quoteResult ? (
                    "Re-run Quote"
                  ) : (
                    "Check Live Quote"
                  )}
                </button>
              </div>

              {quoteError ? (
                <p className="text-xs font-semibold text-rose-600">{quoteError}</p>
              ) : null}

              {quoteResult ? (
                <div className="space-y-2.5 text-xs tabular-nums">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Est. Round-Trip Cost (${quoteResult.sizeUsd.toLocaleString("en-US")})
                      </div>
                      <div
                        className={`mt-0.5 text-sm font-extrabold ${
                          quoteResult.roundTripCostBps >= 200
                            ? "text-rose-600"
                            : quoteResult.roundTripCostBps >= 60
                              ? "text-amber-700"
                              : "text-emerald-700"
                        }`}
                      >
                        {quoteResult.roundTripCostBps} bps ($
                        {quoteResult.roundTripLossUsd.toFixed(2)} est.)
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Implied Buy vs Sell
                      </div>
                      <div className="mt-0.5 font-mono text-xs font-bold text-[#111526]">
                        {quoteResult.effectiveBuyPriceUsd !== null &&
                        quoteResult.effectiveSellPriceUsd !== null
                          ? `${formatTokenPriceUsd(quoteResult.effectiveBuyPriceUsd)} / ${formatTokenPriceUsd(quoteResult.effectiveSellPriceUsd)}`
                          : `Return $${quoteResult.roundTripReturnUsd.toFixed(2)} USDC`}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Jupiter Route Hops
                      </div>
                      <div className="mt-0.5 space-y-0.5 text-[11px] font-semibold leading-snug text-slate-700 break-words">
                        <div>
                          <span className="text-slate-500 font-bold">Buy:</span>{" "}
                          {quoteResult.buyRouteLabels.join(" -> ") || "Direct"}
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold">Sell:</span>{" "}
                          {quoteResult.sellRouteLabels.join(" -> ") || "Direct"}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span>
                      Non-atomic estimate from 2 Jupiter v1 quotes. Excludes priority fees, Jito tips, slippage, and Token-2022 fees.
                    </span>
                    <span className="font-mono">
                      Jupiter-reported impact: Buy{" "}
                      {quoteResult.buyPriceImpactPct !== null
                        ? `${quoteResult.buyPriceImpactPct}%`
                        : "Unknown"}{" "}
                      · Sell{" "}
                      {quoteResult.sellPriceImpactPct !== null
                        ? `${quoteResult.sellPriceImpactPct}%`
                        : "Unknown"}
                      {(() => {
                        const bSlot = quoteResult.buyContextSlot ?? null;
                        const sSlot = quoteResult.sellContextSlot ?? null;
                        if (bSlot !== null && sSlot !== null && bSlot !== sSlot) {
                          return ` · Slots ${bSlot} / ${sSlot}`;
                        }
                        const slot = sSlot ?? bSlot ?? quoteResult.contextSlot;
                        return slot ? ` · Slot ${slot}` : "";
                      })()}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Estimate two-way round-trip spread (<code className="font-mono">USDC -&gt; {formatTicker(audit.symbol)} -&gt; USDC</code>) via Jupiter v1. Zero CoinGecko calls, zero signing.
                </p>
              )}
            </div>
          ) : null}
        </div>
      </section>

      {/* 4 Pre-Buy Check Cards */}
      <section className="grid gap-3.5 md:grid-cols-2">
        {checkCards.map(({ title, item }) => {
          const meta = statusMeta(item.status);
          const StatusIcon = meta.Icon;
          return (
            <div
              key={title}
              className="ceramic-card rounded-2xl p-4 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                  <StatusIcon className={`h-4 w-4 ${meta.iconColor}`} />
                  {title}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold tracking-wider ${meta.badge}`}
                >
                  {meta.label}
                </span>
              </div>
              <div className="text-sm font-extrabold text-[#111526]">
                {item.headline}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {item.detail}
              </p>
              {title.startsWith("2.") &&
              checks.cloneAndLiquidity.largestOtherTokenAddress &&
              onSelectToken ? (
                <button
                  type="button"
                  onClick={() =>
                    onSelectToken(
                      checks.cloneAndLiquidity.largestOtherTokenAddress!
                    )
                  }
                  className="self-start inline-flex items-center gap-1 text-[11px] font-bold text-[#4F5BFF] hover:underline pt-0.5"
                >
                  Inspect competing mint (
                  {checks.cloneAndLiquidity.largestOtherTokenAddress.slice(0, 5)}
                  ...
                  {checks.cloneAndLiquidity.largestOtherTokenAddress.slice(-4)})
                  <ArrowRight className="h-3 w-3" />
                </button>
              ) : null}
            </div>
          );
        })}
      </section>

      {/* Contract & Safety Strip */}
      <section className="ceramic-card rounded-2xl px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            <strong className="text-slate-500 font-semibold">Mint Auth:</strong>{" "}
            <strong className={getAuthorityStyle(audit.safety.mintAuthority)}>
              {audit.safety.mintAuthority}
            </strong>
          </span>
          <span>
            <strong className="text-slate-500 font-semibold">
              Freeze Auth:
            </strong>{" "}
            <strong className={getAuthorityStyle(audit.safety.freezeAuthority)}>
              {audit.safety.freezeAuthority}
            </strong>
          </span>
          <span>
            <strong className="text-slate-500 font-semibold">GT Score:</strong>{" "}
            <strong className="text-[#111526]">
              {audit.safety.gtScore ?? "N/A"}
            </strong>
          </span>
          <span>
            <strong className="text-slate-500 font-semibold">Holders:</strong>{" "}
            <strong className="text-[#111526]">
              {audit.safety.holderCount !== null
                ? audit.safety.holderCount.toLocaleString("en-US")
                : "N/A"}
            </strong>
          </span>
          <span>
            <strong className="text-slate-500 font-semibold">
              Non-LP Top 10:
            </strong>{" "}
            <strong className="text-[#111526]">
              {audit.safety.nonLpTop10Pct !== null
                ? `${audit.safety.nonLpTop10Pct}%`
                : "N/A"}
            </strong>
          </span>
        </div>
        {audit.safety.poolName ? (
          <span className="font-mono text-[11px] text-slate-500">
            Pool: {audit.safety.poolName} ({audit.safety.dexId ?? "solana"})
          </span>
        ) : null}
      </section>

      {/* Top Traders Table (3 Simple Groups, Real Humans First!) */}
      <section className="ceramic-card rounded-[22px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-extrabold text-[#111526]">
              Top 20 Profitable Wallets on {ticker}
            </h3>
            <p className="text-xs text-slate-500">
              Heuristic pace on this token. Click Check Wallet to verify cross-token cadence &amp; burst activity. Live holdings verified via Solana RPC ATA balances.
            </p>
            <p className="mt-1 text-[11px] font-semibold text-[#4F5BFF] sm:hidden">
              Swipe horizontally to view Holding, Classification &amp; Check Wallet &rarr;
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            {(
              [
                ["HUMAN", `Human-Paced (${checks.leaderboardQuality.realHumanCount})`],
                ["ALL", `All ${audit.totalTradersAnalyzed}`],
                ["BOTS", `Bots & Apps (${checks.leaderboardQuality.botsAndAppsCount})`],
                ["DUMPERS", `Non-DEX / Anomalies (${checks.leaderboardQuality.noDexBuyCount})`],
              ] as Array<[FilterTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  filter === key
                    ? "bg-white text-[#111526] shadow-xs"
                    : "text-slate-500 hover:text-[#111526]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {audit.topTradersUnavailableReason ? (
          <div className="flex items-start gap-3 p-6 text-sm text-amber-800 bg-amber-50/70">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-bold">Top Traders Unavailable for This Token</p>
              <p className="mt-1 text-xs text-amber-700">
                {audit.topTradersUnavailableReason}
              </p>
            </div>
          </div>
        ) : filteredTraders.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 space-y-2">
            <p>
              No wallets in the Top 20 passed the Human-Paced filter for {ticker}.
            </p>
            <button
              type="button"
              onClick={() => setFilter("ALL")}
              className="text-xs font-bold text-[#4F5BFF] hover:underline"
            >
              Show all {audit.totalTradersAnalyzed} flagged bots &amp; non-DEX sellers
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-6 pr-3 text-center w-10">#</th>
                  <th className="py-3 px-3">Wallet</th>
                  <th className="py-3 px-3 text-right">Realized PnL</th>
                  <th className="py-3 px-3">Still Holding (RPC)?</th>
                  <th className="py-3 px-3 text-right">Buys / Sells</th>
                  <th className="py-3 px-4">Classification</th>
                  <th className="py-3 pl-3 pr-6 text-right">Check Wallet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTraders.map((trader) => {
                  const safeExplorer = buildSolscanAccountUrl(trader.address);
                  const gmgnUrl = buildGmgnWalletUrl(trader.address);
                  const canReplay =
                    !demoMode || demoWalletAddresses.has(trader.address);
                  const holdingVerified = trader.holdingSource === "rpc_ata";
                  const onchainVal = trader.onchainHoldingUsd ?? 0;
                  const onchainAmt = trader.onchainBalance ?? 0;

                  return (
                    <tr
                      key={trader.address}
                      className={`${getRowBgClass(trader)} hover:bg-slate-50/90 transition`}
                    >
                      <td
                        className={`py-3.5 pl-6 pr-3 text-center font-bold ${
                          trader.copyable ? "text-emerald-700" : "text-slate-400"
                        }`}
                      >
                        {trader.rank}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#111526]">
                            {trader.address.slice(0, 4)}...
                            {trader.address.slice(-4)}
                          </span>
                          {gmgnUrl ? (
                            <a
                              href={gmgnUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-[#EEF0FF] hover:text-[#4F5BFF]"
                            >
                              GMGN
                            </a>
                          ) : null}
                          {safeExplorer ? (
                            <a
                              href={safeExplorer}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-slate-400 hover:text-[#4F5BFF]"
                              title="View on Solscan"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-extrabold text-[#111526]">
                        {formatCompactUsd(trader.realizedPnlUsd, true)}
                      </td>
                      <td className="py-3.5 px-3">
                        {!holdingVerified ? (
                          <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                            Unverified
                          </span>
                        ) : onchainVal >= 100 ? (
                          <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                            Holding ~{formatCompactUsd(onchainVal)}
                          </span>
                        ) : onchainAmt > 0 ? (
                          <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            &lt; $100
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                            0 on-chain
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-3.5 px-3 text-right text-xs font-semibold ${
                          trader.buyCount === 0
                            ? "text-red-700 font-extrabold"
                            : "text-slate-600"
                        }`}
                      >
                        {trader.buyCount.toLocaleString("en-US")} /{" "}
                        {trader.sellCount.toLocaleString("en-US")}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          title={trader.reasons.join(" · ")}
                          className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${getPillClass(
                            trader.severity
                          )}`}
                        >
                          {trader.label}
                        </span>
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-right">
                        {canReplay ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {onToggleCompare ? (
                              (() => {
                                const inCompare = compareQueue.includes(trader.address);
                                const isQueueFull = !inCompare && compareQueue.length >= 3;
                                return (
                                  <button
                                    type="button"
                                    disabled={isQueueFull}
                                    title={
                                      isQueueFull
                                        ? "Compare queue full (3/3). Remove a slot in Compare to add."
                                        : undefined
                                    }
                                    onClick={() => onToggleCompare(trader.address)}
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-40 ${
                                      inCompare
                                        ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                        : "border-slate-200 bg-white text-slate-600 hover:border-[#4F5BFF] hover:text-[#4F5BFF]"
                                    }`}
                                  >
                                    {inCompare ? (
                                      <>
                                        <Check className="h-3 w-3" /> Added
                                      </>
                                    ) : isQueueFull ? (
                                      "+ Compare (3/3)"
                                    ) : (
                                      "+ Compare"
                                    )}
                                  </button>
                                );
                              })()
                            ) : null}
                            <button
                              type="button"
                              onClick={() => onSelectWallet(trader.address)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#EEF0FF] px-3 py-1.5 text-xs font-bold text-[#4F5BFF] hover:bg-[#4F5BFF] hover:text-white transition"
                            >
                              Check Wallet <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <span
                            title="Live API key required for unindexed wallets"
                            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-400"
                          >
                            Live API only
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
