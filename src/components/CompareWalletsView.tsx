"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  HelpCircle,
  Loader2,
  RefreshCw,
  Scale,
  Share2,
  Sparkles,
  Trophy,
  X,
  XCircle,
} from "lucide-react";
import type { ApiXrayTrace } from "@/lib/coingecko-types";
import {
  BASE_EXECUTION_FEE_BPS,
  BENCHMARK_MINTS,
  type LatencyPresetSeconds,
  type PreBuyCheckStatus,
  type WalletAuditResult,
  buildGmgnWalletUrl,
  buildSolscanAccountUrl,
  derivePoolFlowSummary,
  estimateSafeCopySizeUsd,
  evaluateCopySizeCapacity,
  formatCompactUsd,
  formatParticipationShare,
  formatTicker,
  isBase58String,
  isValidSolDomain,
  rankComparedWallets,
  resolvePresetSideStats,
  summarizePoolFlowBuckets,
  summarizeUniqueTradeReplays,
} from "@/lib/forensics";
import {
  buildCompareCsv,
  buildCompareJson,
  downloadTextFile,
} from "@/lib/export-receipt";

const LIVE_SHOWDOWN_WALLETS = [
  "3WxibuvNHxSfMY5mBXfzqmbA3svtKpWBUtCqan33PxJS",
  "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
  "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
];

const SLOT_COLORS = [
  {
    stroke: "#059669",
    bg: "bg-emerald-600",
    lightBg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    label: "Wallet A",
  },
  {
    stroke: "#4F5BFF",
    bg: "bg-[#4F5BFF]",
    lightBg: "bg-[#EEF0FF]",
    text: "text-[#4F5BFF]",
    border: "border-[#C7CEFF]",
    label: "Wallet B",
  },
  {
    stroke: "#E11D48",
    bg: "bg-rose-600",
    lightBg: "bg-rose-50",
    text: "text-rose-700",
    border: "border-rose-200",
    label: "Wallet C",
  },
] as const;

const DELAY_OPTIONS: LatencyPresetSeconds[] = [10, 30, 60, 180];
const COPY_SIZE_OPTIONS = [25, 500, 1000, 5000];
const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/i;

interface CompareSlotResult {
  address: string;
  slotIndex: number;
  status: "ok" | "error";
  audit?: WalletAuditResult;
  error?: string;
}

interface CompareWalletsViewProps {
  demoMode: boolean;
  requestedAddresses: string[];
  runNonce: number;
  connectedAddress?: string | null;
  initialSnapshots?: Record<
    string,
    { audit: WalletAuditResult; xray: ApiXrayTrace[] }
  >;
  initialSnapshotAt?: string | null;
  preferSnapshotOnMount?: boolean;
  getCachedWallet: (
    address: string
  ) => { audit: WalletAuditResult; xray: ApiXrayTrace[] } | undefined;
  onCacheWallet: (
    address: string,
    data: { audit: WalletAuditResult; xray: ApiXrayTrace[] }
  ) => void;
  onSyncCompareUrl: (addresses: string[], opts?: { sourceSnapshot?: boolean }) => void;
  onUpdateXray: (traces: ApiXrayTrace[]) => void;
  onSnapshotModeChange?: (isSnapshot: boolean) => void;
  onInspectWallet: (
    address: string,
    opts?: {
      preferSnapshot?: boolean;
      copySizeUsd?: number;
      delaySec?: LatencyPresetSeconds;
    }
  ) => void;
  onSyncQueue: (addresses: string[]) => void;
}

function shortAddr(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 5)}...${address.slice(-4)}`;
}

function formatDelayLabel(delaySec: LatencyPresetSeconds): string {
  return delaySec === 180 ? "+3m" : `+${delaySec}s`;
}

function formatDragDollarCost(copySizeUsd: number, dragBps: number | null): string {
  if (dragBps === null || !Number.isFinite(dragBps)) return "-";
  const cost = (copySizeUsd * dragBps) / 10_000;
  if (cost >= 10) return `-$${Math.round(cost).toLocaleString("en-US")}`;
  return `-$${cost.toFixed(2)}`;
}

function formatSafeSizeApprox(usd: number): string {
  if (usd < 10) return "<$10";
  if (usd < 1_000) return `~$${Math.round(usd).toLocaleString("en-US")}`;
  return `~${formatCompactUsd(usd)}`;
}

function countPassingFlowBuckets(
  replays: WalletAuditResult["replays"],
  orderUsd: number
): number {
  const uniqueReplays = summarizeUniqueTradeReplays(replays, 30).uniqueReplays;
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
      buckets.set(bucketKey, { candleVol: r.candleVolumeUsd, ownVolSum: ownVol });
    }
  }
  let passing = 0;
  for (const b of buckets.values()) {
    const extFlow = Math.max(0, b.candleVol - b.ownVolSum);
    if (extFlow * 0.1 >= orderUsd) passing += 1;
  }
  return passing;
}

function checkStatusBadge(status: PreBuyCheckStatus) {
  switch (status) {
    case "pass":
      return {
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
        label: "PASS",
        Icon: CheckCircle2,
      };
    case "fail":
      return {
        cls: "bg-rose-50 text-rose-700 border-rose-200",
        label: "FLAG",
        Icon: XCircle,
      };
    case "warn":
      return {
        cls: "bg-amber-50 text-amber-700 border-amber-200",
        label: "WARN",
        Icon: AlertTriangle,
      };
    default:
      return {
        cls: "bg-slate-100 text-slate-600 border-slate-200",
        label: "N/A",
        Icon: HelpCircle,
      };
  }
}

function verdictPillClass(tone: WalletAuditResult["verdictTone"]): string {
  switch (tone) {
    case "green":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "amber":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "red":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

function toThreeInputs(addresses: string[]): [string, string, string] {
  return [addresses[0] ?? "", addresses[1] ?? "", addresses[2] ?? ""];
}

function validateCompareInputs(rawInputs: string[]): {
  error: string | null;
  validSlots: Array<{ addr: string; idx: number }>;
} {
  const nonEmptySlots = [rawInputs[0] ?? "", rawInputs[1] ?? "", rawInputs[2] ?? ""]
    .map((val, idx) => ({ addr: val.trim(), idx }))
    .filter((item) => item.addr.length > 0);

  if (nonEmptySlots.length === 0) {
    return { error: null, validSlots: [] };
  }

  for (const item of nonEmptySlots) {
    const slotName = SLOT_COLORS[item.idx]?.label ?? `Wallet ${item.idx + 1}`;
    if (EVM_ADDRESS_RE.test(item.addr)) {
      return {
        error: `${slotName} is an EVM (0x) address. Parallax compares Solana wallets only.`,
        validSlots: [],
      };
    }
    if (!isBase58String(item.addr, 32, 44) && !isValidSolDomain(item.addr)) {
      return {
        error: `${slotName} is not a valid Solana wallet address or .sol domain.`,
        validSlots: [],
      };
    }
  }

  const seen = new Set<string>();
  for (const item of nonEmptySlots) {
    const dedupKey = isValidSolDomain(item.addr)
      ? item.addr.toLowerCase()
      : item.addr;
    if (seen.has(dedupKey)) {
      return {
        error: `Duplicate wallet detected (${shortAddr(item.addr)}). Enter 2 to 3 distinct Solana wallets.`,
        validSlots: [],
      };
    }
    seen.add(dedupKey);
  }

  if (nonEmptySlots.length < 2) {
    return {
      error: "Enter at least 2 distinct Solana wallet addresses to compare.",
      validSlots: [],
    };
  }

  return { error: null, validSlots: nonEmptySlots };
}

async function fetchWalletCompareSlots(
  validSlots: Array<{ addr: string; idx: number }>,
  getCachedWallet: (
    address: string
  ) => { audit: WalletAuditResult; xray: ApiXrayTrace[] } | undefined,
  onCacheWallet: (
    address: string,
    data: { audit: WalletAuditResult; xray: ApiXrayTrace[] }
  ) => void,
  signal: AbortSignal,
  bypassCache = false
): Promise<{
  nextResults: CompareSlotResult[];
  mergedXray: ApiXrayTrace[];
}> {
  const settled = await Promise.allSettled(
    validSlots.map(async (item): Promise<{
      slotIndex: number;
      address: string;
      audit: WalletAuditResult;
      xray: ApiXrayTrace[];
    }> => {
      const cached = bypassCache ? undefined : getCachedWallet(item.addr);
      if (cached) {
        return {
          slotIndex: item.idx,
          address: item.addr,
          audit: cached.audit,
          xray: cached.xray,
        };
      }

      const slotController = new AbortController();
      let timedOut = false;
      const onParentAbort = () => slotController.abort();
      if (signal.aborted) {
        slotController.abort();
      } else {
        signal.addEventListener("abort", onParentAbort, { once: true });
      }
      const timeoutId = setTimeout(() => {
        timedOut = true;
        slotController.abort();
      }, 25_000);

      try {
        const res = await fetch(
          `/api/audit/wallet?address=${encodeURIComponent(item.addr)}`,
          { signal: slotController.signal }
        );
        let json: {
          audit?: WalletAuditResult;
          xray?: ApiXrayTrace[];
          error?: string;
        } | null = null;
        try {
          json = (await res.json()) as {
            audit?: WalletAuditResult;
            xray?: ApiXrayTrace[];
            error?: string;
          };
        } catch {
          json = null;
        }
        if (!res.ok || !json?.audit) {
          throw new Error(
            json?.error || `Failed to audit Solana wallet (${res.status}).`
          );
        }
        const xray = Array.isArray(json.xray) ? json.xray : [];
        return {
          slotIndex: item.idx,
          address: item.addr,
          audit: json.audit,
          xray,
        };
      } catch (err) {
        if (timedOut && !signal.aborted) {
          throw new Error(
            "Request timed out after 25s. Upstream may be busy; click Compare Wallets to retry."
          );
        }
        throw err;
      } finally {
        clearTimeout(timeoutId);
        signal.removeEventListener("abort", onParentAbort);
      }
    })
  );

  const nextResults: CompareSlotResult[] = [];
  const mergedXray: ApiXrayTrace[] = [];

  if (signal.aborted) {
    return { nextResults, mergedXray };
  }

  settled.forEach((outcome, i) => {
    const slotItem = validSlots[i];
    if (outcome.status === "fulfilled") {
      onCacheWallet(outcome.value.address, {
        audit: outcome.value.audit,
        xray: outcome.value.xray,
      });
      mergedXray.push(...outcome.value.xray);
      nextResults.push({
        address: outcome.value.address,
        slotIndex: outcome.value.slotIndex,
        status: "ok",
        audit: outcome.value.audit,
      });
    } else {
      const reason = outcome.reason;
      const message =
        reason instanceof Error ? reason.message : "Failed to check wallet.";
      nextResults.push({
        address: slotItem.addr,
        slotIndex: slotItem.idx,
        status: "error",
        error: message,
      });
    }
  });

  return { nextResults, mergedXray };
}

async function resolveCompareSlots(
  slots: Array<{ addr: string; idx: number }>,
  signal: AbortSignal
): Promise<{
  resolvedSlots: Array<{ addr: string; idx: number }>;
}> {
  const hasDomain = slots.some((s) => isValidSolDomain(s.addr));
  if (!hasDomain) {
    return { resolvedSlots: slots };
  }

  const resolvedSlots = await Promise.all(
    slots.map(async (item) => {
      if (!isValidSolDomain(item.addr)) {
        return item;
      }
      const res = await fetch(
        `/api/resolve?address=${encodeURIComponent(item.addr)}`,
        { signal }
      );
      let json: { address?: string; error?: string } | null = null;
      try {
        json = (await res.json()) as { address?: string; error?: string };
      } catch {
        json = null;
      }
      if (
        !res.ok ||
        !json?.address ||
        !isBase58String(json.address, 32, 44)
      ) {
        throw new Error(
          json?.error || `Could not resolve ${item.addr} (${res.status}).`
        );
      }
      return { ...item, addr: json.address };
    })
  );

  const seen = new Set<string>();
  for (const item of resolvedSlots) {
    if (seen.has(item.addr)) {
      throw new Error(
        `Duplicate resolved wallet (${shortAddr(item.addr)}). Enter 2 to 3 distinct Solana wallets.`
      );
    }
    seen.add(item.addr);
  }

  return { resolvedSlots };
}

function parseAutoRunSlotsKey(
  slotsKey: string
): Array<{ addr: string; idx: number }> {
  if (!slotsKey) return [];
  return slotsKey
    .split(",")
    .map((entry) => {
      const sep = entry.indexOf(":");
      if (sep <= 0) return null;
      const idx = Number.parseInt(entry.slice(0, sep), 10);
      const addr = entry.slice(sep + 1);
      if (!Number.isFinite(idx) || !addr) return null;
      return { idx, addr };
    })
    .filter((item): item is { addr: string; idx: number } => item !== null);
}

export function CompareWalletsView({
  demoMode,
  requestedAddresses,
  runNonce,
  connectedAddress,
  initialSnapshots,
  initialSnapshotAt,
  preferSnapshotOnMount = false,
  getCachedWallet,
  onCacheWallet,
  onSyncCompareUrl,
  onUpdateXray,
  onSnapshotModeChange,
  onInspectWallet,
  onSyncQueue,
}: CompareWalletsViewProps) {
  const initialInputs = toThreeInputs(requestedAddresses);
  const initialCheck = validateCompareInputs(initialInputs);
  const canHydrateSnapshotOnMount = Boolean(
    preferSnapshotOnMount &&
      initialSnapshots &&
      initialCheck.error === null &&
      initialCheck.validSlots.length >= 2 &&
      initialCheck.validSlots.every((slot) => Boolean(initialSnapshots[slot.addr]))
  );
  const initialSnapshotSlotResults: CompareSlotResult[] = canHydrateSnapshotOnMount
    ? initialCheck.validSlots.map((slot) => ({
        address: slot.addr,
        slotIndex: slot.idx,
        status: "ok",
        audit: initialSnapshots![slot.addr].audit,
      }))
    : [];
  const initialHasDomain = initialCheck.validSlots.some((s) =>
    isValidSolDomain(s.addr)
  );
  const demoDomainBlockedOnMount = demoMode && initialHasDomain;
  const shouldAutoRunOnMount =
    !canHydrateSnapshotOnMount &&
    !demoDomainBlockedOnMount &&
    runNonce > 0 &&
    initialCheck.error === null &&
    initialCheck.validSlots.length >= 2;
  const autoRunSlotsKey = shouldAutoRunOnMount
    ? initialCheck.validSlots.map((s) => `${s.idx}:${s.addr}`).join(",")
    : "";
  const initialValidationMessage = demoDomainBlockedOnMount
    ? "Cannot resolve .sol domains in offline Demo Mode. Enter Base58 wallet addresses or enable live mode."
    : requestedAddresses.filter((a) => a.trim().length > 0).length === 1
      ? "1 wallet prefilled below. Add at least 1 more Solana wallet or click Load Showdown to compare."
      : initialCheck.error;

  const [inputs, setInputs] = useState<[string, string, string]>(initialInputs);
  const [selectedDelaySec, setSelectedDelaySec] =
    useState<LatencyPresetSeconds>(30);
  const [copySizeUsd, setCopySizeUsd] = useState<number>(1000);
  const [loading, setLoading] = useState(shouldAutoRunOnMount);
  const [validationError, setValidationError] = useState<string | null>(
    initialValidationMessage
  );
  const [slotResults, setSlotResults] = useState<CompareSlotResult[]>(
    initialSnapshotSlotResults
  );
  const [isShowingSnapshot, setIsShowingSnapshot] = useState<boolean>(
    canHydrateSnapshotOnMount
  );
  const [activeAddresses, setActiveAddresses] = useState<string[]>(() =>
    canHydrateSnapshotOnMount || shouldAutoRunOnMount
      ? initialCheck.validSlots.map((s) => s.addr)
      : []
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showWinnerProvenance, setShowWinnerProvenance] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const callbacksRef = useRef({
    getCachedWallet,
    onCacheWallet,
    onSyncCompareUrl,
    onUpdateXray,
    onSyncQueue,
  });

  useEffect(() => {
    onSnapshotModeChange?.(isShowingSnapshot);
  }, [isShowingSnapshot, onSnapshotModeChange]);

  useEffect(() => {
    callbacksRef.current = {
      getCachedWallet,
      onCacheWallet,
      onSyncCompareUrl,
      onUpdateXray,
      onSyncQueue,
    };
  });

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const copyText = useCallback(async (text: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(tag);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === tag ? null : prev));
      }, 1_800);
    } catch {
      // Clipboard blocked in restricted context
    }
  }, []);

  const runCompare = useCallback(
    async (rawInputs: string[], options?: { bypassCache?: boolean }) => {
      const normalized = [
        rawInputs[0] ?? "",
        rawInputs[1] ?? "",
        rawInputs[2] ?? "",
      ] as [string, string, string];
      setInputs(normalized);

      const hasAny = normalized.some((v) => v.trim().length > 0);
      if (!hasAny) {
        abortRef.current?.abort();
        setLoading(false);
        setIsShowingSnapshot(false);
        setSlotResults([]);
        setActiveAddresses([]);
        callbacksRef.current.onSyncCompareUrl([]);
        setValidationError(
          "Enter at least 2 distinct Solana wallet addresses to compare."
        );
        return;
      }

      const check = validateCompareInputs(normalized);
      if (check.error) {
        abortRef.current?.abort();
        setLoading(false);
        setIsShowingSnapshot(false);
        setSlotResults([]);
        setActiveAddresses([]);
        callbacksRef.current.onSyncCompareUrl([]);
        setValidationError(check.error);
        return;
      }

      const hasDomainSlot = check.validSlots.some((item) =>
        isValidSolDomain(item.addr)
      );
      if (hasDomainSlot && demoMode) {
        abortRef.current?.abort();
        setLoading(false);
        setIsShowingSnapshot(false);
        setSlotResults([]);
        setActiveAddresses([]);
        callbacksRef.current.onSyncCompareUrl([]);
        callbacksRef.current.onSyncQueue([]);
        callbacksRef.current.onUpdateXray([]);
        setValidationError(
          "Cannot resolve .sol domains in offline Demo Mode. Enter Base58 wallet addresses or enable live mode."
        );
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setValidationError(null);
      setIsShowingSnapshot(false);
      setLoading(true);

      let resolvedSlots = check.validSlots;
      if (hasDomainSlot) {
        try {
          const out = await resolveCompareSlots(
            check.validSlots,
            controller.signal
          );
          resolvedSlots = out.resolvedSlots;
        } catch (err) {
          if (controller.signal.aborted) return;
          setLoading(false);
          setSlotResults([]);
          setActiveAddresses([]);
          callbacksRef.current.onSyncCompareUrl([]);
          callbacksRef.current.onSyncQueue([]);
          callbacksRef.current.onUpdateXray([]);
          setValidationError(
            err instanceof Error ? err.message : "Failed to resolve .sol domain."
          );
          return;
        }
        if (controller.signal.aborted) return;

        const nextInputs = [...normalized] as [string, string, string];
        for (const item of resolvedSlots) {
          nextInputs[item.idx] = item.addr;
        }
        setInputs(nextInputs);
      }

      const validAddresses = resolvedSlots.map((item) => item.addr);

      setActiveAddresses(validAddresses);
      callbacksRef.current.onSyncCompareUrl(validAddresses);
      callbacksRef.current.onSyncQueue(validAddresses);

      const { nextResults, mergedXray } = await fetchWalletCompareSlots(
        resolvedSlots,
        (addr) => callbacksRef.current.getCachedWallet(addr),
        (addr, data) => callbacksRef.current.onCacheWallet(addr, data),
        controller.signal,
        Boolean(options?.bypassCache)
      );
      if (controller.signal.aborted) {
        return;
      }
      const okAddrs = nextResults
        .filter((r) => r.status === "ok")
        .map((r) => r.address);
      const hasErrors = nextResults.some((r) => r.status === "error");
      if (hasErrors) {
        const shareable = okAddrs.length >= 2 ? okAddrs : [];
        setActiveAddresses(shareable);
        callbacksRef.current.onSyncCompareUrl(shareable);
      }
      callbacksRef.current.onSyncQueue(okAddrs);
      setSlotResults(nextResults);
      callbacksRef.current.onUpdateXray(mergedXray);
      setLoading(false);
    },
    [demoMode]
  );

  useEffect(() => {
    const autoSlots = parseAutoRunSlotsKey(autoRunSlotsKey);
    if (autoSlots.length < 2) {
      return;
    }

    const hasDomainSlot = autoSlots.some((s) => isValidSolDomain(s.addr));
    let cancelled = false;
    const controller = new AbortController();
    abortRef.current = controller;

    void (async () => {
      if (hasDomainSlot && demoMode) {
        await Promise.resolve();
        if (cancelled) return;
        setLoading(false);
        setSlotResults([]);
        setActiveAddresses([]);
        callbacksRef.current.onSyncCompareUrl([]);
        callbacksRef.current.onSyncQueue([]);
        callbacksRef.current.onUpdateXray([]);
        setValidationError(
          "Cannot resolve .sol domains in offline Demo Mode. Enter Base58 wallet addresses or enable live mode."
        );
        return;
      }
      let resolvedSlots = autoSlots;
      if (hasDomainSlot) {
        try {
          const out = await resolveCompareSlots(autoSlots, controller.signal);
          resolvedSlots = out.resolvedSlots;
        } catch (err) {
          if (cancelled || controller.signal.aborted) return;
          setLoading(false);
          setSlotResults([]);
          setActiveAddresses([]);
          callbacksRef.current.onSyncCompareUrl([]);
          callbacksRef.current.onSyncQueue([]);
          callbacksRef.current.onUpdateXray([]);
          setValidationError(
            err instanceof Error ? err.message : "Failed to resolve .sol domain."
          );
          return;
        }
        if (cancelled || controller.signal.aborted) return;
        const resolvedAddrs = resolvedSlots.map((s) => s.addr);
        setInputs(toThreeInputs(resolvedAddrs));
        setActiveAddresses(resolvedAddrs);
        callbacksRef.current.onSyncCompareUrl(resolvedAddrs);
        callbacksRef.current.onSyncQueue(resolvedAddrs);
      }

      const { nextResults, mergedXray } = await fetchWalletCompareSlots(
        resolvedSlots,
        (addr) => callbacksRef.current.getCachedWallet(addr),
        (addr, data) => callbacksRef.current.onCacheWallet(addr, data),
        controller.signal
      );
      if (cancelled || controller.signal.aborted) {
        return;
      }
      const okAddrs = nextResults
        .filter((r) => r.status === "ok")
        .map((r) => r.address);
      const hasErrors = nextResults.some((r) => r.status === "error");
      if (hasErrors) {
        const shareable = okAddrs.length >= 2 ? okAddrs : [];
        setActiveAddresses(shareable);
        callbacksRef.current.onSyncCompareUrl(shareable);
      }
      callbacksRef.current.onSyncQueue(okAddrs);
      setSlotResults(nextResults);
      callbacksRef.current.onUpdateXray(mergedXray);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [autoRunSlotsKey, demoMode]);

  const okSlots = useMemo(
    () =>
      slotResults.filter(
        (s): s is CompareSlotResult & { status: "ok"; audit: WalletAuditResult } =>
          s.status === "ok" && Boolean(s.audit)
      ),
    [slotResults]
  );

  const errorSlots = useMemo(
    () => slotResults.filter((s) => s.status === "error"),
    [slotResults]
  );

  const okAudits = useMemo(() => okSlots.map((s) => s.audit), [okSlots]);

  const slotIndexByAddress = useMemo(() => {
    const map = new Map<string, number>();
    for (const slot of slotResults) {
      map.set(slot.address, slot.slotIndex);
    }
    return map;
  }, [slotResults]);

  const auditByAddress = useMemo(() => {
    const map = new Map<string, WalletAuditResult>();
    for (const slot of okSlots) {
      map.set(slot.address, slot.audit);
    }
    return map;
  }, [okSlots]);

  const ranking = useMemo(
    () => rankComparedWallets(okAudits, selectedDelaySec),
    [okAudits, selectedDelaySec]
  );

  const winnerAudit = ranking.winnerAddress
    ? auditByAddress.get(ranking.winnerAddress) ?? null
    : null;
  const winnerEntry = ranking.winnerAddress
    ? ranking.entries.find((e) => e.walletAddress === ranking.winnerAddress) ?? null
    : null;
  const winnerPoolFlow = useMemo(
    () => (winnerAudit ? derivePoolFlowSummary(winnerAudit) : null),
    [winnerAudit]
  );
  const winnerSafeCopySizeUsd = useMemo(
    () => estimateSafeCopySizeUsd(winnerPoolFlow?.medianCandleVolumeUsd),
    [winnerPoolFlow]
  );
  const winnerCapacity = useMemo(
    () =>
      winnerAudit
        ? evaluateCopySizeCapacity(
            copySizeUsd,
            winnerPoolFlow?.medianCandleVolumeUsd,
            winnerPoolFlow?.sampleCount
          )
        : null,
    [winnerAudit, copySizeUsd, winnerPoolFlow]
  );

  const minMeasuredDragBps = useMemo(() => {
    let minVal: number | null = null;
    for (const entry of ranking.entries) {
      if (!entry.eligibleWinner || entry.selectedDelayDragBps === null) {
        continue;
      }
      const audit = auditByAddress.get(entry.walletAddress);
      const activePreset = audit?.latencyPresets.find(
        (p) => p.delaySec === selectedDelaySec
      );
      const minRequiredSample =
        entry.uniqueMeasuredTxCount > 0
          ? Math.ceil(entry.uniqueMeasuredTxCount * 0.6)
          : 1;
      if (activePreset && activePreset.modeledCount < minRequiredSample) {
        continue;
      }
      if (minVal === null || entry.selectedDelayDragBps < minVal) {
        minVal = entry.selectedDelayDragBps;
      }
    }
    return minVal;
  }, [ranking.entries, auditByAddress, selectedDelaySec]);

  const maxChartDragPct = useMemo(() => {
    let peak = BASE_EXECUTION_FEE_BPS / 100;
    for (const slot of okSlots) {
      for (const preset of slot.audit.latencyPresets) {
        const val = preset.medianDragPct ?? preset.dragPct;
        if (val !== null && val > peak) {
          peak = val;
        }
      }
    }
    return Math.max(0.5, peak * 1.2);
  }, [okSlots]);

  const sampleMixByAddress = useMemo(() => {
    const map = new Map<
      string,
      { buy: number; sell: number; distinct: number; latestTs: string | null }
    >();
    for (const slot of okSlots) {
      const a = slot.audit;
      let buy = a.cadence.buyTxCount;
      let sell = a.cadence.sellTxCount;
      let distinct = a.cadence.distinctTokenCount;
      let latestTs = a.cadence.latestTradeAt ?? null;
      if (buy === undefined || sell === undefined || distinct === undefined) {
        const uniq = summarizeUniqueTradeReplays(a.replays, 30).uniqueReplays;
        buy = uniq.filter((r) => r.kind === "buy").length;
        sell = uniq.filter((r) => r.kind === "sell").length;
        distinct = new Set(
          uniq.map((r) => r.tokenAddress).filter((m) => m && !BENCHMARK_MINTS.has(m))
        ).size;
        if (!latestTs && uniq[0]?.timestamp) {
          latestTs = uniq[0].timestamp;
        }
      }
      map.set(slot.address, { buy, sell, distinct, latestTs });
    }
    return map;
  }, [okSlots]);

  const hasDirectionalMismatch = useMemo(() => {
    const mixes = Array.from(sampleMixByAddress.values());
    const hasBuyOnly = mixes.some((m) => m.buy > 0 && m.sell === 0);
    const hasSellOnly = mixes.some((m) => m.sell > 0 && m.buy === 0);
    return hasBuyOnly && hasSellOnly;
  }, [sampleMixByAddress]);

  const showdownPreset = LIVE_SHOWDOWN_WALLETS;
  const selectedDelayLabel = formatDelayLabel(selectedDelaySec);

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runCompare(inputs);
  }

  function handleLoadPreset() {
    const presetInputs = toThreeInputs(showdownPreset);
    if (
      initialSnapshots &&
      showdownPreset.every((addr) => Boolean(initialSnapshots[addr]))
    ) {
      abortRef.current?.abort();
      setInputs(presetInputs);
      setLoading(false);
      setValidationError(null);
      setIsShowingSnapshot(true);
      setActiveAddresses(showdownPreset);
      setSlotResults(
        showdownPreset.map((addr, idx) => ({
          address: addr,
          slotIndex: idx,
          status: "ok",
          audit: initialSnapshots[addr].audit,
        }))
      );
      callbacksRef.current.onUpdateXray(
        showdownPreset.flatMap((addr) => initialSnapshots[addr]?.xray ?? [])
      );
      callbacksRef.current.onSyncCompareUrl(showdownPreset, {
        sourceSnapshot: true,
      });
      callbacksRef.current.onSyncQueue(showdownPreset);
      return;
    }
    void runCompare(presetInputs);
  }

  function handleRefreshLive() {
    void runCompare(inputs, { bypassCache: true });
  }

  function handleShareCompare() {
    if (typeof window === "undefined" || activeAddresses.length < 2) return;
    const suffix = isShowingSnapshot || demoMode ? "&source=snapshot" : "";
    const shareUrl = `${window.location.origin}/?compare=${activeAddresses.join(",")}${suffix}`;
    void copyText(shareUrl, "share-link");
  }

  function handleExportCompareCsv() {
    if (okAudits.length === 0) return;
    const csv = buildCompareCsv(
      ranking,
      auditByAddress,
      selectedDelaySec,
      copySizeUsd,
      { mode: isShowingSnapshot || demoMode ? "snapshot" : "live" }
    );
    downloadTextFile(csv, "parallax-compare-matrix.csv");
  }

  function handleCopyCompareJson() {
    if (okAudits.length === 0) return;
    const json = buildCompareJson(
      ranking,
      auditByAddress,
      selectedDelaySec,
      copySizeUsd,
      { mode: isShowingSnapshot || demoMode ? "snapshot" : "live" }
    );
    void copyText(json, "compare-json");
  }

  return (
    <div className="space-y-5">
      {/* Input & Preset Bar */}
      <section className="ceramic-card rounded-[22px] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF0FF] border border-[#C7CEFF] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#4F5BFF]">
                <Scale className="h-3 w-3" /> Head-to-Head Wallet Compare
              </span>
              {isShowingSnapshot && !demoMode ? (
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  Cached Demo Snapshot
                  {initialSnapshotAt
                    ? ` · ${initialSnapshotAt.slice(0, 10)}${initialSnapshotAt.length >= 16 ? ` ${initialSnapshotAt.slice(11, 16)} UTC` : ""}`
                    : ""}
                  {" · click Refresh Live Data"}
                </span>
              ) : null}
              {demoMode ? (
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                  Demo Mode (3 Offline Wallets)
                </span>
              ) : null}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#111526]">
              Compare 2 to 3 Solana wallets before picking who to copy
            </h2>
            <p className="text-xs text-slate-500">
              Overlays modeled +10s to +3m conservative 1m-OHLCV fill drag curves and rejects shared relayers, bots &amp; unverified PnL.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isShowingSnapshot && !demoMode ? (
              <button
                type="button"
                onClick={handleRefreshLive}
                disabled={loading}
                title="Fetches live CoinGecko data across loaded wallet slots"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] disabled:opacity-50 transition"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh Live Data
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleLoadPreset}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-600 hover:text-white disabled:opacity-50 transition"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {demoMode ? "Load Demo Showdown" : "Load 3-Wallet Showdown"}
            </button>
            {activeAddresses.length >= 2 ? (
              <button
                type="button"
                onClick={handleShareCompare}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
              >
                {copiedKey === "share-link" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Share2 className="h-3.5 w-3.5" />
                )}
                {copiedKey === "share-link" ? "Copied Link" : "Copy Share Link"}
              </button>
            ) : null}
            {okAudits.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={handleExportCompareCsv}
                  title="Download comparison matrix as CSV"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={handleCopyCompareJson}
                  title="Copy structured comparison JSON"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                >
                  {copiedKey === "compare-json" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === "compare-json" ? "Copied" : "JSON"}
                </button>
              </>
            ) : null}
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            {[0, 1, 2].map((slotIdx) => {
              const meta = SLOT_COLORS[slotIdx];
              const value = inputs[slotIdx];
              return (
                <div
                  key={meta.label}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 focus-within:border-[#4F5BFF] focus-within:bg-white transition"
                >
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor={`compare-slot-${slotIdx}`}
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500"
                    >
                      <span className={`h-2 w-2 rounded-full ${meta.bg}`} />
                      {meta.label}
                      {slotIdx === 2 ? (
                        <span className="text-slate-400 font-semibold">(Optional)</span>
                      ) : null}
                    </label>
                    <div className="flex items-center gap-1.5">
                      {slotIdx === 0 &&
                      connectedAddress &&
                      value.trim() !== connectedAddress ? (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...inputs] as [string, string, string];
                            next[0] = connectedAddress;
                            setInputs(next);
                            setValidationError(null);
                          }}
                          className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                        >
                          Use Mine
                        </button>
                      ) : null}
                      {value ? (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...inputs] as [string, string, string];
                            next[slotIdx] = "";
                            setInputs(next);
                            setValidationError(null);
                          }}
                          aria-label={`Clear ${meta.label}`}
                          className="text-slate-400 hover:text-slate-700 p-0.5"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <input
                    id={`compare-slot-${slotIdx}`}
                    type="text"
                    value={value}
                    onChange={(e) => {
                      const next = [...inputs] as [string, string, string];
                      next[slotIdx] = e.target.value;
                      setInputs(next);
                      setValidationError(null);
                    }}
                    placeholder={
                      demoMode
                        ? `Paste Solana ${meta.label} address...`
                        : `Paste Solana ${meta.label} address or .sol domain...`
                    }
                    className="w-full bg-transparent font-mono text-base sm:text-xs py-1 sm:py-0 text-[#111526] placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                  <Clock className="h-3 w-3 text-[#4F5BFF]" /> Delay:
                </span>
                {DELAY_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSelectedDelaySec(sec)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums transition ${
                      selectedDelaySec === sec
                        ? "border-[#4F5BFF] bg-[#EEF0FF] text-[#4F5BFF]"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    {formatDelayLabel(sec)}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                  Size:
                </span>
                {COPY_SIZE_OPTIONS.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setCopySizeUsd(sz)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums transition ${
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

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4F5BFF] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#3E4AE8] disabled:opacity-50 transition"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Scale className="h-4 w-4" />
              )}
              {loading ? "Comparing..." : "Compare Wallets"}
            </button>
          </div>
        </form>

        {validationError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{validationError}</span>
          </div>
        ) : null}
      </section>

      {/* Loading Indicator */}
      {loading ? (
        <div className="ceramic-card rounded-[22px] p-10 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-[#4F5BFF]" />
          <p className="text-sm font-semibold">
            {demoMode
              ? "Loading verified offline comparison snapshots..."
              : "Fetching live CoinGecko wallet PnL, swaps & 1m OHLCV curves in parallel..."}
          </p>
        </div>
      ) : null}

      {/* Per-Slot Partial Error Banners */}
      {!loading && errorSlots.length > 0 ? (
        <div className="space-y-2">
          {errorSlots.map((slot) => {
            const slotMeta = SLOT_COLORS[slot.slotIndex] ?? SLOT_COLORS[0];
            return (
              <div
                key={`${slot.slotIndex}-${slot.address}`}
                className="rounded-2xl border border-rose-200 bg-rose-50/80 px-5 py-3 text-xs font-semibold text-rose-800 flex items-start gap-2.5"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                <div>
                  <strong className="font-bold">
                    {slotMeta.label} ({shortAddr(slot.address)}):
                  </strong>{" "}
                  {slot.error}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Empty Initial State */}
      {!loading && slotResults.length === 0 && !validationError ? (
        <section className="ceramic-card rounded-[22px] p-8 text-center space-y-3">
          <p className="text-sm font-bold text-[#111526]">
            Paste 2–3 Solana wallets above, queue candidates from Watchlist, or run our instant showdown.
          </p>
          <p className="text-xs text-slate-500 max-w-xl mx-auto">
            See side-by-side Copyability Score, 1m-OHLCV slippage decay at +10s/+30s/+60s/+3m, ex-Top1 skill, and relayer/bot disqualification.
          </p>
          <button
            type="button"
            onClick={handleLoadPreset}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F5BFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#3E4AE8] transition"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {demoMode ? "Run Demo Showdown" : "Run 3-Wallet Showdown"}
          </button>
        </section>
      ) : null}

      {/* Winner Summary Banner (Unified Option A Surface) */}
      {!loading && okAudits.length > 0 ? (
        <section className="rounded-xl border border-[#D5D9E6] bg-white p-5 sm:p-6 text-[#111526] space-y-4 tabular-nums">
          {errorSlots.length > 0 && okAudits.length < 2 ? (
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Incomplete Head-to-Head (1 Valid Wallet Loaded)
              </span>
              <h3 className="text-lg font-bold text-[#111526]">
                Add at least 1 more valid Solana wallet to crown a Head-to-Head Pick.
              </h3>
              <p className="text-xs text-[#5C647D]">
                Another wallet slot failed above, so Parallax withholds a comparison winner until 2 or more valid Solana wallets complete.
              </p>
            </div>
          ) : winnerAudit && winnerEntry ? (() => {
            const winnerIsGreen = winnerEntry.effectiveTone === "green";
            const displayWinnerReason = winnerIsGreen
              ? ranking.winnerReason
              : ranking.winnerReason.replace(
                  /^Only clean copyable candidate/i,
                  "Highest non-disqualified score in this set (amber caution)"
                );
            const winnerSizePillLabel =
              winnerSafeCopySizeUsd !== null
                ? `Size-capped ${formatSafeSizeApprox(winnerSafeCopySizeUsd)}/order`
                : winnerPoolFlow?.medianCandleVolumeUsd === 0 &&
                    (winnerPoolFlow?.sampleCount ?? 0) > 0
                  ? "Size-capped $0/order"
                  : null;
            const showWinnerSizePill = Boolean(
              winnerSizePillLabel &&
                winnerCapacity?.status !== "exceeds" &&
                (winnerCapacity?.status === "tight" ||
                  (winnerSafeCopySizeUsd !== null &&
                    winnerSafeCopySizeUsd < copySizeUsd))
            );
            return (
            <div className="space-y-4">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-2 min-w-0 lg:flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!winnerIsGreen ? (
                      winnerCapacity?.status === "exceeds" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Best in Set (Amber) · Exceeds 10% Flow · Max{" "}
                          {winnerSafeCopySizeUsd !== null
                            ? `${formatSafeSizeApprox(winnerSafeCopySizeUsd)}/order`
                            : "<$10/order"}
                        </span>
                      ) : winnerCapacity?.status === "tight" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Best in Set (Amber) · Size-Constrained at $
                          {copySizeUsd.toLocaleString("en-US")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Best in Set · Verify Before Copying ({selectedDelayLabel})
                        </span>
                      )
                    ) : winnerCapacity?.status === "exceeds" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Exceeds 10% Flow · Max{" "}
                        {winnerSafeCopySizeUsd !== null
                          ? `${formatSafeSizeApprox(winnerSafeCopySizeUsd)}/order`
                          : "<$10/order"}
                      </span>
                    ) : winnerCapacity?.status === "tight" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Top Copyable Pick · Size-Constrained at $
                        {copySizeUsd.toLocaleString("en-US")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-xs font-semibold text-[#065F46]">
                        <Trophy className="h-3.5 w-3.5" />
                        Top Copyable Pick at {selectedDelayLabel}
                      </span>
                    )}
                    <span className="rounded-md border border-[#E4E7F0] bg-[#F8F9FB] px-2.5 py-0.5 text-xs font-semibold text-[#474F66]">
                      {winnerEntry.verdictLabel}
                    </span>
                    {showWinnerSizePill ? (
                      <span
                        className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                          winnerCapacity?.status === "exceeds"
                            ? "border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]"
                            : "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                        }`}
                      >
                        {winnerSizePillLabel}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="font-mono text-xl font-bold text-[#111526]">
                      {shortAddr(winnerAudit.walletAddress)}
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(winnerAudit.walletAddress, "winner-addr")
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#E4E7F0] bg-[#F8F9FB] px-2 py-0.5 text-xs font-medium text-[#474F66] hover:border-[#4F5BFF] hover:text-[#111526]"
                    >
                      {copiedKey === "winner-addr" ? (
                        <Check className="h-3 w-3 text-[#059669]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copiedKey === "winner-addr" ? "Copied" : "Copy"}
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-[#5C647D] leading-relaxed max-w-2xl">
                    {displayWinnerReason}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowWinnerProvenance((prev) => !prev)}
                    aria-expanded={showWinnerProvenance}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D5D9E6] bg-white px-3 py-2 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] transition"
                  >
                    <span>Source &amp; Math</span>
                    {showWinnerProvenance ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onInspectWallet(winnerAudit.walletAddress, {
                        preferSnapshot: isShowingSnapshot || demoMode,
                        copySizeUsd,
                        delaySec: selectedDelaySec,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F5BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3E4AE8] transition"
                  >
                    Inspect Full Wallet <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[#E4E7F0] pt-4">
                <div>
                  <div className="text-xs text-[#5C647D]">
                    Copyability Score
                  </div>
                  <div
                    className={`text-2xl font-bold ${
                      winnerIsGreen ? "text-[#059669]" : "text-[#B45309]"
                    }`}
                  >
                    {winnerEntry.delayAdjustedScore ?? winnerEntry.copyabilityScore ?? "N/A"}
                    <span className="text-sm font-normal text-[#5C647D]">/100</span>
                    {winnerEntry.delayAdjustedScore !== null &&
                    winnerEntry.copyabilityScore !== null &&
                    winnerEntry.delayAdjustedScore !== winnerEntry.copyabilityScore ? (
                      <span className="ml-1.5 text-xs font-medium text-[#5C647D]">
                        (base {winnerEntry.copyabilityScore})
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs text-[#5C647D] flex flex-wrap items-center gap-x-2">
                    <span className="font-mono">n={winnerEntry.uniqueMeasuredTxCount} measured swaps</span>
                    <Link
                      href="/method"
                      className="font-medium text-[#4F5BFF] hover:underline underline-offset-2"
                    >
                      Methodology
                    </Link>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#5C647D]">
                    {selectedDelayLabel} Median Drag
                  </div>
                  <div className="text-2xl font-bold text-[#BE123C]">
                    {winnerEntry.selectedDelayDragPct !== null
                      ? `-${winnerEntry.selectedDelayDragPct.toFixed(2)}%`
                      : "N/A"}
                  </div>
                    {(() => {
                      const winnerSelectedPreset = winnerAudit.latencyPresets.find(
                        (p) => p.delaySec === selectedDelaySec
                      );
                      const buyDragPct = winnerSelectedPreset?.buyMedianDragPct ?? null;
                      const showBuyDivergence =
                        buyDragPct !== null &&
                        winnerEntry.selectedDelayDragPct !== null &&
                        buyDragPct >= Math.max(winnerEntry.selectedDelayDragPct + 3, 5);
                      return (
                        <>
                          <div
                            className={`text-xs font-mono ${
                              winnerCapacity?.status === "exceeds"
                                ? "text-[#B45309]"
                                : "text-[#5C647D]"
                            }`}
                          >
                            {formatDragDollarCost(
                              copySizeUsd,
                              winnerEntry.selectedDelayDragBps
                            )}{" "}
                            on ${copySizeUsd.toLocaleString("en-US")}
                            {winnerCapacity?.status === "exceeds"
                              ? ` (${formatParticipationShare(winnerCapacity.shareOf1mVolPct)} flow)`
                              : winnerCapacity?.status === "tight"
                                ? ` (~${Math.round(winnerCapacity.shareOf1mVolPct ?? 0)}% flow)`
                                : winnerCapacity?.status === "ok" &&
                                    typeof winnerCapacity.shareOf1mVolPct === "number"
                                  ? ` (${winnerCapacity.shareOf1mVolPct.toFixed(1)}% flow)`
                                  : ""}
                          </div>
                          {showBuyDivergence ? (
                            <div className="mt-0.5 text-[11px] font-semibold text-[#B45309]">
                              Buy entry median: -{buyDragPct.toFixed(2)}% ({winnerSelectedPreset?.buyModeledCount ?? 0} buys)
                            </div>
                          ) : null}
                        </>
                      );
                    })()}
                </div>
                <div>
                  <div className="text-xs text-[#5C647D]">
                    Ex-Top1 PnL
                  </div>
                  <div className="text-2xl font-bold text-[#059669]">
                    {formatCompactUsd(winnerEntry.exTop1PnlUsd, true)}
                  </div>
                </div>
                {winnerSafeCopySizeUsd !== null ? (() => {
                  const winnerBucketSummary = summarizePoolFlowBuckets(
                    winnerAudit.replays
                  );
                  const passingBuckets = countPassingFlowBuckets(
                    winnerAudit.replays,
                    copySizeUsd
                  );
                  return (
                    <div>
                      <div className="text-xs text-[#5C647D]">
                        10% of sampled median 1m flow
                      </div>
                      <div className="text-2xl font-bold text-[#111526]">
                        {formatSafeSizeApprox(winnerSafeCopySizeUsd)}
                      </div>
                      <div className="text-xs text-[#5C647D]">
                        {passingBuckets}/{winnerBucketSummary.bucketCount} buckets within limit at $
                        {copySizeUsd.toLocaleString("en-US")}
                        {winnerBucketSummary.zeroExternalFlowBuckets > 0
                          ? ` · ${winnerBucketSummary.zeroExternalFlowBuckets}/${winnerBucketSummary.bucketCount} zero-flow min`
                          : ""}
                      </div>
                    </div>
                  );
                })() : null}
              </div>
              {showWinnerProvenance ? (() => {
                const buckets = summarizePoolFlowBuckets(winnerAudit.replays);
                const activePreset = winnerAudit.latencyPresets.find(
                  (p) => p.delaySec === selectedDelaySec
                );
                const hasRes =
                  typeof activePreset?.exactCandleCount === "number" &&
                  typeof activePreset?.carryForwardCount === "number";
                return (
                  <div className="w-full border-t border-[#E4E7F0] pt-3 text-xs text-[#5C647D] space-y-1 font-normal">
                    <div>
                      <strong className="text-[#111526]">Flow Provenance:</strong>{" "}
                      {buckets.bucketCount} sampled minute buckets · median external flow{" "}
                      <span className="font-mono font-semibold text-[#111526]">
                        {winnerPoolFlow?.medianCandleVolumeUsd !== null &&
                        winnerPoolFlow?.medianCandleVolumeUsd !== undefined
                          ? `$${winnerPoolFlow.medianCandleVolumeUsd.toFixed(2)}/min`
                          : "N/A"}
                      </span>
                      {buckets.zeroExternalFlowBuckets > 0
                        ? ` (${buckets.zeroExternalFlowBuckets} of ${buckets.bucketCount} buckets had $0 external flow, so median can mask thin minutes)`
                        : ""}
                      . Threshold <code className="font-mono text-[#111526]">floor(10% * median)</code>.
                    </div>
                    <div>
                      <strong className="text-[#111526]">Order Size (${copySizeUsd.toLocaleString("en-US")}):</strong>{" "}
                      {winnerCapacity?.shareOf1mVolPct !== null &&
                      winnerCapacity?.shareOf1mVolPct !== undefined
                        ? `${winnerCapacity.shareOf1mVolPct.toFixed(1)}% of median 1m flow (${winnerCapacity.status})`
                        : "N/A"}{" "}
                      · Score ({winnerEntry.copyabilityScore ?? "N/A"}/100) measures wallet quality independently of order size.
                    </div>
                    <div>
                      <strong className="text-[#111526]">Horizon &amp; Verification:</strong>{" "}
                      {hasRes
                        ? `${selectedDelayLabel} uses ${activePreset!.exactCandleCount}/${activePreset!.modeledCount} exact 1m candles (${activePreset!.carryForwardCount} carry-fwd)`
                        : `${selectedDelayLabel}: Resolution Unverified (legacy counts omitted)`}
                      . Fills &amp; drag are modeled from CoinGecko 1m OHLCV; Solana RPC verifies tx &amp; signer role on demand.
                    </div>
                  </div>
                );
              })() : null}
            </div>
            );
          })() : (
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FFF1F2] border border-[#FECDD3] px-2.5 py-0.5 text-xs font-semibold text-[#9F1239]">
                <AlertTriangle className="h-3.5 w-3.5" />
                No Clean Copyable Winner
              </span>
              <h3 className="text-lg font-bold text-[#111526]">
                {ranking.winnerReason}
              </h3>
              <p className="text-xs text-[#5C647D]">
                Do not copy raw leaderboard PnL blindly when shared relayers, automated bots, or missing OHLCV coverage disqualify every candidate.
              </p>
            </div>
          )}
        </section>
      ) : null}

      {/* Overlay SVG Copy-Delay Comparison Chart */}
      {!loading && okAudits.length > 0 ? (
        <section className="ceramic-card rounded-[22px] p-5 sm:p-6 space-y-4 tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#111526]">
                Overlay Copy-Delay Model Curve (Discrete Presets: +0s to +3m)
              </h3>
              <p className="text-xs text-slate-500">
                Higher curve = steeper conservative adverse fill drag from 1m OHLCV candles (incl. 0.35% base fee floor; discrete presets, not linear time).
              </p>
            </div>
            <span className="rounded-full bg-[#EEF0FF] border border-[#C7CEFF] px-3 py-1 font-mono text-[11px] font-bold text-[#4F5BFF]">
              Active Horizon: {selectedDelayLabel} (${copySizeUsd.toLocaleString("en-US")})
            </span>
          </div>

          {hasDirectionalMismatch ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2 text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                Directional sample note: one candidate has a <strong>buy-only</strong> recent window while another has a <strong>sell-only</strong> recent window; compare the <strong>Buy Entry vs. Sell Exit</strong> split in the matrix below with sample size in mind.
              </span>
            </div>
          ) : null}

          {(() => {
            const W = 600;
            const H = 195;
            const topY = 26;
            const bottomY = 154;
            const innerH = bottomY - topY;
            const baseFeePct = BASE_EXECUTION_FEE_BPS / 100;
            const baseY =
              bottomY - Math.min(1, baseFeePct / maxChartDragPct) * innerH;
            const xPositions = [62, 184, 306, 428, 550];
            const columns: Array<{
              delaySec: LatencyPresetSeconds | null;
              label: string;
              x: number;
            }> = [
              { delaySec: null, label: "+0s (0.35% fee)", x: xPositions[0] },
              { delaySec: 10, label: "+10s", x: xPositions[1] },
              { delaySec: 30, label: "+30s", x: xPositions[2] },
              { delaySec: 60, label: "+60s", x: xPositions[3] },
              { delaySec: 180, label: "+3m", x: xPositions[4] },
            ];

            const activeCol = columns.find((c) => c.delaySec === selectedDelaySec);
            const gridRatios = [0, 0.5, 1];

            const walletCurves = ranking.entries.map((entry) => {
              const audit = auditByAddress.get(entry.walletAddress)!;
              const slotIdx = slotIndexByAddress.get(entry.walletAddress) ?? 0;
              const color = SLOT_COLORS[slotIdx % SLOT_COLORS.length];

              const points: Array<{
                delaySec: LatencyPresetSeconds | null;
                x: number;
                y: number;
                dragPct: number;
              }> = [{ delaySec: null, x: xPositions[0], y: baseY, dragPct: baseFeePct }];

              DELAY_OPTIONS.forEach((sec, idx) => {
                const preset = audit.latencyPresets.find((p) => p.delaySec === sec);
                const valPct = preset?.medianDragPct ?? preset?.dragPct ?? null;
                if (preset && valPct !== null) {
                  const clamped = Math.min(
                    1,
                    Math.max(0, valPct / maxChartDragPct)
                  );
                  const y = bottomY - clamped * innerH;
                  points.push({
                    delaySec: sec,
                    x: xPositions[idx + 1],
                    y,
                    dragPct: valPct,
                  });
                }
              });

              const missingHorizons = DELAY_OPTIONS.filter((sec) => {
                const preset = audit.latencyPresets.find((p) => p.delaySec === sec);
                return !preset || (preset.medianDragPct ?? preset.dragPct ?? null) === null;
              });

              return {
                entry,
                audit,
                color,
                points,
                missingHorizons,
                hasCurve: points.length >= 2 && entry.uniqueMeasuredTxCount > 0,
              };
            });

            const anyMeasuredCurve = walletCurves.some((c) => c.hasCurve);

            return (
              <div className="space-y-3">
                {!anyMeasuredCurve ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-6 text-center text-xs font-medium text-slate-500">
                    None of the loaded wallets had recent 1m OHLCV candles to plot a delay curve.
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200/80 bg-[#FAFBFF] p-3 sm:p-4">
                    <svg
                      viewBox={`0 0 ${W} ${H}`}
                      className="w-full h-auto overflow-visible"
                      role="img"
                      aria-label="Side-by-side copy-delay slippage comparison curve"
                    >
                      {gridRatios.map((ratio) => {
                        const y = bottomY - ratio * innerH;
                        const val = ratio * maxChartDragPct;
                        return (
                          <g key={ratio}>
                            <line
                              x1={48}
                              y1={y}
                              x2={572}
                              y2={y}
                              stroke="#E2E8F0"
                              strokeWidth="1"
                              strokeDasharray={ratio === 0 ? undefined : "4 4"}
                            />
                            <text
                              x={42}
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
                          y2={bottomY + 6}
                          stroke="#4F5BFF"
                          strokeOpacity="0.35"
                          strokeWidth="1.5"
                          strokeDasharray="4 4"
                        />
                      ) : null}

                      {walletCurves.map((curve) => {
                        if (!curve.hasCurve) return null;
                        const polyPts = curve.points
                          .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                          .join(" ");
                        const lastPt = curve.points[curve.points.length - 1];
                        const endedEarly =
                          curve.missingHorizons.length > 0 &&
                          lastPt &&
                          lastPt.delaySec !== 180;
                        return (
                          <g key={curve.entry.walletAddress}>
                            <polyline
                              fill="none"
                              stroke={curve.color.stroke}
                              strokeWidth={curve.entry.rank === 1 ? "3" : "2.25"}
                              strokeDasharray={
                                curve.entry.eligibleWinner ? undefined : "5 4"
                              }
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={polyPts}
                            />
                            {endedEarly ? (
                              <text
                                x={Math.min(566, lastPt.x + 10)}
                                y={Math.max(18, lastPt.y - 8)}
                                textAnchor="start"
                                className="fill-slate-400 font-mono text-[9px] font-semibold"
                              >
                                {`Ends ${formatDelayLabel(lastPt.delaySec!)} (no ${curve.missingHorizons.map((h) => formatDelayLabel(h)).join("/")})`}
                              </text>
                            ) : null}
                            {curve.points.map((pt) => {
                              const isSelected = pt.delaySec === selectedDelaySec;
                              return (
                                <g
                                  key={`${curve.entry.walletAddress}-${pt.delaySec ?? "0"}`}
                                  className={pt.delaySec ? "cursor-pointer" : undefined}
                                  onClick={() => {
                                    if (pt.delaySec) {
                                      setSelectedDelaySec(pt.delaySec);
                                    }
                                  }}
                                >
                                  {isSelected ? (
                                    <circle
                                      cx={pt.x}
                                      cy={pt.y}
                                      r="8"
                                      fill={curve.color.stroke}
                                      fillOpacity="0.18"
                                    />
                                  ) : null}
                                  <circle
                                    cx={pt.x}
                                    cy={pt.y}
                                    r={isSelected ? "5" : "3.75"}
                                    fill={curve.color.stroke}
                                    stroke="#FFFFFF"
                                    strokeWidth="1.75"
                                  />
                                </g>
                              );
                            })}
                          </g>
                        );
                      })}

                      {columns.map((col) => {
                        const isActive = col.delaySec === selectedDelaySec;
                        return (
                          <g
                            key={col.label}
                            className={col.delaySec ? "cursor-pointer" : undefined}
                            onClick={() => {
                              if (col.delaySec) {
                                setSelectedDelaySec(col.delaySec);
                              }
                            }}
                          >
                            <text
                              x={col.x}
                              y={H - 12}
                              textAnchor="middle"
                              className={`text-[11px] font-bold ${
                                isActive ? "fill-[#4F5BFF]" : "fill-slate-500"
                              }`}
                            >
                              {col.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                )}

                {/* Legend Strip */}
                <div className="flex flex-wrap items-center gap-3">
                  {walletCurves.map((c) => {
                    const activePreset = c.audit.latencyPresets.find(
                      (p) => p.delaySec === selectedDelaySec
                    );
                    const activeCount =
                      activePreset?.modeledCount ?? c.entry.uniqueMeasuredTxCount;
                    return (
                      <div
                        key={c.entry.walletAddress}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs ${c.color.border} ${c.color.lightBg}`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.color.stroke }}
                        />
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                          {c.color.label}
                        </span>
                        <span className="font-mono font-bold text-[#111526]">
                          {shortAddr(c.entry.walletAddress)}
                        </span>
                        <span className="font-bold text-slate-600">
                          ({c.entry.delayAdjustedScore ?? c.entry.copyabilityScore ?? "N/A"}/100)
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {c.hasCurve
                            ? `n=${activeCount}/${c.entry.uniqueRecentTxCount} txs · ${
                                c.entry.selectedDelayDragPct !== null
                                  ? `-${c.entry.selectedDelayDragPct.toFixed(2)}%`
                                  : `${selectedDelayLabel} N/A`
                              }${
                                c.missingHorizons.length > 0
                                  ? ` · ${c.missingHorizons.map((h) => formatDelayLabel(h)).join("/")} N/A`
                                  : ""
                              }`
                            : "No 1m OHLCV candles"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </section>
      ) : null}

      {/* Side-by-Side Comparison Matrix Table */}
      {!loading && okAudits.length > 0 ? (
        <section className="ceramic-card rounded-[22px] overflow-hidden tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-extrabold text-[#111526]">
                Side-by-Side Pre-Copy Forensic Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Sorted by eligibility, Copyability Score, and lowest {selectedDelayLabel} fill drag.
              </p>
            </div>
            <p className="text-[11px] font-semibold text-[#4F5BFF] sm:hidden">
              Swipe horizontally to compare all wallets &rarr;
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80">
                  <th className="sticky left-0 z-10 bg-slate-50/95 backdrop-blur-xs py-3.5 pl-3 sm:pl-6 pr-2 sm:pr-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 w-28 sm:w-52 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">
                    Metric
                  </th>
                  {ranking.entries.map((entry) => {
                    const slotIdx = slotIndexByAddress.get(entry.walletAddress) ?? 0;
                    const slotColor = SLOT_COLORS[slotIdx % SLOT_COLORS.length];
                    const isWinner = ranking.winnerAddress === entry.walletAddress;

                    return (
                      <th
                        key={entry.walletAddress}
                        className={`py-3.5 px-4 align-top ${
                          isWinner ? "bg-emerald-50/50" : ""
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: slotColor.stroke }}
                            />
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              {slotColor.label}
                            </span>
                            {isWinner ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#111526] px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-300">
                                <Trophy className="h-2.5 w-2.5" />
                                {entry.effectiveTone === "green" && winnerCapacity?.status !== "exceeds"
                                  ? "#1 Pick"
                                  : "#1 in Set"}
                              </span>
                            ) : !entry.eligibleWinner ? (
                              <span className="rounded-full bg-rose-100 border border-rose-300 px-2 py-0.5 text-[10px] font-extrabold uppercase text-rose-800">
                                Disqualified
                              </span>
                            ) : ranking.entries.length < 2 ? (
                              <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-extrabold uppercase text-slate-600">
                                Candidate
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-extrabold uppercase text-slate-600">
                                #{entry.rank}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-extrabold text-[#111526]">
                              {shortAddr(entry.walletAddress)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void copyText(
                                  entry.walletAddress,
                                  `col-${entry.walletAddress}`
                                )
                              }
                              title="Copy wallet address"
                              className="text-slate-400 hover:text-[#4F5BFF]"
                            >
                              {copiedKey === `col-${entry.walletAddress}` ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              onInspectWallet(entry.walletAddress, {
                                preferSnapshot: isShowingSnapshot || demoMode,
                                copySizeUsd,
                                delaySec: selectedDelaySec,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4F5BFF] hover:underline"
                          >
                            Inspect <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {/* Row 1: Copyability Score & Verdict */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Copyability &amp; Verdict
                  </td>
                  {ranking.entries.map((entry) => {
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    const displayScore = entry.delayAdjustedScore ?? entry.copyabilityScore;
                    const shiftedFromBase =
                      displayScore !== null &&
                      entry.copyabilityScore !== null &&
                      displayScore !== entry.copyabilityScore;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 ${isWinner ? "bg-emerald-50/30" : ""}`}
                      >
                        <div className="space-y-1">
                          <div className="text-base font-extrabold text-[#111526]">
                            {displayScore !== null
                              ? `${displayScore}/100`
                              : "N/A"}
                            {shiftedFromBase ? (
                              <span className="ml-1.5 text-[11px] font-semibold text-slate-400">
                                (base {entry.copyabilityScore})
                              </span>
                            ) : null}
                          </div>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${verdictPillClass(
                              entry.effectiveTone ?? entry.verdictTone
                            )}`}
                          >
                            {entry.effectiveTone === "red" && entry.verdictTone !== "red"
                              ? `Uncopyable at ${selectedDelayLabel}`
                              : entry.verdictLabel}
                          </span>
                          {!entry.eligibleWinner &&
                          entry.disqualifyReason &&
                          entry.verdictTone !== "red" ? (
                            <div className="text-[10px] font-semibold text-amber-700">
                              {entry.disqualifyReason}
                            </div>
                          ) : null}
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Row 2: Human vs Bot / Relayer */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Human vs Bot / Relayer
                  </td>
                  {ranking.entries.map((entry) => {
                    const audit = auditByAddress.get(entry.walletAddress)!;
                    const badge = checkStatusBadge(audit.preCopyChecks.humanVsBot.status);
                    const StatusIcon = badge.Icon;
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 ${isWinner ? "bg-emerald-50/30" : ""}`}
                      >
                        <div className="space-y-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${badge.cls}`}
                          >
                            <StatusIcon className="h-3 w-3" />
                            {badge.label}
                          </span>
                          <div className="text-xs font-semibold text-[#111526]">
                            {audit.preCopyChecks.humanVsBot.headline}
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Row 3: Selected Delay Modeled Fill Drag (Median) */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    {selectedDelayLabel} Modeled Fill Drag (Median)
                  </td>
                  {ranking.entries.map((entry) => {
                    const audit = auditByAddress.get(entry.walletAddress)!;
                    const activePreset = audit.latencyPresets.find(
                      (p) => p.delaySec === selectedDelaySec
                    );
                    const activeCount =
                      activePreset?.modeledCount ?? entry.uniqueMeasuredTxCount;
                    const minRequiredSample =
                      entry.uniqueMeasuredTxCount > 0
                        ? Math.ceil(entry.uniqueMeasuredTxCount * 0.6)
                        : 1;
                    const horizonShrunk =
                      entry.uniqueMeasuredTxCount > 0 &&
                      activeCount < entry.uniqueMeasuredTxCount;
                    const sideStats = resolvePresetSideStats(audit, selectedDelaySec);
                    const poolFlow = derivePoolFlowSummary(audit);
                    const capacity = evaluateCopySizeCapacity(
                      copySizeUsd,
                      poolFlow.medianCandleVolumeUsd,
                      poolFlow.sampleCount
                    );
                    const isLowest =
                      minMeasuredDragBps !== null &&
                      entry.eligibleWinner &&
                      activeCount >= minRequiredSample &&
                      entry.selectedDelayDragBps === minMeasuredDragBps;
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    const meanDiffers =
                      entry.selectedDelayMeanDragBps !== null &&
                      entry.selectedDelayMeanDragBps !== undefined &&
                      entry.selectedDelayDragBps !== null &&
                      entry.selectedDelayMeanDragBps !== entry.selectedDelayDragBps;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 ${isWinner ? "bg-emerald-50/30" : ""}`}
                      >
                        {entry.selectedDelayDragPct !== null ? (
                          <div className="space-y-1">
                            <div
                              className={`font-extrabold ${
                                isLowest && entry.eligibleWinner
                                  ? "text-emerald-700"
                                  : "text-rose-600"
                              }`}
                            >
                              -{entry.selectedDelayDragPct.toFixed(2)}%
                              {isLowest && entry.eligibleWinner ? (
                                <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                  Lowest
                                </span>
                              ) : null}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {formatDragDollarCost(
                                copySizeUsd,
                                entry.selectedDelayDragBps
                              )}{" "}
                              / ${copySizeUsd.toLocaleString("en-US")}
                              {meanDiffers
                                ? ` · mean -${(entry.selectedDelayMeanDragBps! / 100).toFixed(2)}%`
                                : ""}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500">
                              n={activeCount}/{entry.uniqueRecentTxCount} at {selectedDelayLabel}
                              {horizonShrunk ? (
                                <span className="ml-1 font-semibold text-amber-700">
                                  (subset of {entry.uniqueMeasuredTxCount} measured)
                                </span>
                              ) : null}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500">
                              {sideStats.buyMedianDragPct !== null ? (
                                <span>
                                  Buy -{sideStats.buyMedianDragPct.toFixed(2)}% ({sideStats.buyModeledCount})
                                </span>
                              ) : (
                                <span
                                  className={
                                    sideStats.sellModeledCount > 0
                                      ? "font-semibold text-amber-700"
                                      : "text-slate-400"
                                  }
                                >
                                  No buys
                                </span>
                              )}
                              {" · "}
                              {sideStats.sellMedianDragPct !== null ? (
                                <span>
                                  Sell -{sideStats.sellMedianDragPct.toFixed(2)}% ({sideStats.sellModeledCount})
                                </span>
                              ) : (
                                <span
                                  className={
                                    sideStats.buyModeledCount > 0
                                      ? "font-semibold text-amber-700"
                                      : "text-slate-400"
                                  }
                                >
                                  No sells
                                </span>
                              )}
                            </div>
                            {capacity.status === "exceeds" ? (
                              <div
                                className="inline-flex rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700"
                                title={capacity.headline}
                              >
                                {capacity.medianCandleVolumeUsd === 0
                                  ? "1m vol: $0/min · 0 external flow"
                                  : `1m vol ${formatCompactUsd(capacity.medianCandleVolumeUsd)}/min · High participation: ${formatParticipationShare(capacity.shareOf1mVolPct)}`}
                              </div>
                            ) : capacity.status === "tight" ? (
                              <div
                                className="inline-flex rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                                title={capacity.headline}
                              >
                                1m vol {formatCompactUsd(capacity.medianCandleVolumeUsd)}/min · ~{Math.round(capacity.shareOf1mVolPct ?? 0)}% of 1m
                              </div>
                            ) : capacity.status === "ok" ? (
                              <div className="font-mono text-[10px] text-slate-400">
                                1m vol (ex-wallet): {formatCompactUsd(capacity.medianCandleVolumeUsd)}/min
                              </div>
                            ) : (
                              <div className="font-mono text-[10px] text-slate-400">
                                1m vol: N/A
                              </div>
                            )}
                            {(() => {
                              const safeSz = estimateSafeCopySizeUsd(
                                poolFlow.medianCandleVolumeUsd
                              );
                              if (safeSz !== null) {
                                return (
                                  <div className="font-mono text-[10px] text-slate-500">
                                    Max order (&lt;=10% 1m):{" "}
                                    <strong className="text-[#111526]">
                                      {formatSafeSizeApprox(safeSz)}
                                    </strong>
                                  </div>
                                );
                              }
                              return null;
                            })()}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No 1m candle</span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 4: Worst Single-Trade Hit */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Worst Single-Trade Hit ({selectedDelayLabel})
                  </td>
                  {ranking.entries.map((entry) => {
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 ${isWinner ? "bg-emerald-50/30" : ""}`}
                      >
                        {entry.worstTradeDragBps !== null ? (
                          <div>
                            <div className="font-bold text-rose-600">
                              -{(entry.worstTradeDragBps / 100).toFixed(2)}%
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {formatTicker(entry.worstTradeSymbol, "Swap")} (
                              {formatDragDollarCost(
                                copySizeUsd,
                                entry.worstTradeDragBps
                              )}
                              )
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No 1m candle</span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 5: 1m OHLCV Fill Coverage (Active Horizon) */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    1m OHLCV Fill Coverage ({selectedDelayLabel})
                  </td>
                  {ranking.entries.map((entry) => {
                    const audit = auditByAddress.get(entry.walletAddress)!;
                    const activePreset = audit.latencyPresets.find(
                      (p) => p.delaySec === selectedDelaySec
                    );
                    const horizonModeled = activePreset?.modeledCount ?? 0;
                    const hasResolutionMeta =
                      typeof activePreset?.exactCandleCount === "number" &&
                      typeof activePreset?.carryForwardCount === "number";
                    const exactCount = hasResolutionMeta
                      ? activePreset!.exactCandleCount!
                      : null;
                    const carryCount = hasResolutionMeta
                      ? activePreset!.carryForwardCount!
                      : null;
                    const horizonPct =
                      entry.uniqueRecentTxCount > 0
                        ? Math.round(
                            (horizonModeled / entry.uniqueRecentTxCount) * 100
                          )
                        : 0;
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    const isFullExact =
                      !audit.coverage.degraded &&
                      entry.uniqueRecentTxCount > 0 &&
                      horizonModeled === entry.uniqueRecentTxCount &&
                      hasResolutionMeta &&
                      exactCount === horizonModeled &&
                      carryCount === 0;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 ${isWinner ? "bg-emerald-50/30" : ""}`}
                      >
                        <div className="font-mono text-xs font-bold text-[#111526]">
                          {horizonModeled} / {entry.uniqueRecentTxCount} txs ({horizonPct}%)
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                          {hasResolutionMeta
                            ? `${exactCount} exact · ${carryCount} carry-fwd`
                            : "Resolution unavailable"}
                          {horizonModeled !== entry.uniqueMeasuredTxCount
                            ? ` · wallet ${entry.uniqueMeasuredTxCount}/${entry.uniqueRecentTxCount}`
                            : ""}
                        </div>
                        {audit.coverage.degraded ? (
                          <span className="inline-block mt-0.5 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            Degraded
                          </span>
                        ) : horizonModeled === 0 ? (
                          <span className="inline-block mt-0.5 rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            Unavailable ({selectedDelayLabel})
                          </span>
                        ) : horizonModeled < entry.uniqueRecentTxCount ? (
                          <span className="inline-block mt-0.5 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            Partial ({horizonModeled}/{entry.uniqueRecentTxCount})
                          </span>
                        ) : !hasResolutionMeta ? (
                          <span className="inline-block mt-0.5 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            Resolution Unverified
                          </span>
                        ) : (carryCount ?? 0) > 0 || exactCount !== horizonModeled ? (
                          <span className="inline-block mt-0.5 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            Carry-Fwd ({exactCount} exact)
                          </span>
                        ) : isFullExact ? (
                          <span className="text-[11px] text-emerald-700 font-semibold">
                            Verified
                          </span>
                        ) : (
                          <span className="inline-block mt-0.5 rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            No Recent Swaps
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 6: Recent Sample & Mix */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Recent Sample &amp; Mix
                  </td>
                  {ranking.entries.map((entry) => {
                    const mix = sampleMixByAddress.get(entry.walletAddress) ?? {
                      buy: 0,
                      sell: 0,
                      distinct: 0,
                      latestTs: null,
                    };
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 text-xs ${isWinner ? "bg-emerald-50/30" : ""}`}
                      >
                        <div className="font-mono font-bold text-[#111526]">
                          {mix.buy}B / {mix.sell}S · {mix.distinct} tok
                          {mix.buy > 0 && mix.sell === 0 ? (
                            <span className="ml-1.5 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 font-sans text-[10px] font-bold text-amber-800">
                              Buy-only
                            </span>
                          ) : mix.sell > 0 && mix.buy === 0 ? (
                            <span className="ml-1.5 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 font-sans text-[10px] font-bold text-amber-800">
                              Sell-only
                            </span>
                          ) : null}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {mix.latestTs
                            ? `Last: ${mix.latestTs.replace("T", " ").slice(0, 16)} UTC`
                            : "No recent swap timestamp"}
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Row 7: Lifetime Realized PnL */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Lifetime Realized PnL
                  </td>
                  {ranking.entries.map((entry) => {
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 font-extrabold ${
                          (entry.realizedPnlUsd ?? 0) >= 0
                            ? "text-emerald-700"
                            : "text-rose-700"
                        } ${isWinner ? "bg-emerald-50/30" : ""}`}
                      >
                        {formatCompactUsd(entry.realizedPnlUsd, true)}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 7: Ex-Top1 PnL & Concentration */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Ex-Top1 PnL &amp; Concentration
                  </td>
                  {ranking.entries.map((entry) => {
                    const audit = auditByAddress.get(entry.walletAddress)!;
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 ${isWinner ? "bg-emerald-50/30" : ""}`}
                      >
                        <div className="font-bold text-[#111526]">
                          {formatCompactUsd(entry.exTop1PnlUsd, true)}
                        </div>
                        {audit.exTop1.isOneHitWonder ? (
                          <span className="inline-block mt-0.5 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            1-Hit Wonder ({audit.exTop1.topTokenSharePct?.toFixed(0) ?? ">70"}%{" "}
                            {formatTicker(audit.exTop1.topTokenSymbol)})
                          </span>
                        ) : (
                          <span className="text-[11px] text-emerald-700 font-semibold">
                            Diversified ({audit.exTop1.profitableTokenCount} winners)
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 8: Win Rate (Top 30) */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Win Rate (Top 30)
                  </td>
                  {ranking.entries.map((entry) => {
                    const audit = auditByAddress.get(entry.walletAddress)!;
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 font-semibold text-[#111526] ${
                          isWinner ? "bg-emerald-50/30" : ""
                        }`}
                      >
                        {audit.lifetime.winRatePct !== null
                          ? `${audit.lifetime.winRatePct}% (${audit.lifetime.closedTokenCount} tokens)`
                          : "N/A"}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 9: Cadence & Burst Check */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Cadence &amp; Burst Check
                  </td>
                  {ranking.entries.map((entry) => {
                    const audit = auditByAddress.get(entry.walletAddress)!;
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    const rawHeadline = audit.preCopyChecks.cadenceAndFunding.headline;
                    const displayHeadline =
                      audit.transfers.inboundFundedSymbols.length > 0 &&
                      rawHeadline.startsWith("Inbound transfers matched sold tokens (")
                        ? `Inbound transfers matched sold tokens (${audit.transfers.inboundFundedSymbols.slice(0, 3).join(", ")})`
                        : rawHeadline;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 text-xs font-medium text-slate-700 ${
                          isWinner ? "bg-emerald-50/30" : ""
                        }`}
                      >
                        {displayHeadline}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 10: Inbound Transfer Dump Check */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Inbound Transfer Dump Check
                  </td>
                  {ranking.entries.map((entry) => {
                    const audit = auditByAddress.get(entry.walletAddress)!;
                    const funded = audit.transfers.inboundFundedSymbols;
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 text-xs ${
                          isWinner ? "bg-emerald-50/30" : ""
                        }`}
                      >
                        {audit.coverage.transfers !== "ok" ? (
                          <span className="text-slate-400">Unavailable</span>
                        ) : funded.length > 0 ? (
                          <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 font-bold text-amber-800">
                            WARN: {funded.slice(0, 3).join(", ")}
                            {funded.length > 3 ? ` +${funded.length - 3}` : ""}
                          </span>
                        ) : (
                          <span className="font-semibold text-emerald-700">
                            Clean (0 matches)
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 11: Current Holdings */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Current Holdings
                  </td>
                  {ranking.entries.map((entry) => {
                    const audit = auditByAddress.get(entry.walletAddress)!;
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3 px-4 ${isWinner ? "bg-emerald-50/30" : ""}`}
                      >
                        <div className="font-bold text-[#111526]">
                          {formatCompactUsd(audit.portfolio.totalValueUsd)}
                        </div>
                        {audit.portfolio.thinLiquidityCount >= 2 ? (
                          <span className="text-[11px] font-semibold text-amber-700">
                            {audit.portfolio.thinLiquidityCount} low-LP (&lt;$10K)
                          </span>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 12: Quick Actions */}
                <tr>
                  <td className="sticky left-0 z-10 bg-white py-3.5 pl-3 sm:pl-6 pr-2 sm:pr-3 font-bold text-slate-600 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                    Quick Actions
                  </td>
                  {ranking.entries.map((entry) => {
                    const gmgnUrl = buildGmgnWalletUrl(entry.walletAddress);
                    const solscanUrl = buildSolscanAccountUrl(entry.walletAddress);
                    const isWinner = ranking.winnerAddress === entry.walletAddress;
                    return (
                      <td
                        key={entry.walletAddress}
                        className={`py-3.5 px-4 ${isWinner ? "bg-emerald-50/30" : ""}`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onInspectWallet(entry.walletAddress, {
                                preferSnapshot: isShowingSnapshot || demoMode,
                                copySizeUsd,
                                delaySec: selectedDelaySec,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#EEF0FF] border border-[#C7CEFF] px-3 py-1.5 text-xs font-semibold text-[#4F5BFF] hover:bg-[#4F5BFF] hover:text-white transition"
                          >
                            Inspect Full Wallet <ArrowRight className="h-3 w-3" />
                          </button>
                          {gmgnUrl ? (
                            <a
                              href={gmgnUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:border-[#4F5BFF] hover:text-[#4F5BFF]"
                            >
                              GMGN
                            </a>
                          ) : null}
                          {solscanUrl ? (
                            <a
                              href={solscanUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:border-[#4F5BFF] hover:text-[#4F5BFF]"
                            >
                              Solscan
                            </a>
                          ) : null}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
