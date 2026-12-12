"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  HelpCircle,
  Loader2,
  RefreshCw,
  Scale,
  Share2,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UserSearch,
  XCircle,
} from "lucide-react";
import type { ApiXrayTrace } from "@/lib/coingecko-types";
import { GuardedSimCard } from "./GuardedSimCard";
import {
  BASE_EXECUTION_FEE_BPS,
  BENCHMARK_MINTS,
  KNOWN_AUTOMATED_BOTS,
  KNOWN_SOLANA_RELAYERS,
  type LatencyPresetSeconds,
  type PreBuyCheckStatus,
  type TickDelayHorizon,
  type TickReplayResult,
  type TradeLatencyReplay,
  type WalletAuditResult,
  buildGmgnWalletUrl,
  buildSolscanAccountUrl,
  buildSolscanTxUrl,
  derivePoolFlowSummary,
  estimateSafeCopySizeUsd,
  evaluateCopySizeCapacity,
  formatCompactUsd,
  formatParticipationShare,
  formatTicker,
  formatTokenPriceUsd,
  isBase58String,
  resolveInitialWalletAuditControls,
  resolvePresetSideStats,
  summarizePoolFlowBuckets,
  summarizeUniqueTradeReplays,
} from "@/lib/forensics";
import {
  buildWalletJson,
  buildWalletReplaysCsv,
  downloadTextFile,
  exportWalletReceiptPng,
} from "@/lib/export-receipt";

interface WalletAuditViewProps {
  audit: WalletAuditResult;
  initialCopySizeUsd?: number;
  initialDelaySec?: LatencyPresetSeconds;
  demoMode: boolean;
  isSnapshot?: boolean;
  onRefreshLive?: () => void;
  resolvedDomainLabel?: string | null;
  resolvedDomainAt?: string | null;
  connectedAddress?: string | null;
  onSelectToken: (tokenAddress: string) => void;
  onAppendXray?: (trace: ApiXrayTrace) => void;
  isInCompare?: boolean;
  compareCount?: number;
  onToggleCompare?: (walletAddress: string) => void;
  onOpenCompare?: () => void;
}

interface SolanaTxExecutionRow {
  txHash: string;
  blockTime: number | null;
  feePayer: string | null;
  feePayerSponsor: string | null;
  walletInTx: boolean;
  walletRole: "fee_payer" | "signer" | "account_only" | "absent";
  coSigners: string[];
  routerAttestationSigners: string[];
  totalFeeLamports: number | null;
  baseFeeLamports: number;
  priorityFeeLamports: number | null;
  computeUnitsConsumed: number | null;
  effectiveMicroLamportsPerCu: number | null;
  jitoTipLamports: number;
  jitoTipSource: "parsed_transfer" | "balance_delta" | "none";
  usesJitoTip: boolean;
  usesComputeBudgetIx: boolean;
  usesToken2022: boolean;
  dexPrograms: string[];
  rpcErrored: boolean;
  errorReason: string | null;
}

interface SolanaExecutionSummary {
  inspectedCount: number;
  signerTxCount: number;
  accountOnlyCount: number;
  erroredCount: number;
  jitoTxCount: number;
  avgJitoTipLamports: number | null;
  maxJitoTipLamports: number | null;
  avgJitoTipSol: number | null;
  maxJitoTipSol: number | null;
  avgPriorityFeeLamports: number | null;
  maxPriorityFeeLamports: number | null;
  avgPriorityFeeSol: number | null;
  maxPriorityFeeSol: number | null;
  avgTotalFeeSol: number | null;
  medianMicroLamportsPerCu: number | null;
  jitoTipSourceSummary: "parsed_transfer" | "balance_delta" | "mixed" | "none";
  dexPrograms: string[];
  coSigners: string[];
  routerAttestationSigners: string[];
  feePayerSponsors: string[];
  usesToken2022: boolean;
  copyCompetitionTier:
    | "high_jito_tip"
    | "jito_mev_protect"
    | "elevated_fee"
    | "no_jito_observed"
    | "unknown";
  recommendation: string;
}

function formatLamportsSol(lamports: number | null | undefined): string {
  if (typeof lamports !== "number" || !Number.isFinite(lamports)) return "N/A";
  if (lamports === 0) return "0 SOL";
  const solStr = `${(lamports / 1_000_000_000).toFixed(6)} SOL`;
  if (lamports < 10_000) {
    return `${solStr} (${lamports.toLocaleString("en-US")} lam)`;
  }
  return solStr;
}

interface UnmaskRow {
  txHash: string;
  realSigner: string | null;
  coSigners?: string[];
  attestationSigners?: string[];
  relayerInTx?: boolean;
  relayerRole?: "fee_payer" | "signer" | "account_only" | "absent";
  feePayer: string | null;
  feePayerSponsor?: string | null;
  blockTime: number | null;
  rpcErrored: boolean;
  errorReason?: string | null;
}

interface SolanaTxVerificationSummary {
  txHash: string;
  verified: boolean;
  slot: number | null;
  blockTime: number | null;
  feePayer: string | null;
  signers: string[];
  walletRole: "fee_payer" | "signer" | "account_only" | "absent" | null;
  feeLamports: number | null;
  priorityFeeLamports: number | null;
  jitoTipLamports: number;
  solDeltaLamports: number | null;
  tokenChanges: Array<{
    owner: string;
    mint: string;
    decimals?: number;
    deltaRaw?: string;
    deltaUiString?: string;
    deltaUi: number;
  }>;
  tokenBalanceMetadataIncomplete?: boolean;
  rpcErrored: boolean;
  errorReason: string | null;
}

const DELAY_OPTIONS: LatencyPresetSeconds[] = [10, 30, 60, 180];
const COPY_SIZE_OPTIONS = [25, 500, 1000, 5000];

function formatDragDollarCost(copySizeUsd: number, dragBps: number | null): string {
  if (dragBps === null || !Number.isFinite(dragBps)) return "-";
  const cost = (copySizeUsd * dragBps) / 10_000;
  if (cost >= 10) return `-$${Math.round(cost).toLocaleString("en-US")}`;
  return `-$${cost.toFixed(2)}`;
}

function checkStatusStyle(status: PreBuyCheckStatus) {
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

function formatSafeSizeApprox(usd: number): string {
  if (usd < 10) return "<$10";
  if (usd < 1_000) return `~$${Math.round(usd).toLocaleString("en-US")}`;
  return `~${formatCompactUsd(usd)}`;
}

function normalizeSwapDetailCopy(text: string): string {
  return text.replace(/\bsampled swaps\b/gi, "lifetime swaps");
}

function getKnownExecutionOperator(address: string): {
  badge: string;
  detail: string;
  cls: string;
} | null {
  const relayer = KNOWN_SOLANA_RELAYERS[address];
  if (relayer) {
    return {
      badge: "Known App Relayer",
      detail: relayer.label,
      cls: "border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]",
    };
  }
  const bot = KNOWN_AUTOMATED_BOTS[address];
  if (bot) {
    return {
      badge: "Known Automated Bot",
      detail: bot.label,
      cls: "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]",
    };
  }
  return null;
}

export function WalletAuditView({
  audit,
  initialCopySizeUsd,
  initialDelaySec,
  demoMode,
  isSnapshot = false,
  onRefreshLive,
  resolvedDomainLabel = null,
  resolvedDomainAt = null,
  connectedAddress = null,
  onSelectToken,
  onAppendXray,
  isInCompare = false,
  compareCount = 0,
  onToggleCompare,
  onOpenCompare,
}: WalletAuditViewProps) {
  const initialControls = resolveInitialWalletAuditControls({
    copySizeUsd: initialCopySizeUsd,
    delaySec: initialDelaySec,
  });
  const [selectedDelaySec, setSelectedDelaySec] =
    useState<LatencyPresetSeconds>(initialControls.delaySec);
  const [copySizeUsd, setCopySizeUsd] = useState<number>(
    initialControls.copySizeUsd
  );
  const [sideFilter, setSideFilter] = useState<"all" | "buy" | "sell">("all");
  const [showAllRawLegs, setShowAllRawLegs] = useState(false);
  const [showFlowProvenance, setShowFlowProvenance] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [scoreDetailsOpen, setScoreDetailsOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const [unmasking, setUnmasking] = useState(false);
  const [unmaskError, setUnmaskError] = useState<string | null>(null);
  const [unmaskRows, setUnmaskRows] = useState<UnmaskRow[] | null>(null);
  const unmaskAbortRef = useRef<AbortController | null>(null);

  const [execInspecting, setExecInspecting] = useState(false);
  const [execError, setExecError] = useState<string | null>(null);
  const [execSummary, setExecSummary] =
    useState<SolanaExecutionSummary | null>(null);
  const [execRows, setExecRows] = useState<SolanaTxExecutionRow[] | null>(null);
  const execAbortRef = useRef<AbortController | null>(null);

  const [tickByTx, setTickByTx] = useState<Record<string, TickReplayResult>>({});
  const [tickLoadingTx, setTickLoadingTx] = useState<Record<string, boolean>>({});
  const [tickErrByTx, setTickErrByTx] = useState<Record<string, string>>({});
  const tickAbortMapRef = useRef<Map<string, AbortController>>(new Map());

  const [txVerifyByHash, setTxVerifyByHash] = useState<
    Record<string, SolanaTxVerificationSummary>
  >({});
  const [txVerifyLoading, setTxVerifyLoading] = useState<Record<string, boolean>>({});
  const [txVerifyErr, setTxVerifyErr] = useState<Record<string, string>>({});
  const txVerifyAbortMapRef = useRef<Map<string, AbortController>>(new Map());

  useEffect(() => {
    const tickMap = tickAbortMapRef.current;
    const verifyMap = txVerifyAbortMapRef.current;
    return () => {
      unmaskAbortRef.current?.abort();
      execAbortRef.current?.abort();
      tickMap.forEach((ctrl) => ctrl.abort());
      tickMap.clear();
      verifyMap.forEach((ctrl) => ctrl.abort());
      verifyMap.clear();
    };
  }, []);

  useEffect(() => {
    if (!exportMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setExportMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [exportMenuOpen]);

  const mixCounts = useMemo(() => {
    let buy = audit.cadence.buyTxCount;
    let sell = audit.cadence.sellTxCount;
    let distinct = audit.cadence.distinctTokenCount;
    let latestTs = audit.cadence.latestTradeAt ?? null;
    if (buy === undefined || sell === undefined || distinct === undefined) {
      const uniq = summarizeUniqueTradeReplays(audit.replays, 30).uniqueReplays;
      buy = uniq.filter((r) => r.kind === "buy").length;
      sell = uniq.filter((r) => r.kind === "sell").length;
      distinct = new Set(
        uniq.map((r) => r.tokenAddress).filter((a) => a && !BENCHMARK_MINTS.has(a))
      ).size;
      if (!latestTs && uniq[0]?.timestamp) {
        latestTs = uniq[0].timestamp;
      }
    }
    return { buy, sell, distinct, latestTs };
  }, [audit.cadence, audit.replays]);

  const effectiveSideFilter: "all" | "buy" | "sell" =
    (sideFilter === "buy" && mixCounts.buy === 0) ||
    (sideFilter === "sell" && mixCounts.sell === 0)
      ? "all"
      : sideFilter;

  const replaySummary = useMemo(
    () =>
      summarizeUniqueTradeReplays(
        audit.replays,
        selectedDelaySec,
        effectiveSideFilter
      ),
    [audit.replays, selectedDelaySec, effectiveSideFilter]
  );
  const displayedReplays = useMemo(() => {
    if (!showAllRawLegs) {
      return replaySummary.uniqueReplays;
    }
    if (effectiveSideFilter === "all") {
      return audit.replays;
    }
    return audit.replays.filter((r) => r.kind === effectiveSideFilter);
  }, [audit.replays, effectiveSideFilter, replaySummary.uniqueReplays, showAllRawLegs]);

  const displayedRawCount = useMemo(() => {
    if (effectiveSideFilter === "all") return audit.replays.length;
    return audit.replays.filter((r) => r.kind === effectiveSideFilter).length;
  }, [audit.replays, effectiveSideFilter]);

  const activePreset =
    audit.latencyPresets.find((p) => p.delaySec === selectedDelaySec) ??
    audit.latencyPresets[1];

  const sideStats = useMemo(
    () => resolvePresetSideStats(audit, selectedDelaySec),
    [audit, selectedDelaySec]
  );
  const side30Stats = useMemo(
    () => resolvePresetSideStats(audit, 30),
    [audit]
  );
  const poolFlow = useMemo(() => derivePoolFlowSummary(audit), [audit]);
  const flowBuckets = useMemo(
    () => summarizePoolFlowBuckets(audit.replays),
    [audit.replays]
  );
  const copyCapacity = useMemo(
    () =>
      evaluateCopySizeCapacity(
        copySizeUsd,
        poolFlow.medianCandleVolumeUsd,
        poolFlow.sampleCount
      ),
    [copySizeUsd, poolFlow.medianCandleVolumeUsd, poolFlow.sampleCount]
  );
  const safeCopySizeUsd = useMemo(
    () => estimateSafeCopySizeUsd(poolFlow.medianCandleVolumeUsd),
    [poolFlow.medianCandleVolumeUsd]
  );

  const primarySimToken = useMemo(() => {
    const skipped = new Set([
      "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      "So11111111111111111111111111111111111111112",
      "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    ]);
    const pool = [...replaySummary.uniqueReplays, ...audit.replays].filter(
      (r) =>
        typeof r.tokenAddress === "string" &&
        r.tokenAddress.length >= 32 &&
        !skipped.has(r.tokenAddress)
    );
    const chosen = pool.find((r) => r.kind === "buy") ?? pool[0] ?? null;
    if (!chosen) return null;
    return {
      mint: chosen.tokenAddress,
      symbol: formatTicker(chosen.tokenSymbol),
    };
  }, [audit.replays, replaySummary.uniqueReplays]);

  const activeDragBps =
    effectiveSideFilter === "buy"
      ? sideStats.buyMedianDragBps
      : effectiveSideFilter === "sell"
        ? sideStats.sellMedianDragBps
        : activePreset.medianDragBps ??
          replaySummary.medianDragBps ??
          activePreset.avgDragBps;
  const activeDragPct =
    activeDragBps !== null
      ? Math.round((activeDragBps / 100) * 100) / 100
      : effectiveSideFilter === "all"
        ? activePreset.dragPct
        : null;
  const activePresetSampleCount =
    effectiveSideFilter === "buy"
      ? sideStats.buyModeledCount
      : effectiveSideFilter === "sell"
        ? sideStats.sellModeledCount
        : typeof activePreset.modeledCount === "number"
          ? activePreset.modeledCount
          : replaySummary.measuredCount;
  const activeMeanPct = useMemo(() => {
    if (effectiveSideFilter === "all") {
      return activePreset.avgDragBps !== null
        ? Math.round((activePreset.avgDragBps / 100) * 100) / 100
        : null;
    }
    const vals = replaySummary.uniqueReplays
      .map((r) => r.dragBpsBySec[selectedDelaySec])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (vals.length === 0) return null;
    const meanBps = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    return Math.round((meanBps / 100) * 100) / 100;
  }, [
    activePreset.avgDragBps,
    effectiveSideFilter,
    replaySummary.uniqueReplays,
    selectedDelaySec,
  ]);

  const curveColumns = useMemo(() => {
    const baseFeePct = BASE_EXECUTION_FEE_BPS / 100;
    const cols: Array<{
      delaySec: LatencyPresetSeconds | null;
      label: string;
      dragPct: number | null;
    }> = [{ delaySec: null, label: "+0s (0.35% fee)", dragPct: baseFeePct }];
    for (const sec of DELAY_OPTIONS) {
      const p = audit.latencyPresets.find((x) => x.delaySec === sec);
      const valPct =
        effectiveSideFilter === "buy"
          ? resolvePresetSideStats(audit, sec).buyMedianDragPct
          : effectiveSideFilter === "sell"
            ? resolvePresetSideStats(audit, sec).sellMedianDragPct
            : p?.medianDragPct ?? p?.dragPct ?? null;
      cols.push({
        delaySec: sec,
        label: p?.label ?? (sec === 180 ? "+3m" : `+${sec}s`),
        dragPct: valPct,
      });
    }
    return cols;
  }, [audit, effectiveSideFilter]);

  const curvePointsCount = useMemo(
    () => curveColumns.filter((c) => c.dragPct !== null).length,
    [curveColumns]
  );

  const maxCurveDragPct = useMemo(() => {
    const peak = curveColumns.reduce(
      (acc, pt) => (pt.dragPct !== null ? Math.max(acc, pt.dragPct) : acc),
      0
    );
    return Math.max(0.5, peak * 1.28);
  }, [curveColumns]);

  const toneColors =
    audit.verdictTone === "green"
      ? "text-[#059669]"
      : audit.verdictTone === "amber"
        ? "text-[#B45309]"
        : audit.verdictTone === "neutral"
          ? "text-[#474F66]"
          : "text-[#BE123C]";

  const safeAccountUrl = buildSolscanAccountUrl(audit.walletAddress);
  const gmgnWalletUrl = buildGmgnWalletUrl(audit.walletAddress);
  const realizedColor =
    audit.lifetime.realizedPnlUsd === null
      ? "text-[#474F66]"
      : audit.lifetime.realizedPnlUsd >= 0
        ? "text-[#059669]"
        : "text-[#BE123C]";

  const relayerTxHashes = audit.replays
    .map((r) => r.txHash)
    .filter(
      (h, idx, arr) => isBase58String(h, 64, 96) && arr.indexOf(h) === idx
    )
    .slice(0, 3);

  async function handleCopyWallet() {
    try {
      await navigator.clipboard.writeText(audit.walletAddress);
      setCopiedAddr(true);
      setTimeout(() => setCopiedAddr(false), 1500);
    } catch {
      // Ignore
    }
  }

  async function handleCopyWalletJson() {
    try {
      await navigator.clipboard.writeText(
        buildWalletJson(audit, selectedDelaySec, copySizeUsd)
      );
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // Ignore
    }
  }

  function handleExportWalletCsv() {
    const csv = buildWalletReplaysCsv(audit, selectedDelaySec, copySizeUsd);
    const short = `${audit.walletAddress.slice(0, 6)}-${audit.walletAddress.slice(-4)}`;
    downloadTextFile(csv, `parallax-wallet-${short}.csv`);
  }

  async function handleCopyShareLink() {
    try {
      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : "https://parallax.tatthang.io";
      await navigator.clipboard.writeText(`${origin}/w/${audit.walletAddress}`);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      // Ignore
    }
  }

  async function handleTickReplay(r: TradeLatencyReplay) {
    if (
      demoMode ||
      !isBase58String(r.txHash, 64, 96) ||
      !isBase58String(r.poolAddress, 32, 44) ||
      !isBase58String(r.tokenAddress, 32, 44) ||
      r.walletPriceUsd === null ||
      !Number.isFinite(r.walletPriceUsd) ||
      r.walletPriceUsd <= 0
    ) {
      return;
    }
    const ms = Date.parse(r.timestamp);
    if (!Number.isFinite(ms)) return;
    const ts = Math.floor(ms / 1000);
    const kind = r.kind.toLowerCase() === "sell" ? "sell" : "buy";

    tickAbortMapRef.current.get(r.txHash)?.abort();
    const controller = new AbortController();
    tickAbortMapRef.current.set(r.txHash, controller);

    setTickLoadingTx((prev) => ({ ...prev, [r.txHash]: true }));
    setTickErrByTx((prev) => {
      const next = { ...prev };
      delete next[r.txHash];
      return next;
    });

    try {
      const params = new URLSearchParams({
        wallet: audit.walletAddress,
        pool: r.poolAddress,
        token: r.tokenAddress,
        txHash: r.txHash,
        ts: String(ts),
        kind,
        walletPrice: String(r.walletPriceUsd),
      });
      const res = await fetch(`/api/tick-replay?${params.toString()}`, {
        signal: controller.signal,
      });
      const json = (await res.json()) as {
        replay?: TickReplayResult;
        xray?: ApiXrayTrace;
        error?: string;
      };
      if (controller.signal.aborted) return;
      if (json.xray) {
        onAppendXray?.(json.xray);
      }
      if (!res.ok || !json.replay) {
        throw new Error(json.error || "Failed to load +2s/+5s/+10s tick tape.");
      }
      setTickByTx((prev) => ({ ...prev, [r.txHash]: json.replay! }));
    } catch (err) {
      if (controller.signal.aborted) return;
      setTickByTx((prev) => {
        const next = { ...prev };
        delete next[r.txHash];
        return next;
      });
      setTickErrByTx((prev) => ({
        ...prev,
        [r.txHash]:
          err instanceof Error ? err.message : "Tick tape verification failed.",
      }));
    } finally {
      if (!controller.signal.aborted) {
        setTickLoadingTx((prev) => ({ ...prev, [r.txHash]: false }));
      }
    }
  }

  async function handleVerifyTx(txHash: string) {
    if (!isBase58String(txHash, 64, 96)) return;
    txVerifyAbortMapRef.current.get(txHash)?.abort();
    const controller = new AbortController();
    txVerifyAbortMapRef.current.set(txHash, controller);

    setTxVerifyLoading((prev) => ({ ...prev, [txHash]: true }));
    setTxVerifyErr((prev) => {
      const next = { ...prev };
      delete next[txHash];
      return next;
    });

    try {
      const res = await fetch(
        `/api/tx-verify?tx=${encodeURIComponent(txHash)}&wallet=${encodeURIComponent(audit.walletAddress)}`,
        { signal: controller.signal }
      );
      const json = (await res.json()) as {
        verification?: SolanaTxVerificationSummary;
        xray?: ApiXrayTrace;
        error?: string;
      };
      if (controller.signal.aborted) return;
      if (json.xray) {
        onAppendXray?.(json.xray);
      }
      if (!res.ok || !json.verification) {
        throw new Error(json.error || "Solana RPC verification failed.");
      }
      setTxVerifyByHash((prev) => ({ ...prev, [txHash]: json.verification! }));
    } catch (err) {
      if (controller.signal.aborted) return;
      setTxVerifyByHash((prev) => {
        const next = { ...prev };
        delete next[txHash];
        return next;
      });
      setTxVerifyErr((prev) => ({
        ...prev,
        [txHash]:
          err instanceof Error ? err.message : "Failed to verify tx on Solana.",
      }));
    } finally {
      if (!controller.signal.aborted) {
        setTxVerifyLoading((prev) => ({ ...prev, [txHash]: false }));
      }
    }
  }

  async function handleUnmaskRelayer() {
    if (relayerTxHashes.length === 0) return;
    unmaskAbortRef.current?.abort();
    const controller = new AbortController();
    unmaskAbortRef.current = controller;

    setUnmasking(true);
    setUnmaskError(null);
    try {
      const res = await fetch(
        `/api/unmask?relayer=${encodeURIComponent(audit.walletAddress)}&txs=${encodeURIComponent(relayerTxHashes.join(","))}`,
        { signal: controller.signal }
      );
      const json = (await res.json()) as {
        results?: UnmaskRow[];
        xray?: ApiXrayTrace;
        error?: string;
      };
      if (controller.signal.aborted) return;
      if (json.xray) {
        onAppendXray?.(json.xray);
      }
      if (!res.ok || !json.results) {
        throw new Error(json.error || "Failed to inspect relayer transactions.");
      }
      setUnmaskRows(json.results);
    } catch (err) {
      if (controller.signal.aborted) return;
      setUnmaskRows(null);
      setUnmaskError(
        err instanceof Error ? err.message : "Failed to query Solana RPC."
      );
    } finally {
      if (!controller.signal.aborted) {
        setUnmasking(false);
      }
    }
  }

  async function handleInspectSolanaExecution() {
    if (relayerTxHashes.length === 0) return;
    execAbortRef.current?.abort();
    const controller = new AbortController();
    execAbortRef.current = controller;

    setExecInspecting(true);
    setExecError(null);
    try {
      const res = await fetch(
        `/api/solana-execution?wallet=${encodeURIComponent(audit.walletAddress)}&txs=${encodeURIComponent(relayerTxHashes.join(","))}`,
        { signal: controller.signal }
      );
      const json = (await res.json()) as {
        summary?: SolanaExecutionSummary;
        results?: SolanaTxExecutionRow[];
        xray?: ApiXrayTrace;
        error?: string;
      };
      if (controller.signal.aborted) return;
      if (json.xray) {
        onAppendXray?.(json.xray);
      }
      if (!res.ok || !json.summary || !json.results) {
        throw new Error(
          json.error || "Failed to inspect Solana execution metadata."
        );
      }
      setExecSummary(json.summary);
      setExecRows(json.results);
    } catch (err) {
      if (controller.signal.aborted) return;
      setExecSummary(null);
      setExecRows(null);
      setExecError(
        err instanceof Error ? err.message : "Failed to query Solana RPC."
      );
    } finally {
      if (!controller.signal.aborted) {
        setExecInspecting(false);
      }
    }
  }

  const checkCards = [
    {
      title: "1. Real Human vs Bot / App Relayer",
      item: audit.preCopyChecks.humanVsBot,
    },
    {
      title: "2. Repeatable Skill vs 1-Hit Wonder (ex-Top1)",
      item: audit.preCopyChecks.skillVsOneHit,
    },
    {
      title: "3. Trade Pace & Transfer Funding",
      item: audit.preCopyChecks.cadenceAndFunding,
    },
    {
      title: "4. Modeled Delay Cost (Conservative 1m Heuristic)",
      item: audit.preCopyChecks.measuredDelay,
    },
  ];

  const plainTakeaway = (() => {
    if (audit.knownOperator?.kind === "app_relayer") {
      return "Shared app relayer mixing orders across many users. Skip copying this address directly.";
    }
    if (audit.knownOperator) {
      return "Automated operator executing faster than manual copy-trading can match.";
    }
    if (audit.copyabilityScore === null) {
      return "No modeled swaps in the recent window. Historical lifetime PnL is preserved below without inventing a live score.";
    }
    if (copyCapacity.status === "exceeds" && safeCopySizeUsd !== null) {
      return `Wallet-level cap: ${formatSafeSizeApprox(safeCopySizeUsd)}/order (10% of this wallet's median sampled 1m flow across pools); $${copySizeUsd.toLocaleString("en-US")} is ${(typeof copyCapacity.shareOf1mVolPct === "number" ? copyCapacity.shareOf1mVolPct / 100 : 1).toFixed(1)}x that median flow.`;
    }
    if (audit.cadence.isHighEntryDrag) {
      return "Recent entries moved 5%+ adversely within 30 seconds, eroding copy follower fills.";
    }
    if (audit.cadence.isSmallRecentSample) {
      return "Recent sample is too narrow or has fewer than 2 modeled buys to confirm repeatable cadence.";
    }
    if (audit.transfers.inboundFundedSymbols.length > 0) {
      return `Prior inbound transfers matched sold tokens (${audit.transfers.inboundFundedSymbols.slice(0, 3).join(", ")}); verify token origin before following.`;
    }
    if (audit.verdictTone === "green" && safeCopySizeUsd !== null) {
      return `Human cadence verified; wallet-level cap ${formatSafeSizeApprox(safeCopySizeUsd)}/order (10% of this wallet's median sampled 1m flow across pools).`;
    }
    return "Caution signals appeared in recent swaps. Review the four forensic checks below before following.";
  })();

  const verdictSurfaceCls =
    audit.verdictTone === "green"
      ? "border-[#A7F3D0] border-t-[4px] border-t-[#059669] bg-gradient-to-br from-[#ECFDF5] via-[#F7FEFB] to-white shadow-[0_6px_22px_rgba(5,150,105,0.09)]"
      : audit.verdictTone === "amber"
        ? "border-[#FDE68A] border-t-[4px] border-t-[#D97706] bg-gradient-to-br from-[#FFFBEB] via-[#FFFDF5] to-white shadow-[0_6px_22px_rgba(217,119,6,0.10)]"
        : audit.verdictTone === "red"
          ? "border-[#FECDD3] border-t-[4px] border-t-[#E11D48] bg-gradient-to-br from-[#FFF1F2] via-[#FFF8F9] to-white shadow-[0_6px_22px_rgba(225,29,72,0.10)]"
          : "border-[#CFD6FF] border-t-[4px] border-t-[#4F5BFF] bg-gradient-to-br from-[#F4F6FF] via-[#FAFBFD] to-white shadow-[0_4px_18px_rgba(79,91,255,0.07)]";

  return (
    <div className="space-y-5">
      {audit.coverage.degraded && audit.verdictTone !== "red" ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-xs font-medium text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <strong className="font-bold">Degraded Upstream Coverage:</strong>{" "}
            {audit.coverage.missingSources.join(", ")}. Green Copyable status is withheld until full pool/wallet verification succeeds.
          </div>
        </div>
      ) : null}

      {/* Top Verdict Card + Delay Controls */}
      <section className="grid gap-4 lg:grid-cols-[1.25fr_1fr] items-start">
        <div className={`rounded-xl border p-6 text-[#111526] flex flex-col gap-5 tabular-nums ${verdictSurfaceCls}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C647D]">
                <span className="font-semibold text-[#474F66]">
                  Pre-Copy Verdict
                </span>
                <span className="rounded-md border border-[#E4E7F0] bg-white/90 px-2 py-0.5 font-mono text-xs text-[#5C647D]">
                  {audit.fetchedAt
                    ? demoMode || isSnapshot
                      ? `Snapshot ${audit.fetchedAt.slice(0, 10)}`
                      : `Fetched ${audit.fetchedAt.slice(11, 16)} UTC`
                    : demoMode || isSnapshot
                      ? "Snapshot"
                      : "Fetched"}
                </span>
                {isSnapshot && !demoMode ? (
                  <span className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-xs font-semibold text-[#92400E]">
                    Cached Snapshot
                  </span>
                ) : null}
                {isSnapshot && !demoMode && onRefreshLive ? (
                  <button
                    type="button"
                    onClick={onRefreshLive}
                    title="Fetch live CoinGecko audit for this wallet"
                    className="inline-flex items-center gap-1 rounded-md border border-[#D5D9E6] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh Live
                  </button>
                ) : null}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-lg font-bold text-[#111526]">
                  {audit.walletAddress.slice(0, 6)}...
                  {audit.walletAddress.slice(-6)}
                </h2>
                {resolvedDomainLabel ? (
                  <span
                    title={`Registry owner · classic .sol${resolvedDomainAt ? ` (resolved ${resolvedDomainAt.slice(11, 16)} UTC)` : ""}`}
                    className="rounded-md border border-[#C7CEFF] bg-[#EEF0FF] px-2 py-0.5 font-mono text-xs font-semibold text-[#4F5BFF]"
                  >
                    {resolvedDomainLabel}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyWallet()}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E4E7F0] bg-white/90 px-2 py-0.5 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF]"
                  >
                    {copiedAddr ? (
                      <Check className="h-3 w-3 text-[#059669]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedAddr ? "Copied" : "Copy"}
                  </button>
                  {gmgnWalletUrl ? (
                    <a
                      href={gmgnWalletUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md border border-[#E4E7F0] bg-white/90 px-2 py-0.5 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF]"
                    >
                      GMGN
                    </a>
                  ) : null}
                  {safeAccountUrl ? (
                    <a
                      href={safeAccountUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#5C647D] hover:text-[#4F5BFF] inline-flex items-center"
                      title="Open on Solscan"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : null}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onToggleCompare ? (
                isInCompare ? (
                  <button
                    type="button"
                    onClick={() => onOpenCompare?.()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F5BFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3E4AE8] transition"
                  >
                    <Scale className="h-3.5 w-3.5" />
                    In Compare ({compareCount}) &rarr;
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={compareCount >= 3}
                    title={
                      compareCount >= 3
                        ? "Compare queue full (3/3). Remove a slot in Compare to add."
                        : undefined
                    }
                    onClick={() => onToggleCompare(audit.walletAddress)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5D9E6] bg-white px-3.5 py-2 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] disabled:opacity-40 transition"
                  >
                    <Scale className="h-3.5 w-3.5" />
                    {compareCount >= 3 ? "+ Compare (3/3)" : "+ Compare"}
                  </button>
                )
              ) : null}

              <div ref={exportMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((prev) => !prev)}
                  aria-expanded={exportMenuOpen}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5D9E6] bg-white px-3.5 py-2 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#5C647D]" />
                </button>

                {exportMenuOpen ? (
                  <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-[#E4E7F0] bg-white p-1.5 shadow-lg text-xs text-[#111526]">
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyShareLink();
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#F8F9FB]"
                    >
                      {copiedShare ? (
                        <Check className="h-3.5 w-3.5 text-[#059669]" />
                      ) : (
                        <Share2 className="h-3.5 w-3.5 text-[#5C647D]" />
                      )}
                      <span>{copiedShare ? "Copied Share Link" : "Share Card Link"}</span>
                    </button>
                    <a
                      href={`https://dial.to/?action=${encodeURIComponent(`solana-action:https://parallax.tatthang.io/api/actions/audit?wallet=${audit.walletAddress}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setExportMenuOpen(false)}
                      className="w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#F8F9FB]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
                        Solana Blink
                      </span>
                      <ExternalLink className="h-3 w-3 text-[#5C647D]" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        void exportWalletReceiptPng(
                          audit,
                          selectedDelaySec,
                          demoMode ? "demo" : "live"
                        );
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#F8F9FB]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#5C647D]" />
                      <span>Export PNG Receipt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleExportWalletCsv();
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#F8F9FB]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#5C647D]" />
                      <span>Download CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyWalletJson();
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[#F8F9FB]"
                    >
                      {copiedJson ? (
                        <Check className="h-3.5 w-3.5 text-[#059669]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-[#5C647D]" />
                      )}
                      <span>{copiedJson ? "Copied JSON" : "Copy JSON"}</span>
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5C647D]">
                Cadence Score
              </div>
              <div className={`text-3xl font-bold tracking-tight ${toneColors}`}>
                {audit.copyabilityScore !== null ? (
                  <>
                    {audit.copyabilityScore}
                    <span className="text-base font-normal text-[#5C647D]">
                      /100
                    </span>
                  </>
                ) : (
                  "N/A"
                )}
              </div>
              <div className="text-xs font-semibold text-[#111526] mt-0.5">
                {audit.verdictLabel}
              </div>
              {copyCapacity.status === "exceeds" ||
              (poolFlow.medianCandleVolumeUsd === 0 &&
                poolFlow.sampleCount > 0) ? (
                <div className="mt-1 inline-flex items-center gap-1 rounded-md border border-[#FECDD3] bg-[#FFF1F2] px-2 py-0.5 text-[11px] font-semibold text-[#9F1239]">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>
                    Size Gate (${copySizeUsd.toLocaleString("en-US")}): FAIL · Max{" "}
                    {safeCopySizeUsd !== null
                      ? `${formatSafeSizeApprox(safeCopySizeUsd)}/order`
                      : "$0/order"}
                  </span>
                </div>
              ) : copyCapacity.status === "tight" ||
                (safeCopySizeUsd !== null && safeCopySizeUsd < copySizeUsd) ? (
                <div className="mt-1 inline-flex items-center gap-1 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>
                    Size Gate (${copySizeUsd.toLocaleString("en-US")}): TIGHT · Max{" "}
                    {safeCopySizeUsd !== null
                      ? `${formatSafeSizeApprox(safeCopySizeUsd)}/order`
                      : "<$10/order"}
                  </span>
                </div>
              ) : copyCapacity.status === "ok" &&
                typeof copyCapacity.shareOf1mVolPct === "number" ? (
                <div className="mt-1 inline-flex items-center gap-1 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                  <span>
                    Size Gate (${copySizeUsd.toLocaleString("en-US")}): PASS ({copyCapacity.shareOf1mVolPct.toFixed(1)}% 1m flow)
                  </span>
                </div>
              ) : null}
              {audit.uniqueMeasuredTxCount > 0 ? (
                <div className="text-xs text-[#5C647D] mt-0.5">
                  Based on {audit.uniqueMeasuredTxCount} measured swaps
                </div>
              ) : null}
            </div>

            <div>
              <div
                className={`text-3xl font-bold tracking-tight ${
                  (audit.exTop1.realizedPnlExTop1Usd ?? 0) > 0
                    ? "text-[#059669]"
                    : "text-[#B45309]"
                }`}
              >
                {formatCompactUsd(audit.exTop1.realizedPnlExTop1Usd, true)}
              </div>
              <div className="text-xs font-medium text-[#5C647D] mt-0.5">
                PnL Excl. #1 Coin (Top-30)
                {audit.exTop1.topTokenSymbol
                  ? ` (${formatTicker(audit.exTop1.topTokenSymbol)})`
                  : ""}
              </div>
            </div>

            <div>
              <div className="text-3xl font-bold tracking-tight text-[#BE123C]">
                {activeDragPct !== null
                  ? `-${activeDragPct.toFixed(2)}%`
                  : "N/A"}
              </div>
              <div className="text-xs font-medium text-[#5C647D] mt-0.5">
                {activePresetSampleCount > 0 && activeDragPct !== null
                  ? `${activePreset.label} Median (n=${activePresetSampleCount}/${audit.uniqueRecentTxCount} txs${(activePreset.carryForwardCount ?? 0) > 0 && effectiveSideFilter === "all" ? ` · ${activePreset.exactCandleCount ?? 0} exact / ${activePreset.carryForwardCount} carry-fwd` : ""})`
                  : audit.uniqueMeasuredTxCount > 0
                    ? `${activePreset.label} No Candles`
                    : `${activePreset.label} No 1m Candles`}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#E4E7F0] bg-white/85 px-3.5 py-2.5 text-xs space-y-0.5">
            <p className="font-semibold text-[#111526] leading-snug">
              {plainTakeaway}
            </p>
            <p className="text-[#5C647D]">
              Historical sample. Actual fills depend on live liquidity, routing, and fees.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-[#E4E7F0] pt-3.5 text-xs">
            <div>
              <span className="text-[#5C647D] block">Lifetime Realized</span>
              <span className={`text-sm font-bold ${realizedColor}`}>
                {formatCompactUsd(audit.lifetime.realizedPnlUsd, true)}
              </span>
            </div>
            <div>
              <span className="text-[#5C647D] block">Win Rate (Top 30)</span>
              <span className="text-sm font-bold text-[#111526]">
                {audit.lifetime.winRatePct !== null
                  ? `${audit.lifetime.winRatePct}% (${audit.lifetime.closedTokenCount} tokens)`
                  : "N/A"}
              </span>
            </div>
            <div>
              <span className="text-[#5C647D] block">Current Holdings</span>
              <span className="text-sm font-bold text-[#111526]">
                {formatCompactUsd(audit.portfolio.totalValueUsd)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#E4E7F0] pt-3 text-xs text-[#5C647D]">
            <span>
              <strong className="text-[#474F66] font-medium">Last Active:</strong>{" "}
              <span className="font-mono text-[#111526]">
                {mixCounts.latestTs
                  ? `${mixCounts.latestTs.replace("T", " ").slice(0, 16)} UTC`
                  : "None in window"}
              </span>
            </span>
            <span>
              <strong className="text-[#474F66] font-medium">Recent Mix:</strong>{" "}
              <span className="font-mono text-[#111526]">
                {mixCounts.buy}B / {mixCounts.sell}S
              </span>
              {mixCounts.buy > 0 && mixCounts.sell === 0 ? (
                <span className="ml-1.5 rounded border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-xs font-semibold text-[#92400E]">
                  Buy-only sample
                </span>
              ) : mixCounts.sell > 0 && mixCounts.buy === 0 ? (
                <span className="ml-1.5 rounded border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-xs font-semibold text-[#92400E]">
                  Sell-only sample
                </span>
              ) : null}
            </span>
            <span>
              <strong className="text-[#474F66] font-medium">Tokens Traded:</strong>{" "}
              <span className="font-mono text-[#111526]">{mixCounts.distinct}</span>
            </span>
          </div>

          {/* Relayer Unmask Action */}
          {audit.knownOperator?.canUnmaskRelayer && relayerTxHashes.length > 0 ? (
            <div className="rounded-xl bg-white/90 border border-[#E4E7F0] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#92400E] flex items-center gap-1.5">
                  <UserSearch className="h-4 w-4 text-[#B45309]" />
                  Shared Relayer Detected: Inspect Co-Signers (Solana RPC)
                </span>
                <button
                  type="button"
                  disabled={unmasking}
                  onClick={() => void handleUnmaskRelayer()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F5BFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3E4AE8] disabled:opacity-60 transition"
                >
                  {unmasking ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : unmaskRows ? (
                    unmaskRows.some((r) => !r.rpcErrored)
                      ? "Re-run Co-Signer Lookup"
                      : "Retry Co-Signer Lookup"
                  ) : (
                    "Inspect Co-Signers (RPC)"
                  )}
                </button>
              </div>
              {unmaskError ? (
                <p className="text-xs text-[#BE123C]">{unmaskError}</p>
              ) : null}
              {unmaskRows ? (
                <div className="space-y-1.5 text-xs">
                  {unmaskRows.map((row) => {
                    const txUrl = buildSolscanTxUrl(row.txHash);
                    const feePayerUrl = row.feePayer
                      ? buildSolscanAccountUrl(row.feePayer)
                      : null;
                    const otherSigners = (row.coSigners ?? []).filter(
                      (addr) => addr !== row.feePayer
                    );
                    const attestationSigners = row.attestationSigners ?? [];
                    const hasObservedSigners =
                      otherSigners.length > 0 ||
                      attestationSigners.length > 0 ||
                      (Boolean(row.feePayer) && row.feePayer !== audit.walletAddress);
                    return (
                      <div
                        key={row.txHash}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E7F0] bg-white px-3 py-1.5 font-mono"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          {txUrl ? (
                            <a
                              href={txUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#111526] hover:text-[#4F5BFF] hover:underline"
                            >
                              tx {row.txHash.slice(0, 6)}...{row.txHash.slice(-4)}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-[#5C647D]">
                              tx {row.txHash.slice(0, 6)}...{row.txHash.slice(-4)}
                            </span>
                          )}
                          {row.feePayer ? (
                            feePayerUrl ? (
                              <a
                                href={feePayerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded bg-[#F1F3F8] px-1.5 py-0.5 text-xs text-[#111526] hover:underline"
                              >
                                Fee Payer: {row.feePayer.slice(0, 4)}...
                                {row.feePayer.slice(-4)}
                                {row.feePayer === audit.walletAddress ? " (Relayer)" : ""}
                              </a>
                            ) : (
                              <span className="rounded bg-[#F1F3F8] px-1.5 py-0.5 text-xs text-[#474F66]">
                                Fee Payer: {row.feePayer.slice(0, 4)}...
                                {row.feePayer.slice(-4)}
                                {row.feePayer === audit.walletAddress ? " (Relayer)" : ""}
                              </span>
                            )
                          ) : null}
                        </div>
                        {row.errorReason ? (
                          <span className="text-[#5C647D] font-sans text-xs">
                            {row.errorReason}
                          </span>
                        ) : hasObservedSigners ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {otherSigners.slice(0, 2).map((signerAddr) => {
                              const signerUrl = buildSolscanAccountUrl(signerAddr);
                              return signerUrl ? (
                                <a
                                  key={`os-${signerAddr}`}
                                  href={signerUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Observed co-signing account on Solscan (not confirmed as trader wallet)"
                                  className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-xs font-semibold text-[#065F46] hover:underline"
                                >
                                  Other Signer: {signerAddr.slice(0, 4)}...
                                  {signerAddr.slice(-4)}
                                </a>
                              ) : (
                                <span
                                  key={`os-${signerAddr}`}
                                  className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-xs font-semibold text-[#065F46]"
                                >
                                  Other Signer: {signerAddr.slice(0, 4)}...
                                  {signerAddr.slice(-4)}
                                </span>
                              );
                            })}
                            {attestationSigners.slice(0, 1).map((attAddr) => {
                              const attUrl = buildSolscanAccountUrl(attAddr);
                              return attUrl ? (
                                <a
                                  key={`att-u-${attAddr}`}
                                  href={attUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Known Jupiter signer observed on a Jupiter v6 transaction (not a copyable trader wallet)"
                                  className="rounded bg-[#F1F3F8] px-2 py-0.5 text-xs text-[#474F66] hover:underline"
                                >
                                  Known Jupiter Signer: {attAddr.slice(0, 4)}...
                                  {attAddr.slice(-4)}
                                </a>
                              ) : (
                                <span
                                  key={`att-u-${attAddr}`}
                                  className="rounded bg-[#F1F3F8] px-2 py-0.5 text-xs text-[#474F66]"
                                >
                                  Known Jupiter Signer: {attAddr.slice(0, 4)}...
                                  {attAddr.slice(-4)}
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-[#5C647D] font-sans text-xs">
                            No other signers observed (relayer signed alone)
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#5C647D]">
                  Reads Solana <code className="font-mono">getTransaction (v1)</code> on up to 3 confirmed swaps signed by this relayer, listing observed fee payers and co-signing accounts.
                </p>
              )}
            </div>
          ) : null}

          {/* On-Demand Solana Execution Fingerprint (Jito, Priority Fee, DEX Program) */}
          {relayerTxHashes.length > 0 ? (
            <div className="rounded-xl bg-white/90 border border-[#E4E7F0] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#111526] flex items-center gap-1.5">
                  <Cpu className="h-4 w-4 text-[#4F5BFF]" />
                  Solana Execution Check (RPC)
                </span>
                <button
                  type="button"
                  disabled={execInspecting}
                  onClick={() => void handleInspectSolanaExecution()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5D9E6] bg-white px-3 py-1.5 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] disabled:opacity-60 transition"
                >
                  {execInspecting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : execSummary ? (
                    execSummary.inspectedCount > 0
                      ? "Re-run Execution Check"
                      : "Retry Execution Check"
                  ) : (
                    "Inspect Solana Execution (RPC)"
                  )}
                </button>
              </div>
              {execError ? (
                <p className="text-xs text-[#BE123C]">{execError}</p>
              ) : null}
              {execSummary && execRows ? (
                <div className="space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                        execSummary.copyCompetitionTier === "high_jito_tip"
                          ? "border-rose-200 bg-rose-50 text-[#BE123C]"
                          : execSummary.copyCompetitionTier === "jito_mev_protect" ||
                              execSummary.copyCompetitionTier === "elevated_fee"
                            ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                            : execSummary.copyCompetitionTier === "no_jito_observed"
                              ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                              : "border-[#E4E7F0] bg-white text-[#474F66]"
                      }`}
                    >
                      {execSummary.copyCompetitionTier === "high_jito_tip"
                        ? "High Jito Tip"
                        : execSummary.copyCompetitionTier === "jito_mev_protect"
                          ? "Small Jito Tip Observed"
                          : execSummary.copyCompetitionTier === "elevated_fee"
                            ? "Elevated Priority Fee"
                            : execSummary.copyCompetitionTier === "no_jito_observed"
                              ? "No Jito Tip Observed"
                              : "Unclassified / Partial"}
                    </span>
                    {execSummary.usesToken2022 ? (
                      <span className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-xs font-semibold text-[#92400E]">
                        Token-2022 Swap
                      </span>
                    ) : null}
                    {execSummary.dexPrograms.map((dex) => (
                      <span
                        key={dex}
                        className="rounded border border-[#E4E7F0] bg-white px-2 py-0.5 text-xs font-medium text-[#474F66]"
                      >
                        {dex}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-lg border border-[#E4E7F0] bg-white p-2.5 text-xs">
                    <div className="min-w-0">
                      <span className="text-[#5C647D] block">Avg Priority Fee</span>
                      <span className="font-mono font-semibold text-[#111526] break-words">
                        {formatLamportsSol(execSummary.avgPriorityFeeLamports)}
                      </span>
                      {execSummary.medianMicroLamportsPerCu !== null ? (
                        <span className="block font-mono text-xs text-[#5C647D]">
                          {execSummary.medianMicroLamportsPerCu.toLocaleString("en-US")}{" "}
                          uLam/CU
                        </span>
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <span className="text-[#5C647D] block">Jito Tips (3-tx sample)</span>
                      <span className="font-mono font-semibold text-[#111526]">
                        {execSummary.jitoTxCount}/{execSummary.signerTxCount} signed txs
                      </span>
                      {execSummary.avgJitoTipLamports !== null ? (
                        <span className="block font-mono text-xs text-[#B45309] break-words">
                          avg {formatLamportsSol(execSummary.avgJitoTipLamports)}
                        </span>
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <span className="text-[#5C647D] block">Signer Roles</span>
                      <span className="font-mono font-semibold text-[#111526]">
                        {execSummary.coSigners.length} co-signer{execSummary.coSigners.length === 1 ? "" : "s"}
                      </span>
                      {execSummary.routerAttestationSigners.length > 0 ? (
                        <span className="block font-mono text-xs text-[#5C647D]">
                          +{execSummary.routerAttestationSigners.length} router attest
                        </span>
                      ) : execSummary.accountOnlyCount > 0 ? (
                        <span className="block font-mono text-xs text-[#5C647D]">
                          {execSummary.accountOnlyCount} account-only tx
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <p className="text-xs text-[#5C647D] leading-relaxed">
                    {execSummary.recommendation}
                  </p>

                  {!audit.knownOperator?.canUnmaskRelayer &&
                  (execSummary.feePayerSponsors.length > 0 ||
                    execSummary.routerAttestationSigners.length > 0 ||
                    execSummary.coSigners.length > 0) ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {execSummary.feePayerSponsors.slice(0, 2).map((fp) => {
                        const fpUrl = buildSolscanAccountUrl(fp);
                        const op = getKnownExecutionOperator(fp);
                        const labelText = op
                          ? `Fee Payer: ${fp.slice(0, 4)}...${fp.slice(-4)} · ${op.badge}`
                          : `Fee Payer: ${fp.slice(0, 4)}...${fp.slice(-4)}`;
                        const pillCls = op
                          ? op.cls
                          : "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]";
                        return fpUrl ? (
                          <a
                            key={`fp-${fp}`}
                            href={fpUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={op ? op.detail : "External transaction fee payer"}
                            className={`rounded border px-2 py-0.5 font-mono text-xs hover:underline ${pillCls}`}
                          >
                            {labelText}
                          </a>
                        ) : (
                          <span
                            key={`fp-${fp}`}
                            title={op ? op.detail : undefined}
                            className={`rounded border px-2 py-0.5 font-mono text-xs ${pillCls}`}
                          >
                            {labelText}
                          </span>
                        );
                      })}
                      {execSummary.routerAttestationSigners.slice(0, 2).map((att) => {
                        const attUrl = buildSolscanAccountUrl(att);
                        return attUrl ? (
                          <a
                            key={`att-${att}`}
                            href={attUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Known Jupiter signer observed on a Jupiter v6 transaction (not a copyable trader wallet)"
                            className="rounded bg-[#F1F3F8] px-2 py-0.5 font-mono text-xs text-[#474F66] hover:underline"
                          >
                            Known Jupiter Signer: {att.slice(0, 4)}...{att.slice(-4)}
                          </a>
                        ) : (
                          <span
                            key={`att-${att}`}
                            className="rounded bg-[#F1F3F8] px-2 py-0.5 font-mono text-xs text-[#474F66]"
                          >
                            Known Jupiter Signer: {att.slice(0, 4)}...{att.slice(-4)}
                          </span>
                        );
                      })}
                      {execSummary.coSigners.slice(0, 3).map((cs) => {
                        const csUrl = buildSolscanAccountUrl(cs);
                        const op = getKnownExecutionOperator(cs);
                        const labelText = op
                          ? `Co-Signer: ${cs.slice(0, 4)}...${cs.slice(-4)} · ${op.badge}`
                          : `Co-Signer: ${cs.slice(0, 4)}...${cs.slice(-4)}`;
                        const pillCls = op
                          ? op.cls
                          : "border-[#C7CEFF] bg-[#EEF0FF] text-[#4F5BFF]";
                        return csUrl ? (
                          <a
                            key={`cs-${cs}`}
                            href={csUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={op ? op.detail : "Additional transaction signer"}
                            className={`rounded border px-2 py-0.5 font-mono text-xs hover:underline ${pillCls}`}
                          >
                            {labelText}
                          </a>
                        ) : (
                          <span
                            key={`cs-${cs}`}
                            title={op ? op.detail : undefined}
                            className={`rounded border px-2 py-0.5 font-mono text-xs ${pillCls}`}
                          >
                            {labelText}
                          </span>
                        );
                      })}
                    </div>
                  ) : null}

                  <div className="space-y-1">
                    {execRows.map((row) => {
                      const txUrl = buildSolscanTxUrl(row.txHash);
                      return (
                        <div
                          key={row.txHash}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E7F0] bg-white px-2.5 py-1.5 font-mono text-xs"
                        >
                          <div className="flex items-center gap-2">
                            {txUrl ? (
                              <a
                                href={txUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#111526] hover:text-[#4F5BFF] hover:underline"
                              >
                                {row.txHash.slice(0, 6)}...{row.txHash.slice(-4)}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <span className="text-[#5C647D]">
                                {row.txHash.slice(0, 6)}...{row.txHash.slice(-4)}
                              </span>
                            )}
                            {row.dexPrograms.length > 0 ? (
                              <span className="font-sans text-xs text-[#5C647D]">
                                {row.dexPrograms.slice(0, 2).join(" · ")}
                              </span>
                            ) : null}
                            {(() => {
                              const fpAddr = row.feePayerSponsor || row.feePayer;
                              const fpOp =
                                fpAddr && fpAddr !== audit.walletAddress
                                  ? getKnownExecutionOperator(fpAddr)
                                  : null;
                              if (!fpOp) return null;
                              return (
                                <span
                                  title={fpOp.detail}
                                  className={`rounded border px-1.5 py-0.5 font-sans text-[10px] font-bold ${fpOp.cls}`}
                                >
                                  Fee Payer: {fpOp.badge}
                                </span>
                              );
                            })()}
                          </div>
                          {row.errorReason ? (
                            <span className="font-sans text-xs text-[#5C647D]">
                              {row.errorReason}
                            </span>
                          ) : row.walletRole === "account_only" ? (
                            <span className="font-sans text-xs text-[#B45309]">
                              Account present (non-signer)
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="text-[#111526]">
                                Prio:{" "}
                                {row.priorityFeeLamports !== null
                                  ? `${(row.priorityFeeLamports / 1_000_000_000).toFixed(6)} SOL`
                                  : "N/A"}
                              </span>
                              {row.usesJitoTip ? (
                                <span
                                  className={`rounded px-1.5 py-0.5 font-semibold ${
                                    row.jitoTipLamports >= 3_000_000
                                      ? "bg-rose-50 text-[#BE123C]"
                                      : "bg-[#FFFBEB] text-[#92400E]"
                                  }`}
                                >
                                  Jito {(row.jitoTipLamports / 1_000_000_000).toFixed(6)} SOL
                                </span>
                              ) : (
                                <span className="text-[#5C647D]">No Jito</span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#5C647D]">
                  Inspect up to 3 recent swaps on Solana RPC for Jito tips, priority fees, DEX routers &amp; Token-2022 usage (0 CoinGecko calls).
                </p>
              )}
            </div>
          ) : null}
        </div>

        {/* Modeled Latency Controls + Forensic Signals */}
        <div className="ceramic-card rounded-[22px] p-6 flex flex-col gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Clock className="h-3.5 w-3.5 text-[#4F5BFF]" /> Modeled Copy Delay (1m Candles)
              </span>
              <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                {audit.uniqueMeasuredTxCount} / {audit.uniqueRecentTxCount} txs OHLCV 1m
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {DELAY_OPTIONS.map((sec) => {
                const p = audit.latencyPresets.find((x) => x.delaySec === sec);
                const valPct = p?.medianDragPct ?? p?.dragPct ?? null;
                const active = selectedDelaySec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSelectedDelaySec(sec)}
                    className={`rounded-xl border py-2.5 px-2 text-center transition tabular-nums ${
                      active
                        ? "border-[#4F5BFF] bg-[#EEF0FF] text-[#4F5BFF]"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <div className="text-xs font-extrabold">
                      {p?.label ?? `+${sec}s`}
                    </div>
                    <div className="text-[11px] font-semibold opacity-80">
                      {valPct !== null ? `-${valPct.toFixed(2)}%` : "N/A"}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
              <span className="text-xs font-bold text-slate-500">
                Reference Order Size{" "}
                {activeDragBps !== null
                  ? `(Est. ${formatDragDollarCost(copySizeUsd, activeDragBps)})`
                  : ""}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {COPY_SIZE_OPTIONS.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setCopySizeUsd(sz)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums ${
                      copySizeUsd === sz
                        ? "bg-[#111526] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    ${sz.toLocaleString("en-US")}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-[11px] tabular-nums">
              <span
                className="font-semibold text-slate-600"
                title="Estimated external 1m pool volume across sampled wallet swaps (wallet swaps grouped per pool/minute bucket and subtracted; unindexed swaps excluded)"
              >
                Sampled 1m vol (ex-wallet):{" "}
                <span className="font-mono font-bold text-[#111526]">
                  {poolFlow.medianCandleVolumeUsd !== null
                    ? `${formatCompactUsd(poolFlow.medianCandleVolumeUsd)}/min`
                    : "N/A"}
                </span>
              </span>
              {copyCapacity.status === "exceeds" ? (
                <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-bold text-rose-700">
                  {copyCapacity.medianCandleVolumeUsd === 0
                    ? "High participation · 0 external 1m vol"
                    : `High participation: ${formatParticipationShare(copyCapacity.shareOf1mVolPct)} of 1m vol · linear drag understates impact`}
                </span>
              ) : copyCapacity.status === "tight" ? (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-bold text-amber-800">
                  ~{Math.round(copyCapacity.shareOf1mVolPct ?? 0)}% of 1m vol · watch slippage
                </span>
              ) : copyCapacity.status === "ok" ? (
                <span className="font-semibold text-emerald-700">
                  Within 1m vol ({copyCapacity.shareOf1mVolPct}%)
                </span>
              ) : (
                <span className="text-slate-400">Volume guard unavailable</span>
              )}
              {safeCopySizeUsd !== null ? (
                <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-500">
                  <span>
                    Wallet-Level Max Order (10% of median sampled 1m flow across pools):{" "}
                    <strong className="font-mono text-[#111526]">
                      {safeCopySizeUsd >= 10
                        ? `${formatSafeSizeApprox(safeCopySizeUsd)}/order`
                        : "<$10/order"}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowFlowProvenance((prev) => !prev)}
                    aria-expanded={showFlowProvenance}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 font-bold text-[#4F5BFF] hover:border-[#4F5BFF] transition"
                  >
                    <span>Source &amp; Math</span>
                    {showFlowProvenance ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                </div>
              ) : poolFlow.medianCandleVolumeUsd === 0 && poolFlow.sampleCount > 0 ? (
                <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-rose-700">
                  <span>
                    Wallet-Level Max Order (10% of median sampled 1m flow across pools):{" "}
                    <strong className="font-mono">$0/order</strong> (no external 1m pool flow)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowFlowProvenance((prev) => !prev)}
                    aria-expanded={showFlowProvenance}
                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-0.5 font-bold text-rose-700 hover:bg-rose-50 transition"
                  >
                    <span>Source &amp; Math</span>
                    {showFlowProvenance ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                </div>
              ) : null}
              {showFlowProvenance ? (
                <div className="w-full border-t border-slate-200 pt-2 text-[10px] leading-relaxed text-slate-600 space-y-1 font-normal">
                  <div>
                    <strong className="text-[#111526]">Flow math:</strong>{" "}
                    {flowBuckets.bucketCount} minute buckets (median{" "}
                    <span className="font-mono font-bold text-[#111526]">
                      {poolFlow.medianCandleVolumeUsd !== null
                        ? `$${poolFlow.medianCandleVolumeUsd.toFixed(2)}/min`
                        : "N/A"}
                    </span>
                    {flowBuckets.zeroExternalFlowBuckets > 0
                      ? `; ${flowBuckets.zeroExternalFlowBuckets} of ${flowBuckets.bucketCount} buckets had $0 external flow, so median can mask thin minutes`
                      : ""}
                    ). Ceiling = <code className="font-mono">floor(10% * median)</code>.
                  </div>
                  <div>
                    <strong className="text-[#111526]">Selected size (${copySizeUsd.toLocaleString("en-US")}):</strong>{" "}
                    {copyCapacity.shareOf1mVolPct !== null
                      ? `${copyCapacity.shareOf1mVolPct.toFixed(1)}% of median 1m flow (${copyCapacity.status})`
                      : "N/A"}{" "}
                    · Score stays invariant across sizes (quality vs order sizing answer separate questions).
                  </div>
                  <div>
                    <strong className="text-[#111526]">Provenance:</strong>{" "}
                    {typeof activePreset.exactCandleCount === "number" &&
                    typeof activePreset.carryForwardCount === "number"
                      ? `${activePreset.label} resolution: ${activePreset.exactCandleCount}/${activePreset.modeledCount} exact, ${activePreset.carryForwardCount} carry-fwd`
                      : `${activePreset.label} resolution: Resolution Unverified (legacy counts omitted)`}
                    . Delayed fills &amp; drag are modeled from CoinGecko 1m OHLCV; Solana RPC confirms original tx &amp; signer role.
                  </div>
                </div>
              ) : null}
            </div>
            {primarySimToken ? (
              <GuardedSimCard
                mint={primarySimToken.mint}
                tokenSymbol={primarySimToken.symbol}
                safeSizeUsd={
                  safeCopySizeUsd !== null && safeCopySizeUsd >= 10
                    ? safeCopySizeUsd
                    : 25
                }
                medianPoolFlowUsd1m={poolFlow.medianCandleVolumeUsd}
                connectedAddress={connectedAddress}
                onAppendXray={onAppendXray}
              />
            ) : null}
          </div>

          <div className="border-t border-[#E4E7F0] pt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#474F66]">
                Key Reasons
              </span>
              {audit.scoreBreakdown.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setScoreDetailsOpen((prev) => !prev)}
                  aria-expanded={scoreDetailsOpen}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#5C647D] hover:text-[#111526] hover:underline"
                >
                  <span>Score Details</span>
                  {scoreDetailsOpen ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              ) : null}
            </div>
            {audit.flags.map((flag, i) => (
              <div
                key={i}
                className="flex items-start gap-2 text-xs font-medium text-[#111526]"
              >
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#4F5BFF] mt-0.5" />
                <span>{normalizeSwapDetailCopy(flag)}</span>
              </div>
            ))}
            {scoreDetailsOpen && audit.scoreBreakdown.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#E4E7F0]">
                {audit.scoreBreakdown.map((item, idx) => (
                  <span
                    key={idx}
                    className={`rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      item.delta > 0
                        ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                        : "border-rose-200 bg-rose-50 text-[#BE123C]"
                    }`}
                  >
                    {item.label}: {item.delta > 0 ? `+${item.delta}` : item.delta}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* 4 Pre-Copy Check Cards */}
      <section className="grid gap-3.5 md:grid-cols-2">
        {checkCards.map(({ title, item }) => {
          const meta = checkStatusStyle(item.status);
          const StatusIcon = meta.Icon;
          const isCadenceFundingCard =
            title.startsWith("3.") &&
            audit.transfers.inboundFundedSymbols.length > 0;
          const displayHeadline =
            isCadenceFundingCard &&
            item.headline.startsWith("Inbound transfers matched sold tokens (")
              ? `Inbound transfers matched sold tokens (${audit.transfers.inboundFundedSymbols.slice(0, 3).join(", ")})`
              : item.headline;
          const isPreE1SnapshotGzet =
            isCadenceFundingCard &&
            isSnapshot &&
            audit.walletAddress === "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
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
                {displayHeadline}
              </div>
              {isPreE1SnapshotGzet ? (
                <p className="text-xs text-amber-800/95 leading-relaxed">
                  Dec 6 snapshot predates same-transaction filtering. ZEC and ANT show cross-pool buys and sells in the same transaction. Only a sell is visible for TTWO in this sample.
                </p>
              ) : (
                <p className="text-xs text-[#5C647D] leading-relaxed">
                  {normalizeSwapDetailCopy(item.detail)}
                </p>
              )}
            </div>
          );
        })}
      </section>

      {/* Transfer + Lifetime Extremes + Holdings */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="ceramic-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#111526]">
              Inbound Transfer Audit
            </h3>
            <span className="font-mono text-xs text-slate-500">
              {audit.coverage.transfers === "ok"
                ? `${audit.transfers.recentInboundCount} In / ${audit.transfers.recentOutboundCount} Out`
                : "Unavailable"}
            </span>
          </div>
          {audit.coverage.transfers !== "ok" ? (
            <p className="text-xs text-amber-700">
              Transfer history was unavailable from upstream during this check.
            </p>
          ) : audit.transfers.inboundFundedSymbols.length > 0 ? (
            isSnapshot &&
            audit.walletAddress ===
              "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq" ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <strong className="font-bold">
                    Pre-filter Dec 6 snapshot flag ({audit.transfers.inboundFundedSymbols.slice(0, 3).join(", ")}):
                  </strong>{" "}
                  ZEC and ANT show cross-pool buys and sells in the same transaction (captured before same-tx filtering). Only a sell is visible for TTWO in this sample.
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                <div>
                  <strong className="font-bold">
                    Inbound transfers preceded sells:
                  </strong>{" "}
                  {audit.transfers.inboundFundedSymbols.join(", ")}. Watch for
                  transfer-funded selling.
                </div>
              </div>
            )
          ) : (
            <p className="text-xs text-slate-600">
              No significant prior inbound token transfers matched this
              wallet&apos;s recent non-SOL DEX sells.
            </p>
          )}
        </div>

        <div className="ceramic-card rounded-2xl p-5 space-y-3 tabular-nums">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#111526]">
              Top Wins vs Top Losses
            </h3>
            <span
              className="font-mono text-xs text-slate-500"
              title="Share of positive realized PnL across the top-30 tokens sorted by buy volume"
            >
              {audit.exTop1.topTokenSharePct !== null
                ? `#1 share (top-30): ${audit.exTop1.topTokenSharePct}%`
                : "Top 30"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="font-bold text-emerald-700 flex items-center gap-1 mb-1">
                <TrendingUp className="h-3.5 w-3.5" /> Realized Wins
              </span>
              {audit.lifetime.topWinners.length === 0 ? (
                <p className="text-slate-400">None recorded</p>
              ) : (
                audit.lifetime.topWinners.map((w) => (
                  <div
                    key={w.address}
                    className="flex justify-between py-0.5 text-slate-700"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectToken(w.address)}
                      className="font-semibold text-[#4F5BFF] hover:underline truncate max-w-[85px]"
                    >
                      {w.symbol}
                    </button>
                    <span className="font-bold text-emerald-700">
                      {formatCompactUsd(w.realizedPnlUsd, true)}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div>
              <span className="font-bold text-rose-700 mb-1 block">
                Realized Losses
              </span>
              {audit.lifetime.topLosers.length === 0 ? (
                <p className="text-slate-400">None recorded</p>
              ) : (
                audit.lifetime.topLosers.map((l) => (
                  <div
                    key={l.address}
                    className="flex justify-between py-0.5 text-slate-700"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectToken(l.address)}
                      className="font-semibold text-[#4F5BFF] hover:underline truncate max-w-[85px]"
                    >
                      {l.symbol}
                    </button>
                    <span className="font-bold text-rose-700">
                      {formatCompactUsd(l.realizedPnlUsd, true)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="ceramic-card rounded-2xl p-5 space-y-3 tabular-nums">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#111526]">
              Top Current Holdings
            </h3>
            <span
              className="font-mono text-[11px] text-slate-500"
              title="Unpriced = no reliable spot USD price; low-LP = pool reserve under $10K"
            >
              {audit.coverage.balances === "ok"
                ? `${audit.portfolio.unpricedLookalikeCount} unpriced · ${audit.portfolio.thinLiquidityCount} low-LP (<$10K)`
                : "Unavailable"}
            </span>
          </div>
          {audit.coverage.balances !== "ok" ? (
            <p className="text-xs text-amber-700">
              Live wallet balances were unavailable from upstream.
            </p>
          ) : audit.portfolio.topHoldings.length === 0 ? (
            <p className="text-xs text-slate-400">
              No priced SPL holdings found.
            </p>
          ) : (
            <div className="space-y-1.5 text-xs">
              {audit.portfolio.topHoldings.slice(0, 4).map((h) => (
                <div
                  key={h.address}
                  className="flex items-center justify-between text-slate-700"
                >
                  {BENCHMARK_MINTS.has(h.address) ? (
                    <span className="font-semibold">{h.symbol}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectToken(h.address)}
                      className="font-semibold text-[#4F5BFF] hover:underline truncate max-w-[120px]"
                    >
                      {h.symbol}
                    </button>
                  )}
                  <span className="font-bold text-[#111526]">
                    {formatCompactUsd(h.valueUsd)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Copy-Delay Model Curve */}
      <section className="ceramic-card rounded-[22px] p-5 sm:p-6 space-y-4 tabular-nums">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-[#111526]">
              Copy-Delay Model Curve (Conservative 1m Candles)
            </h3>
            <p className="text-xs text-slate-500">
              Higher curve = steeper conservative adverse fill drag vs. wallet fill from 1m OHLCV candles (+0s 0.35% fee floor to +3m · discrete presets, not linear time).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setSideFilter("all")}
                className={`rounded-lg px-2.5 py-1 transition ${
                  effectiveSideFilter === "all"
                    ? "bg-[#111526] text-white"
                    : "text-slate-600 hover:text-[#111526]"
                }`}
              >
                All ({audit.uniqueMeasuredTxCount})
              </button>
              <button
                type="button"
                disabled={mixCounts.buy === 0}
                onClick={() => setSideFilter("buy")}
                className={`rounded-lg px-2.5 py-1 transition disabled:opacity-40 ${
                  effectiveSideFilter === "buy"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 hover:text-[#111526]"
                }`}
              >
                Buy Entry ({side30Stats.buyModeledCount})
              </button>
              <button
                type="button"
                disabled={mixCounts.sell === 0}
                onClick={() => setSideFilter("sell")}
                className={`rounded-lg px-2.5 py-1 transition disabled:opacity-40 ${
                  effectiveSideFilter === "sell"
                    ? "bg-rose-600 text-white"
                    : "text-slate-600 hover:text-[#111526]"
                }`}
              >
                Sell Exit ({side30Stats.sellModeledCount})
              </button>
            </div>
            <span className="rounded-full bg-[#EEF0FF] border border-[#C7CEFF] px-3 py-1 font-mono text-[11px] font-bold text-[#4F5BFF]">
              {audit.uniqueMeasuredTxCount} / {audit.uniqueRecentTxCount} unique swaps aligned (1m OHLCV)
            </span>
          </div>
        </div>

        {audit.uniqueMeasuredTxCount === 0 || curvePointsCount < 2 ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-6 text-center text-xs font-medium text-slate-500">
            No aligned 1m OHLCV candles matched recent swaps. Parallax never fabricates slippage curves when candles are absent.
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr] items-center">
            <div className="rounded-2xl border border-slate-200/80 bg-[#FAFBFF] p-3 sm:p-4">
              {(() => {
                const W = 580;
                const H = 198;
                const padL = 56;
                const padR = 32;
                const topY = 30;
                const bottomY = 158;
                const innerW = W - padL - padR;
                const innerH = bottomY - topY;
                const allCols = curveColumns.map((col, idx) => {
                  const x =
                    padL +
                    (curveColumns.length > 1
                      ? (idx / (curveColumns.length - 1)) * innerW
                      : innerW / 2);
                  const clamped =
                    col.dragPct !== null
                      ? Math.min(1, Math.max(0, col.dragPct / maxCurveDragPct))
                      : null;
                  const y =
                    clamped !== null ? bottomY - clamped * innerH : null;
                  return { ...col, x, y };
                });
                const measuredCoords = allCols.filter(
                  (c): c is typeof c & { dragPct: number; y: number } =>
                    c.dragPct !== null && c.y !== null
                );
                const linePath = measuredCoords
                  .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
                  .join(" ");
                const areaPath =
                  measuredCoords.length >= 2
                    ? `${linePath} L${measuredCoords[measuredCoords.length - 1].x.toFixed(1)},${bottomY} L${measuredCoords[0].x.toFixed(1)},${bottomY} Z`
                    : "";
                const gridSteps = [0, 0.5, 1];
                const activeCol = allCols.find(
                  (c) => c.delaySec === selectedDelaySec
                );

                return (
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full h-auto overflow-visible"
                    role="img"
                    aria-label="Copy-delay execution slippage decay curve"
                  >
                    <defs>
                      <linearGradient id="copyDragWash" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#E11D48" stopOpacity="0.20" />
                        <stop offset="100%" stopColor="#E11D48" stopOpacity="0.03" />
                      </linearGradient>
                    </defs>

                    {gridSteps.map((ratio) => {
                      const y = bottomY - ratio * innerH;
                      const val = ratio * maxCurveDragPct;
                      return (
                        <g key={ratio}>
                          <line
                            x1={padL - 4}
                            y1={y}
                            x2={W - padR + 8}
                            y2={y}
                            stroke="#E2E8F0"
                            strokeWidth="1"
                            strokeDasharray={ratio === 0 ? undefined : "4 4"}
                          />
                          <text
                            x={padL - 10}
                            y={y + 4}
                            textAnchor="end"
                            className="fill-slate-400 font-mono text-[10px]"
                          >
                            {val === 0 ? "0%" : `-${val.toFixed(1)}%`}
                          </text>
                        </g>
                      );
                    })}

                    {activeCol ? (
                      <line
                        x1={activeCol.x}
                        y1={topY - 6}
                        x2={activeCol.x}
                        y2={bottomY + 4}
                        stroke="#4F5BFF"
                        strokeOpacity="0.32"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                      />
                    ) : null}

                    {areaPath ? <path d={areaPath} fill="url(#copyDragWash)" /> : null}
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#E11D48"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {allCols.map((pt) => {
                      const isActive = pt.delaySec === selectedDelaySec;
                      const isZero = pt.delaySec === null;
                      const hasVal = pt.dragPct !== null && pt.y !== null;
                      return (
                        <g
                          key={pt.label}
                          className={isZero ? undefined : "cursor-pointer"}
                          onClick={() => {
                            if (pt.delaySec !== null) {
                              setSelectedDelaySec(pt.delaySec);
                            }
                          }}
                        >
                          {hasVal ? (
                            <>
                              {isActive ? (
                                <circle
                                  cx={pt.x}
                                  cy={pt.y!}
                                  r="9"
                                  fill="#4F5BFF"
                                  fillOpacity="0.18"
                                />
                              ) : null}
                              <circle
                                cx={pt.x}
                                cy={pt.y!}
                                r={isActive ? "5" : "4"}
                                fill={isZero ? "#10B981" : isActive ? "#4F5BFF" : "#E11D48"}
                                stroke="#FFFFFF"
                                strokeWidth="2"
                              />
                              <text
                                x={isZero ? pt.x + 8 : pt.x}
                                y={Math.max(14, pt.y! - 11)}
                                textAnchor={isZero ? "start" : "middle"}
                                className={`font-mono text-[10px] font-bold ${
                                  isZero
                                    ? "fill-emerald-600"
                                    : isActive
                                      ? "fill-[#4F5BFF]"
                                      : "fill-rose-600"
                                }`}
                              >
                                {isZero
                                  ? `-${(BASE_EXECUTION_FEE_BPS / 100).toFixed(2)}%`
                                  : `-${pt.dragPct!.toFixed(2)}%`}
                              </text>
                            </>
                          ) : (
                            <>
                              <circle
                                cx={pt.x}
                                cy={bottomY}
                                r="3.5"
                                fill="#FFFFFF"
                                stroke="#CBD5E1"
                                strokeWidth="1.5"
                              />
                              <text
                                x={pt.x}
                                y={bottomY - 9}
                                textAnchor="middle"
                                className="fill-slate-400 font-mono text-[9px] font-semibold"
                              >
                                N/A
                              </text>
                            </>
                          )}
                          <text
                            x={pt.x}
                            y={H - 8}
                            textAnchor="middle"
                            className={`text-[10px] font-bold ${
                              !hasVal
                                ? "fill-slate-400"
                                : isActive
                                  ? "fill-[#4F5BFF]"
                                  : "fill-slate-500"
                            }`}
                          >
                            {hasVal ? pt.label : `${pt.label} N/A`}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Selected Median ({activePreset.label} ·{" "}
                  {effectiveSideFilter === "buy"
                    ? "Buy Entry"
                    : effectiveSideFilter === "sell"
                      ? "Sell Exit"
                      : "All Sides"}{" "}
                  on ${copySizeUsd.toLocaleString("en-US")})
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-extrabold text-rose-600">
                    {activeDragPct !== null
                      ? `-${activeDragPct.toFixed(2)}%`
                      : "N/A"}
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-700 whitespace-nowrap shrink-0">
                    {formatDragDollarCost(copySizeUsd, activeDragBps)} / trade
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[11px] text-slate-500 pt-0.5">
                  <span>
                    Buy:{" "}
                    {sideStats.buyMedianDragPct !== null
                      ? `-${sideStats.buyMedianDragPct.toFixed(2)}% (${sideStats.buyModeledCount})`
                      : `- (${sideStats.buyModeledCount})`}
                    {" · "}Sell:{" "}
                    {sideStats.sellMedianDragPct !== null
                      ? `-${sideStats.sellMedianDragPct.toFixed(2)}% (${sideStats.sellModeledCount})`
                      : `- (${sideStats.sellModeledCount})`}
                  </span>
                  {copyCapacity.status === "exceeds" || copyCapacity.status === "tight" ? (
                    <span className="font-sans text-[10px] font-bold text-amber-700">
                      {copyCapacity.status === "exceeds"
                        ? "High participation (1m vol)"
                        : "Thin 1m vol"}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Mean &amp; Best Swap ({activePreset.label})
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="text-lg font-extrabold text-[#111526]">
                    {activeMeanPct !== null
                      ? `-${activeMeanPct.toFixed(2)}%`
                      : "N/A"}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                    {replaySummary.best
                      ? `best -${(replaySummary.best.dragBps / 100).toFixed(2)}%`
                      : `n=${replaySummary.measuredCount}`}
                  </span>
                </div>
              </div>

              <div
                className={`rounded-xl border px-4 py-3 ${
                  (replaySummary.worst?.dragBps ?? 0) >= 300
                    ? "border-rose-200 bg-rose-50/70"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Peak Single-Swap Hit (Tail Risk)
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="text-lg font-bold text-[#BE123C]">
                    {replaySummary.worst
                      ? `-${(replaySummary.worst.dragBps / 100).toFixed(2)}%${
                          replaySummary.worst.dragBps >= 2500 ? " (cap)" : ""
                        }`
                      : "N/A"}
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-700 whitespace-nowrap text-right shrink-0">
                    {replaySummary.worst
                      ? `${formatTicker(replaySummary.worst.tokenSymbol)} (${formatDragDollarCost(copySizeUsd, replaySummary.worst.dragBps)})`
                      : "-"}
                  </span>
                </div>
                {replaySummary.worst && replaySummary.worst.dragBps >= 2500 ? (
                  <p className="mt-1.5 text-[11px] text-rose-800 leading-snug">
                    At {activePreset.label}, the worst{" "}
                    {formatTicker(replaySummary.worst.tokenSymbol)}{" "}
                    {replaySummary.uniqueReplays.find(
                      (r) =>
                        r.tokenSymbol === replaySummary.worst?.tokenSymbol &&
                        r.dragBpsBySec[selectedDelaySec] ===
                          replaySummary.worst?.dragBps
                    )?.kind ?? "trade"}{" "}
                    hit the model&apos;s 25% drag cap. Median modeled drag was{" "}
                    {replaySummary.medianDragBps !== null
                      ? `${(replaySummary.medianDragBps / 100).toFixed(2)}%`
                      : "N/A"}{" "}
                    across {replaySummary.measuredCount} swaps.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Trade-by-Trade Replay Table */}
      <section className="ceramic-card rounded-[22px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-extrabold text-[#111526]">
              Trade-by-Trade Copy Replay · {activePreset.label} Est. (
              {effectiveSideFilter === "all"
                ? `${audit.uniqueMeasuredTxCount} / ${audit.uniqueRecentTxCount} unique txs`
                : `${effectiveSideFilter === "buy" ? "Buy Entry" : "Sell Exit"}: ${replaySummary.uniqueReplays.length} filtered txs`}
              )
            </h3>
            <p className="text-xs text-slate-500">
              Wallet fill vs. simulated delayed copy price from CoinGecko 1m pool OHLCV ({audit.ohlcvMatchedTrades}/{audit.recentTradesCount} raw swap legs matched).
            </p>
            <p className="mt-1 text-[11px] font-semibold text-[#4F5BFF] sm:hidden">
              Swipe horizontally to view Copy Price, Drag &amp; Status &rarr;
            </p>
          </div>

          {audit.replays.length > 0 ? (
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setShowAllRawLegs(false)}
                className={`rounded-lg px-2.5 py-1 transition ${
                  !showAllRawLegs
                    ? "bg-[#111526] text-white"
                    : "text-slate-600 hover:text-[#111526]"
                }`}
              >
                Unique Swaps ({replaySummary.uniqueReplays.length})
              </button>
              <button
                type="button"
                onClick={() => setShowAllRawLegs(true)}
                className={`rounded-lg px-2.5 py-1 transition ${
                  showAllRawLegs
                    ? "bg-[#111526] text-white"
                    : "text-slate-600 hover:text-[#111526]"
                }`}
              >
                All Raw Legs ({displayedRawCount})
              </button>
            </div>
          ) : null}
        </div>

        {audit.replays.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No recent non-anomalous DEX swaps found for this wallet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-6 pr-3">Time (UTC)</th>
                  <th className="py-3 px-3">Token</th>
                  <th className="py-3 px-3">Side</th>
                  <th className="py-3 px-3">DEX</th>
                  <th className="py-3 px-3 text-right">Size (USD)</th>
                  <th className="py-3 px-3 text-right">Wallet Price</th>
                  <th className="py-3 px-3 text-right">
                    {activePreset.label} Copy Price
                  </th>
                  <th className="py-3 px-3 text-right">Modeled Drag</th>
                  <th className="py-3 px-3 text-right">
                    Est. Cost (${copySizeUsd.toLocaleString("en-US")})
                  </th>
                  <th className="py-3 px-3 text-right">Candle Status</th>
                  <th className="py-3 pl-2 pr-6 text-right">Verify</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {displayedReplays.map((r) => {
                  const delayedPrice = r.delayedPriceBySec[selectedDelaySec];
                  const dragBps = r.dragBpsBySec[selectedDelaySec];
                  const txUrl = buildSolscanTxUrl(r.txHash);
                  const timeLabel = r.timestamp
                    ? r.timestamp.replace("T", " ").slice(0, 19)
                    : "N/A";
                  const canTickReplay =
                    !demoMode &&
                    isBase58String(r.txHash, 64, 96) &&
                    isBase58String(r.poolAddress, 32, 44) &&
                    isBase58String(r.tokenAddress, 32, 44) &&
                    r.walletPriceUsd !== null &&
                    Number.isFinite(r.walletPriceUsd) &&
                    r.walletPriceUsd > 0;
                  const canVerifyRpc = isBase58String(r.txHash, 64, 96);
                  const tickRes = tickByTx[r.txHash];
                  const tickErr = tickErrByTx[r.txHash];
                  const tickBusy = Boolean(tickLoadingTx[r.txHash]);
                  const rpcVerify = txVerifyByHash[r.txHash];
                  const rpcVerifyErr = txVerifyErr[r.txHash];
                  const rpcVerifyBusy = Boolean(txVerifyLoading[r.txHash]);
                  const hasDrawer = Boolean(
                    tickRes || tickErr || rpcVerify || rpcVerifyErr
                  );
                  return (
                    <Fragment key={r.id}>
                      <tr className="hover:bg-slate-50/80">
                        <td className="py-3 pl-6 pr-3 font-mono text-slate-600">
                          {txUrl ? (
                            <a
                              href={txUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-[#4F5BFF] hover:underline"
                            >
                              {timeLabel}
                            </a>
                          ) : (
                            <span>{timeLabel}</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {BENCHMARK_MINTS.has(r.tokenAddress) ? (
                            <span className="font-bold text-slate-700">
                              {r.tokenSymbol}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectToken(r.tokenAddress)}
                              className="font-bold text-[#4F5BFF] hover:underline"
                            >
                              {r.tokenSymbol}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`rounded-full px-2 py-0.5 font-bold uppercase ${
                              r.kind === "buy"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {r.kind}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-700">
                          {r.poolDex}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-[#111526]">
                          {formatCompactUsd(r.volumeUsd)}
                        </td>
                        <td
                          className="py-3 px-3 text-right text-slate-600"
                          title={
                            r.walletPriceUsd !== null
                              ? `$${r.walletPriceUsd}`
                              : undefined
                          }
                        >
                          {formatTokenPriceUsd(r.walletPriceUsd)}
                        </td>
                        <td
                          className="py-3 px-3 text-right font-bold text-[#111526]"
                          title={
                            delayedPrice !== null ? `$${delayedPrice}` : undefined
                          }
                        >
                          {delayedPrice !== null
                            ? formatTokenPriceUsd(delayedPrice)
                            : "-"}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-bold ${
                            dragBps !== null ? "text-rose-600" : "text-slate-400"
                          }`}
                        >
                          {dragBps !== null
                            ? `-${(dragBps / 100).toFixed(2)}%`
                            : "-"}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono font-bold ${
                            dragBps !== null ? "text-slate-800" : "text-slate-400"
                          }`}
                        >
                          {formatDragDollarCost(copySizeUsd, dragBps)}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {(() => {
                            const candleRes = r.candleResolutionBySec?.[selectedDelaySec];
                            if (r.matchMode === "ohlcv_1m") {
                              if (candleRes === "carry_forward") {
                                return (
                                  <span
                                    title="Used trade-minute candle close because +1m candle was absent"
                                    className="inline-block whitespace-nowrap rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800"
                                  >
                                    1m Carry
                                  </span>
                                );
                              }
                              if (candleRes === "missing") {
                                return (
                                  <span
                                    title={`Future candle for ${activePreset.label} was missing`}
                                    className="inline-block whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600"
                                  >
                                    No {activePreset.label} candle
                                  </span>
                                );
                              }
                              return (
                                <span className="inline-block whitespace-nowrap rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-bold text-[#4F5BFF]">
                                  1m Exact
                                </span>
                              );
                            }
                            if (r.matchMode === "unmeasured") {
                              return (
                                <span className="inline-block whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">
                                  No 1m candle
                                </span>
                              );
                            }
                            return (
                              <span className="inline-block whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                                Unpriced
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-3 pl-2 pr-6 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={!canTickReplay || tickBusy}
                              title={
                                demoMode
                                  ? "Requires live COINGECKO_API_KEY"
                                  : "Verify exact +2s / +5s / +10s tick fills via CoinGecko trades/range"
                              }
                              onClick={() => void handleTickReplay(r)}
                              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#4F5BFF] hover:border-[#4F5BFF] disabled:opacity-40 transition"
                            >
                              {tickBusy ? "..." : "+2/5/10s"}
                            </button>
                            <button
                              type="button"
                              disabled={!canVerifyRpc || rpcVerifyBusy}
                              title="Verify on-chain slot, signer, fees & token deltas via Solana RPC"
                              onClick={() => void handleVerifyTx(r.txHash)}
                              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 hover:border-[#111526] disabled:opacity-40 transition"
                            >
                              {rpcVerifyBusy ? "..." : "RPC"}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {hasDrawer ? (
                        <tr className="bg-[#F8F9FE]">
                          <td colSpan={11} className="px-6 py-3 space-y-2">
                            {tickErr ? (
                              <div className="text-[11px] font-semibold text-rose-600">
                                Tick Tape Error: {tickErr}
                              </div>
                            ) : null}
                            {tickRes ? (
                              <div className="rounded-xl border border-[#C7CEFF] bg-white px-3.5 py-2.5 space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-extrabold text-[#111526]">
                                      Second-Level Pool Tape (+2s / +5s / +10s ·{" "}
                                      {tickRes.poolTradesScanned} external swaps scanned)
                                    </span>
                                    {tickRes.partial ? (
                                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                        {tickRes.truncated
                                          ? `Partial tape (${tickRes.pagesFetched}p truncated)`
                                          : "Window still open (partial)"}
                                      </span>
                                    ) : null}
                                    {tickRes.targetTxFound === false ? (
                                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                        Target tx outside tape window
                                      </span>
                                    ) : null}
                                  </div>
                                  {tickRes.swapBlockNumber ? (
                                    <span className="font-mono text-slate-500">
                                      Target Slot #{tickRes.swapBlockNumber.toLocaleString("en-US")}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  {([2, 5, 10] as TickDelayHorizon[]).map((h) => {
                                    const m = tickRes.horizons[h];
                                    const refUrl = m.refTxHash
                                      ? buildSolscanTxUrl(m.refTxHash)
                                      : null;
                                    const isIncomplete = m.matchType === "incomplete_tape";
                                    return (
                                      <div
                                        key={h}
                                        className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 text-[11px]"
                                      >
                                        <div className="flex items-center justify-between font-bold">
                                          <span>+{h}s Delay</span>
                                          <span
                                            className={
                                              m.dragBps === null
                                                ? isIncomplete
                                                  ? "text-amber-700"
                                                  : "text-slate-400"
                                                : m.dragBps > 0
                                                  ? "text-rose-600"
                                                  : "text-emerald-700"
                                            }
                                          >
                                            {m.dragBps !== null
                                              ? `${m.dragBps > 0 ? "-" : "+"}${Math.abs(m.dragBps / 100).toFixed(2)}%`
                                              : isIncomplete
                                                ? "Tape incomplete"
                                                : "No fill in +15s"}
                                          </span>
                                        </div>
                                        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] text-slate-500">
                                          <span>
                                            {m.refPriceUsd !== null
                                              ? `${formatTokenPriceUsd(m.refPriceUsd)} (${m.matchType === "same_side" ? "same-side" : "any-side"})`
                                              : isIncomplete
                                                ? "Partial window/page"
                                                : "Quiet window"}
                                          </span>
                                          <span>
                                            {m.actualLagSec !== null ? `+${m.actualLagSec}s` : ""}
                                            {m.slotGap !== null ? ` · +${m.slotGap} slots` : ""}
                                          </span>
                                        </div>
                                        {refUrl ? (
                                          <a
                                            href={refUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[#4F5BFF] hover:underline"
                                          >
                                            Ref tx {m.refTxHash?.slice(0, 6)}...
                                            <ExternalLink className="h-2.5 w-2.5" />
                                          </a>
                                        ) : null}
                                      </div>
                                    );
                                  })}
                                </div>
                                {(() => {
                                  const h2 = tickRes.horizons[2];
                                  const h5 = tickRes.horizons[5];
                                  const h10 = tickRes.horizons[10];
                                  if (
                                    h2?.refTxHash &&
                                    h2.refTxHash === h5?.refTxHash &&
                                    h2.refTxHash === h10?.refTxHash &&
                                    h2.actualLagSec !== null &&
                                    h2.actualLagSec > 10
                                  ) {
                                    return (
                                      <p className="text-[10px] font-medium text-slate-500">
                                        No external swap within +10s; all 3 horizons show the next pool fill at +{h2.actualLagSec}s.
                                      </p>
                                    );
                                  }
                                  return null;
                                })()}
                              </div>
                            ) : null}

                            {rpcVerifyErr ? (
                              <div className="text-[11px] font-semibold text-rose-600">
                                RPC Verification Error: {rpcVerifyErr}
                              </div>
                            ) : null}
                            {rpcVerify ? (
                              (() => {
                                const isAbsent =
                                  rpcVerify.verified && rpcVerify.walletRole === "absent";
                                return (
                                  <div
                                    className={`rounded-xl border px-3.5 py-2.5 space-y-1.5 text-[11px] ${
                                      isAbsent
                                        ? "border-amber-200 bg-amber-50/40"
                                        : rpcVerify.verified
                                          ? "border-emerald-200/80 bg-white"
                                          : "border-amber-200/80 bg-white"
                                    }`}
                                  >
                                    {rpcVerify.verified ? (
                                      <>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          {isAbsent ? (
                                            <span className="inline-flex items-center gap-1 font-extrabold text-amber-800">
                                              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                                              Tx confirmed, but this wallet is not in it (relayer / aggregator?)
                                              {rpcVerify.slot !== null
                                                ? ` · Slot #${rpcVerify.slot.toLocaleString("en-US")}`
                                                : ""}
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center gap-1 font-extrabold text-emerald-700">
                                              <CheckCircle2 className="h-3.5 w-3.5" />
                                              Verified on Solana Mainnet
                                              {rpcVerify.slot !== null
                                                ? ` · Slot #${rpcVerify.slot.toLocaleString("en-US")}`
                                                : ""}
                                            </span>
                                          )}
                                          <span className="font-mono text-[10px] text-slate-500">
                                            Role: {rpcVerify.walletRole ?? "observed"} · Fee{" "}
                                            {formatLamportsSol(rpcVerify.feeLamports)} · Priority{" "}
                                            {formatLamportsSol(rpcVerify.priorityFeeLamports)} · Jito{" "}
                                            {formatLamportsSol(rpcVerify.jitoTipLamports)}
                                          </span>
                                        </div>
                                        {rpcVerify.tokenBalanceMetadataIncomplete ? (
                                          <div className="text-[10px] font-semibold text-amber-800">
                                            RPC omitted token balance metadata. Token deltas unavailable.
                                          </div>
                                        ) : null}
                                        {rpcVerify.tokenChanges.length > 0 ||
                                        rpcVerify.solDeltaLamports !== null ? (
                                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                                            {rpcVerify.solDeltaLamports !== null ? (
                                              <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                                                SOL Δ:{" "}
                                                {rpcVerify.solDeltaLamports >= 0 ? "+" : ""}
                                                {(rpcVerify.solDeltaLamports / 1_000_000_000).toFixed(5)} SOL
                                              </span>
                                            ) : null}
                                            {rpcVerify.tokenChanges.slice(0, 4).map((tc, i) => {
                                              const rawUiStr = tc.deltaUiString ?? String(tc.deltaUi);
                                              const signedDeltaStr = rawUiStr.startsWith("-")
                                                ? rawUiStr
                                                : `+${rawUiStr}`;
                                              return (
                                                <span
                                                  key={`${tc.owner}-${tc.mint}-${i}`}
                                                  className={`rounded px-2 py-0.5 ${
                                                    !rawUiStr.startsWith("-")
                                                      ? "bg-emerald-50 text-emerald-800"
                                                      : "bg-rose-50 text-rose-800"
                                                  }`}
                                                >
                                                  {tc.owner === audit.walletAddress
                                                    ? "Wallet"
                                                    : `${tc.owner.slice(0, 4)}...`}{" "}
                                                  {signedDeltaStr} ({tc.mint.slice(0, 4)}...
                                                  {tc.mint.slice(-3)})
                                                </span>
                                              );
                                            })}
                                          </div>
                                        ) : null}
                                      </>
                                    ) : (
                                      <span className="font-semibold text-amber-700">
                                        {rpcVerify.errorReason || "RPC verification unavailable"}
                                      </span>
                                    )}
                                  </div>
                                );
                              })()
                            ) : null}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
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
