"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flame,
  Layers,
  LayoutGrid,
  Loader2,
  Menu,
  PanelLeft,
  Plus,
  Radar,
  Scale,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { ApiXrayTrace } from "@/lib/coingecko-types";
import {
  type LatencyPresetSeconds,
  type SearchTokenItem,
  type TokenAuditResult,
  type WalletAuditResult,
  derivePoolFlowSummary,
  estimateSafeCopySizeUsd,
  evaluateCopySizeCapacity,
  formatCompactUsd,
  formatTicker,
  isBase58String,
  isValidSolDomain,
  parseCompareAddressesParam,
  sanitizeImageUrl,
  summarizePoolFlowBuckets,
  summarizeUniqueTradeReplays,
} from "@/lib/forensics";
import type { RealityIndexSummary } from "@/lib/reality-index";
import type { TrendingPoolToken } from "@/app/api/trending/route";
import { ApiXrayDrawer } from "./ApiXrayDrawer";
import { CleanWalletsView } from "./CleanWalletsView";
import { CompareWalletsView } from "./CompareWalletsView";
import { OverviewCommercialSections } from "./OverviewCommercialSections";
import { ParallaxLogo } from "./ParallaxLogo";
import { RealityIndexView } from "./RealityIndexView";
import { TokenAuditView } from "./TokenAuditView";
import { WalletAuditView } from "./WalletAuditView";
import { WalletConnectButton } from "./WalletConnectButton";
import type { DetectedSolanaWallet } from "@/lib/wallet-connect";

const FEATURED_STONK_TOKEN = "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx";
const FEATURED_LIVE_EQUITY_TOKEN = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
const FEATURED_DEMO_EQUITY_TOKEN = "Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8";
const FEATURED_HUMAN_WALLET = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
const FEATURED_HUMAN_TOP10_WALLET = "3WxibuvNHxSfMY5mBXfzqmbA3svtKpWBUtCqan33PxJS";
const FEATURED_RELAYER_WALLET = "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51";
const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/i;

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

interface ParallaxAppProps {
  initialIndex: RealityIndexSummary;
  initialServerMode: "live" | "demo";
  initialTokenAudit?: { audit: TokenAuditResult; xray: ApiXrayTrace[] } | null;
  initialCompareSnapshots?: Record<
    string,
    { audit: WalletAuditResult; xray: ApiXrayTrace[] }
  >;
  initialCompareSnapshotAt?: string | null;
  initialWalletOverride?: string;
}

type ActiveTab = "overview" | "token" | "wallet" | "compare" | "watchlist" | "log";

export function ParallaxApp({
  initialIndex,
  initialServerMode,
  initialTokenAudit,
  initialCompareSnapshots,
  initialCompareSnapshotAt,
  initialWalletOverride,
}: ParallaxAppProps) {
  const searchParams = useSearchParams();

  const initialCompareRaw = searchParams.get("compare");
  const initialCompareAddrs = useMemo(
    () => parseCompareAddressesParam(initialCompareRaw),
    [initialCompareRaw]
  );
  const initialWallet =
    initialWalletOverride?.trim() || searchParams.get("wallet")?.trim() || "";
  const initialSourceParam = searchParams.get("source")?.trim() || "";
  const initialTabParam = searchParams.get("tab")?.trim() || "";
  const initialToken = searchParams.get("token")?.trim() || "";
  const initialTokenSnap =
    initialSourceParam === "snapshot" &&
    initialToken &&
    initialTokenAudit?.audit.tokenAddress === initialToken
      ? initialTokenAudit
      : null;
  const initialWalletSnap =
    initialSourceParam === "snapshot" &&
    initialWallet &&
    initialCompareSnapshots?.[initialWallet]
      ? initialCompareSnapshots[initialWallet]
      : null;
  const initialCompareSnapMatches = Boolean(
    initialSourceParam === "snapshot" &&
      initialCompareAddrs.length >= 2 &&
      initialCompareSnapshots &&
      initialCompareAddrs.every((a) => Boolean(initialCompareSnapshots[a]))
  );
  const hasUrlTarget = Boolean(
    initialCompareAddrs.length > 0 || initialWallet || initialToken
  );
  const initialAuditKind: "token" | "wallet" = initialWallet
    ? "wallet"
    : "token";
  const initialTargetAddress =
    initialWallet || initialToken || FEATURED_STONK_TOKEN;
  const defaultShowdownAddrs = useMemo(
    () => [
      FEATURED_HUMAN_TOP10_WALLET,
      FEATURED_HUMAN_WALLET,
      FEATURED_RELAYER_WALLET,
    ],
    []
  );
  const initialCompareToLoad =
    initialCompareAddrs.length > 0 ? initialCompareAddrs : [];

  const [tab, setTab] = useState<ActiveTab>(
    initialCompareAddrs.length > 0
      ? "compare"
      : initialWallet
        ? "wallet"
        : initialToken
          ? "token"
          : initialTabParam === "watchlist" ||
              initialTabParam === "log" ||
              initialTabParam === "compare"
            ? initialTabParam
            : "overview"
  );
  const [inputAddress, setInputAddress] = useState<string>(
    initialWallet || initialToken || ""
  );
  const [tokenAudit, setTokenAudit] = useState<TokenAuditResult | null>(
    initialTokenAudit ? initialTokenAudit.audit : null
  );
  const [walletAudit, setWalletAudit] = useState<WalletAuditResult | null>(
    initialWalletSnap ? initialWalletSnap.audit : null
  );
  const [tokenIsSnapshot, setTokenIsSnapshot] = useState(
    Boolean(initialTokenAudit)
  );
  const [walletIsSnapshot, setWalletIsSnapshot] = useState(
    Boolean(initialWalletSnap)
  );
  const [compareIsSnapshot, setCompareIsSnapshot] = useState(
    initialCompareSnapMatches
  );
  const [trending, setTrending] = useState<TrendingPoolToken[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(false);
  const [trendingError, setTrendingError] = useState<string | null>(null);
  const watchlistExportCount = useMemo(() => {
    return initialIndex.cleanHumanWallets.filter((w) => {
      if (w.isTrumpOnly) return false;
      const sellHeavy10x =
        (w.totalBuyCount === 0 && w.totalSellCount > 0) ||
        (w.totalBuyCount > 0 && w.totalSellCount / w.totalBuyCount >= 10);
      if (sellHeavy10x) return false;
      const storedScore = initialCompareSnapshots?.[w.address]?.audit?.copyabilityScore;
      if (typeof storedScore === "number" && storedScore < 70) return false;
      return true;
    }).length;
  }, [initialCompareSnapshots, initialIndex.cleanHumanWallets]);
  const [xrayTraces, setXrayTraces] = useState<ApiXrayTrace[]>(
    initialWalletSnap
      ? initialWalletSnap.xray
      : initialCompareSnapMatches && initialCompareSnapshots
        ? initialCompareAddrs.flatMap(
            (addr) => initialCompareSnapshots[addr]?.xray ?? []
          )
        : initialWallet || initialCompareAddrs.length > 0
          ? []
          : initialToken && initialTokenAudit
            ? initialTokenAudit.xray
            : []
  );
  const [xrayOpen, setXrayOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sampleDetailsOpen, setSampleDetailsOpen] = useState(false);
  const [demoMode, setDemoMode] = useState(initialServerMode === "demo");
  const [loading, setLoading] = useState(
    initialWalletSnap || initialTokenSnap
      ? false
      : initialWallet || initialToken
        ? true
        : false
  );
  const [error, setError] = useState<string | null>(null);
  const [compareQueue, setCompareQueue] = useState<string[]>(() =>
    initialCompareToLoad.filter((a) => isBase58String(a, 32, 44))
  );
  const [compareRequested, setCompareRequested] =
    useState<string[]>(initialCompareToLoad);
  const [comparePreferSnapshot, setComparePreferSnapshot] = useState<boolean>(
    Boolean(initialCompareAddrs.length > 0 && initialSourceParam === "snapshot")
  );
  const [compareRunNonce, setCompareRunNonce] = useState<number>(
    initialCompareToLoad.length > 0 ? 1 : 0
  );
  const [walletInitialCopySizeUsd, setWalletInitialCopySizeUsd] = useState<
    number | undefined
  >(undefined);
  const [walletInitialDelaySec, setWalletInitialDelaySec] = useState<
    LatencyPresetSeconds | undefined
  >(undefined);
  const [walletOpenNonce, setWalletOpenNonce] = useState<number>(0);
  const [connectedAddress, setConnectedAddress] = useState<string | null>(null);
  const [connectedWalletName, setConnectedWalletName] = useState<string | null>(
    null
  );
  const connectedWalletRef = useRef<DetectedSolanaWallet | null>(null);
  const walletSubCleanupRef = useRef<(() => void) | null>(null);
  const [searchResults, setSearchResults] = useState<SearchTokenItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchQueryDone, setSearchQueryDone] = useState("");
  const [searchHint, setSearchHint] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [resolvedDomainsByAddress, setResolvedDomainsByAddress] = useState<
    Record<string, string>
  >({});
  const [resolvedAtByAddress, setResolvedAtByAddress] = useState<
    Record<string, string>
  >({});

  const activeAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const trendingStripRef = useRef<HTMLDivElement | null>(null);
  const tabBtnRefs = useRef<Partial<Record<ActiveTab, HTMLButtonElement | null>>>({});
  const mountedRef = useRef(false);
  const tokenXrayRef = useRef<ApiXrayTrace[]>(
    initialTokenAudit ? initialTokenAudit.xray : []
  );
  const walletXrayRef = useRef<ApiXrayTrace[]>(
    initialWalletSnap ? initialWalletSnap.xray : []
  );
  const walletCacheRef = useRef(
    new Map<string, { audit: WalletAuditResult; xray: ApiXrayTrace[] }>()
  );
  const tokenCacheRef = useRef(
    new Map<
      string,
      { audit: TokenAuditResult; xray: ApiXrayTrace[]; isSnapshot: boolean }
    >(
      initialTokenAudit
        ? [
            [
              initialTokenAudit.audit.tokenAddress,
              {
                audit: initialTokenAudit.audit,
                xray: initialTokenAudit.xray,
                isSnapshot: true,
              },
            ],
          ]
        : []
    )
  );

  const getCachedWallet = useCallback(
    (address: string) => walletCacheRef.current.get(address),
    []
  );

  const cacheWalletResult = useCallback(
    (
      address: string,
      data: { audit: WalletAuditResult; xray: ApiXrayTrace[] }
    ) => {
      if (data.audit.coverage.degraded || data.audit.copyabilityScore === null) {
        return;
      }
      walletCacheRef.current.set(address, data);
    },
    []
  );

  const demoWalletAddresses = useMemo(() => {
    const set = new Set<string>();
    for (const w of initialIndex.cleanHumanWallets) {
      if (w.hasDemoReplay) set.add(w.address);
    }
    set.add(FEATURED_HUMAN_WALLET);
    set.add(FEATURED_RELAYER_WALLET);
    return set;
  }, [initialIndex.cleanHumanWallets]);

  const syncUrlQuery = useCallback(
    (
      kind: "token" | "wallet" | "compare" | "tab" | null,
      value?: string,
      opts?: { sourceSnapshot?: boolean; replace?: boolean }
    ) => {
      if (typeof window === "undefined") return;
      const currentPath = `${window.location.pathname}${window.location.search}`;
      const url = new URL(window.location.href);
      if (url.pathname.startsWith("/w/")) {
        if (kind === "wallet" && value) {
          const qs = opts?.sourceSnapshot ? "?source=snapshot" : "";
          const targetPath = `/w/${encodeURIComponent(value)}${qs}`;
          if (opts?.replace || targetPath === currentPath) {
            window.history.replaceState(null, "", targetPath);
          } else {
            window.history.pushState(null, "", targetPath);
          }
          return;
        }
        url.pathname = "/";
      }
      url.searchParams.delete("token");
      url.searchParams.delete("wallet");
      url.searchParams.delete("compare");
      url.searchParams.delete("tab");
      url.searchParams.delete("source");
      if (kind && value) {
        url.searchParams.set(kind, value);
        if (
          (kind === "wallet" || kind === "compare" || kind === "token") &&
          opts?.sourceSnapshot
        ) {
          url.searchParams.set("source", "snapshot");
        }
      }
      const nextPath = `${url.pathname}${url.search}`;
      if (opts?.replace || nextPath === currentPath) {
        window.history.replaceState(null, "", nextPath);
      } else {
        window.history.pushState(null, "", nextPath);
      }
    },
    []
  );

  const handleSyncCompareUrl = useCallback(
    (addrs: string[], opts?: { sourceSnapshot?: boolean }) => {
      if (addrs.length >= 2) {
        syncUrlQuery("compare", addrs.join(","), {
          replace: true,
          sourceSnapshot: Boolean(opts?.sourceSnapshot),
        });
      } else {
        syncUrlQuery("tab", "compare", { replace: true });
      }
    },
    [syncUrlQuery]
  );

  const handleUpdateXray = useCallback((traces: ApiXrayTrace[]) => {
    setXrayTraces(traces);
  }, []);

  const handleSyncQueue = useCallback((addrs: string[]) => {
    setCompareQueue(addrs.filter((a) => isBase58String(a, 32, 44)).slice(0, 3));
  }, []);

  const toggleCompareWallet = useCallback((address: string) => {
    setCompareQueue((prev) => {
      if (prev.includes(address)) {
        return prev.filter((item) => item !== address);
      }
      if (prev.length >= 3) {
        return prev;
      }
      return [...prev, address];
    });
  }, []);

  const openCompareWith = useCallback(
    (addresses: string[], options?: { preferSnapshot?: boolean }) => {
      activeAbortRef.current?.abort();
      setLoading(false);
      setError(null);
      setInputAddress("");
      setSearchOpen(false);
      setSearchHint(null);
      const clean = addresses.filter((a) => a.trim().length > 0).slice(0, 3);
      if (clean.length > 0) {
        setCompareQueue(clean);
      }
      const useSnapshot = Boolean(options?.preferSnapshot);
      setComparePreferSnapshot(useSnapshot);
      setCompareRequested(clean);
      setCompareRunNonce((n) => n + 1);
      setTab("compare");
      if (useSnapshot && initialCompareSnapshots) {
        setXrayTraces(
          clean.flatMap((addr) => initialCompareSnapshots[addr]?.xray ?? [])
        );
        if (clean.length >= 2) {
          syncUrlQuery("compare", clean.join(","), { sourceSnapshot: true });
        } else {
          syncUrlQuery("tab", "compare");
        }
        return;
      }
      if (clean.length >= 2) {
        syncUrlQuery("compare", clean.join(","));
      } else {
        syncUrlQuery("tab", "compare");
      }
    },
    [initialCompareSnapshots, syncUrlQuery]
  );

  const applyModeFromResponse = useCallback(
    (payload: { mode?: "live" | "demo"; demoMode?: boolean }) => {
      if (payload.mode === "demo" || payload.mode === "live") {
        setDemoMode(payload.mode === "demo");
      } else if (typeof payload.demoMode === "boolean") {
        setDemoMode(payload.demoMode);
      }
    },
    []
  );

  const executeAudit = useCallback(
    async (
      targetMode: "token" | "wallet",
      address: string,
      pushUrl = true,
      preferSnapshot = false,
      preserveInitialControls = false
    ) => {
      activeAbortRef.current?.abort();
      setError(null);
      setSearchOpen(false);
      setSearchHint(null);
      if (targetMode === "wallet" && !preserveInitialControls) {
        setWalletInitialCopySizeUsd(undefined);
        setWalletInitialDelaySec(undefined);
      }
      setTab(targetMode);
      setInputAddress(address);

      if (targetMode === "wallet") {
        const cached = walletCacheRef.current.get(address);
        if (cached) {
          setLoading(false);
          walletXrayRef.current = cached.xray;
          setWalletAudit(cached.audit);
          setWalletIsSnapshot(false);
          setXrayTraces(cached.xray);
          if (pushUrl) {
            syncUrlQuery("wallet", address);
          }
          return;
        }
      } else {
        const cachedToken = tokenCacheRef.current.get(address);
        if (cachedToken) {
          setLoading(false);
          tokenXrayRef.current = cachedToken.xray;
          setTokenAudit(cachedToken.audit);
          setTokenIsSnapshot(cachedToken.isSnapshot);
          setXrayTraces(cachedToken.xray);
          if (pushUrl) {
            syncUrlQuery("token", address, {
              sourceSnapshot: cachedToken.isSnapshot,
            });
          }
          return;
        }
      }

      const controller = new AbortController();
      activeAbortRef.current = controller;

      setLoading(true);
      setXrayTraces([]);
      if (targetMode === "token") {
        setTokenAudit(null);
        setTokenIsSnapshot(false);
      } else {
        setWalletAudit(null);
        setWalletIsSnapshot(false);
      }
      if (pushUrl) {
        syncUrlQuery(targetMode, address, {
          sourceSnapshot: targetMode === "token" && preferSnapshot,
        });
      }

      try {
        const endpoint =
          targetMode === "wallet"
            ? `/api/audit/wallet?address=${encodeURIComponent(address)}`
            : `/api/audit/token?address=${encodeURIComponent(address)}${preferSnapshot ? "&source=snapshot" : ""}`;
        const res = await fetch(endpoint, { signal: controller.signal });
        const json = (await res.json()) as {
          audit?: TokenAuditResult | WalletAuditResult;
          xray?: ApiXrayTrace[];
          mode?: "live" | "demo";
          demoMode?: boolean;
          error?: string;
        };
        if (controller.signal.aborted) return;
        applyModeFromResponse(json);
        if (!res.ok || !json.audit) {
          throw new Error(
            json.error ||
              `Failed to check Solana ${targetMode === "wallet" ? "wallet" : "token"}.`
          );
        }
        const nextXray = json.xray ?? [];
        if (targetMode === "wallet") {
          const wAudit = json.audit as WalletAuditResult;
          walletXrayRef.current = nextXray;
          if (!wAudit.coverage.degraded && wAudit.copyabilityScore !== null) {
            walletCacheRef.current.set(address, { audit: wAudit, xray: nextXray });
          }
          setWalletAudit(wAudit);
          setWalletIsSnapshot(Boolean(json.demoMode || json.mode === "demo"));
        } else {
          const tAudit = json.audit as TokenAuditResult;
          const tSnap = Boolean(json.demoMode || json.mode === "demo");
          tokenXrayRef.current = nextXray;
          if (!tAudit.degraded) {
            tokenCacheRef.current.set(address, {
              audit: tAudit,
              xray: nextXray,
              isSnapshot: tSnap,
            });
          }
          setTokenAudit(tAudit);
          setTokenIsSnapshot(tSnap);
        }
        setXrayTraces(nextXray);
      } catch (err) {
        if (controller.signal.aborted) return;
        setXrayTraces([]);
        setError(err instanceof Error ? err.message : "Failed to run check.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [applyModeFromResponse, syncUrlQuery]
  );

  const openWalletFromOverview = useCallback(
    (
      addr: string,
      opts?: {
        preferSnapshot?: boolean;
        copySizeUsd?: number;
        delaySec?: LatencyPresetSeconds;
      }
    ) => {
      setWalletInitialCopySizeUsd(opts?.copySizeUsd);
      setWalletInitialDelaySec(opts?.delaySec);
      setWalletOpenNonce((n) => n + 1);
      const snap = initialCompareSnapshots?.[addr];
      if (opts?.preferSnapshot && snap) {
        activeAbortRef.current?.abort();
        setLoading(false);
        setError(null);
        setMobileNavOpen(false);
        setInputAddress(addr);
        walletXrayRef.current = snap.xray;
        setWalletAudit(snap.audit);
        setWalletIsSnapshot(true);
        setXrayTraces(snap.xray);
        setTab("wallet");
        syncUrlQuery("wallet", addr, { sourceSnapshot: true });
        return;
      }
      const cached = walletCacheRef.current.get(addr);
      if (cached) {
        activeAbortRef.current?.abort();
        setLoading(false);
        setError(null);
        setMobileNavOpen(false);
        setInputAddress(addr);
        walletXrayRef.current = cached.xray;
        setWalletAudit(cached.audit);
        setWalletIsSnapshot(false);
        setXrayTraces(cached.xray);
        setTab("wallet");
        syncUrlQuery("wallet", addr);
        return;
      }
      if (snap) {
        activeAbortRef.current?.abort();
        setLoading(false);
        setError(null);
        setMobileNavOpen(false);
        setInputAddress(addr);
        walletXrayRef.current = snap.xray;
        setWalletAudit(snap.audit);
        setWalletIsSnapshot(true);
        setXrayTraces(snap.xray);
        setTab("wallet");
        syncUrlQuery("wallet", addr, { sourceSnapshot: true });
        return;
      }
      setMobileNavOpen(false);
      void executeAudit("wallet", addr, true, false, true);
    },
    [executeAudit, initialCompareSnapshots, syncUrlQuery]
  );

  const overviewStats = useMemo(() => {
    const memes = initialIndex.tokens.filter((t) => t.cohort === "memecoin");
    const pcts = memes.map((t) => t.uncopyablePct).sort((a, b) => a - b);
    const mid = Math.floor(pcts.length / 2);
    const medianPoolPct =
      pcts.length === 0
        ? 0
        : pcts.length % 2 === 1
          ? pcts[mid]
          : Math.round(((pcts[mid - 1] + pcts[mid]) / 2) * 10) / 10;
    const exTrump = memes.filter((t) => t.symbol !== "TRUMP");
    const exTrumpHeadline = exTrump.reduce((s, t) => s + t.headlinePnlUsd, 0);
    const exTrumpUncopyable = exTrump.reduce((s, t) => s + t.uncopyablePnlUsd, 0);
    const exTrumpPct =
      exTrumpHeadline > 0
        ? Math.round((exTrumpUncopyable / exTrumpHeadline) * 1000) / 10
        : 0;
    const majorsStableHeadline =
      initialIndex.cohorts.majors_equities_8.headlinePnlUsd;
    const allHeadline = initialIndex.cohorts.all_30.headlinePnlUsd;
    const majorsSharePct =
      allHeadline > 0
        ? Math.round((majorsStableHeadline / allHeadline) * 1000) / 10
        : 0;

    return {
      memesCount: memes.length,
      memesUncopyablePnlPct: initialIndex.cohorts.memes_17.uncopyablePnlPct,
      memesUncopyableSlotPct: initialIndex.cohorts.memes_17.uncopyableSlotPct,
      memesMedianPoolPct: medianPoolPct,
      exTrumpPct,
      majorsSharePct,
    };
  }, [initialIndex]);

  const switchTab = useCallback(
    (nextTab: ActiveTab) => {
      if (nextTab === "overview") {
        activeAbortRef.current?.abort();
        setLoading(false);
        setError(null);
        setInputAddress("");
        setSearchOpen(false);
        setSearchHint(null);
        syncUrlQuery(null);
        setTab("overview");
        return;
      }
      if (nextTab === "watchlist" || nextTab === "log") {
        activeAbortRef.current?.abort();
        setLoading(false);
        setError(null);
        syncUrlQuery("tab", nextTab);
        setTab(nextTab);
        return;
      }
      if (nextTab === "compare") {
        const canUseSnapshot =
          Boolean(initialCompareSnapshots) &&
          compareQueue.length >= 2 &&
          compareQueue.every(
            (a) =>
              Boolean(initialCompareSnapshots?.[a]) &&
              !walletCacheRef.current.has(a)
          );
        openCompareWith(compareQueue, { preferSnapshot: canUseSnapshot });
        return;
      }
      activeAbortRef.current?.abort();
      setLoading(false);
      setError(null);
      if (nextTab === "token") {
        setTab("token");
        if (!tokenAudit) {
          if (initialTokenAudit?.audit.tokenAddress === FEATURED_STONK_TOKEN) {
            tokenXrayRef.current = initialTokenAudit.xray;
            setTokenAudit(initialTokenAudit.audit);
            setTokenIsSnapshot(true);
            setXrayTraces(initialTokenAudit.xray);
            syncUrlQuery("token", FEATURED_STONK_TOKEN, {
              sourceSnapshot: true,
            });
          } else {
            void executeAudit("token", FEATURED_STONK_TOKEN, true, true);
          }
        } else {
          setXrayTraces(tokenXrayRef.current);
          syncUrlQuery("token", tokenAudit.tokenAddress, {
            sourceSnapshot: tokenIsSnapshot,
          });
        }
        return;
      }
      setTab("wallet");
      if (!walletAudit) {
        const defaultSnap =
          initialCompareSnapshots?.[FEATURED_HUMAN_TOP10_WALLET] ??
          initialCompareSnapshots?.[FEATURED_HUMAN_WALLET] ??
          null;
        if (defaultSnap) {
          walletXrayRef.current = defaultSnap.xray;
          setWalletAudit(defaultSnap.audit);
          setWalletIsSnapshot(true);
          setXrayTraces(defaultSnap.xray);
          syncUrlQuery("wallet", defaultSnap.audit.walletAddress, {
            sourceSnapshot: true,
          });
        } else {
          void executeAudit("wallet", FEATURED_HUMAN_WALLET);
        }
      } else {
        setXrayTraces(walletXrayRef.current);
        syncUrlQuery("wallet", walletAudit.walletAddress, {
          sourceSnapshot: walletIsSnapshot,
        });
      }
    },
    [
      compareQueue,
      executeAudit,
      initialCompareSnapshots,
      initialTokenAudit,
      openCompareWith,
      syncUrlQuery,
      tokenAudit,
      walletAudit,
      walletIsSnapshot,
    ]
  );

  useEffect(() => {
    const el = tabBtnRefs.current[tab];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [tab]);

  // Sync live vs demo mode on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/health");
        if (!active || !res.ok) return;
        const json = (await res.json()) as { mode?: "live" | "demo" };
        if (active && (json.mode === "live" || json.mode === "demo")) {
          setDemoMode(json.mode === "demo");
        }
      } catch {
        // Ignore network error
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Manual on-demand loader for Live Trending Solana strip on Token Top 20 (May P2: 0 auto CG calls on tab open)
  const loadLiveTrending = useCallback(async () => {
    if (trendingLoading) return;
    setTrendingLoading(true);
    setTrendingError(null);
    try {
      const trendRes = await fetch("/api/trending");
      const tJson = (await trendRes.json().catch(() => null)) as {
        items?: TrendingPoolToken[];
        error?: string;
      } | null;
      if (!trendRes.ok || !Array.isArray(tJson?.items)) {
        throw new Error(
          tJson?.error || `Failed to load live trending pools (${trendRes.status}).`
        );
      }
      setTrending(tJson.items.slice(0, 8));
    } catch (err) {
      setTrendingError(
        err instanceof Error ? err.message : "Failed to load live trending pools."
      );
    } finally {
      setTrendingLoading(false);
    }
  }, [trendingLoading]);

  useEffect(() => {
    return () => {
      walletSubCleanupRef.current?.();
      walletSubCleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;

    if (
      !hasUrlTarget ||
      initialCompareAddrs.length > 0 ||
      initialWalletSnap ||
      initialTokenSnap
    ) {
      return;
    }

    let cancelled = false;
    let finished = false;
    let didResolveDomain = false;
    let urlKind = initialAuditKind;
    let urlTarget = initialTargetAddress;
    const controller = new AbortController();
    activeAbortRef.current = controller;

    (async () => {
      try {
        let resolvedKind = initialAuditKind;
        let resolvedTarget = initialTargetAddress;

        if (
          initialAuditKind === "wallet" &&
          isValidSolDomain(initialTargetAddress)
        ) {
          const resRes = await fetch(
            `/api/resolve?address=${encodeURIComponent(initialTargetAddress)}`,
            { signal: controller.signal }
          );
          let resJson: {
            address?: string;
            resolvedFromDomain?: string;
            resolvedAt?: string;
            kind?: "token" | "wallet";
            mode?: "live" | "demo";
            demoMode?: boolean;
            error?: string;
          } | null = null;
          try {
            resJson = (await resRes.json()) as {
              address?: string;
              resolvedFromDomain?: string;
              resolvedAt?: string;
              kind?: "token" | "wallet";
              mode?: "live" | "demo";
              demoMode?: boolean;
              error?: string;
            };
          } catch {
            resJson = null;
          }
          if (cancelled || controller.signal.aborted) return;
          if (resJson) applyModeFromResponse(resJson);
          if (
            !resRes.ok ||
            !resJson?.kind ||
            !resJson.address ||
            !isBase58String(resJson.address, 32, 44)
          ) {
            throw new Error(
              resJson?.error ||
                `Failed to resolve .sol domain (${resRes.status}).`
            );
          }
          resolvedKind = resJson.kind;
          resolvedTarget = resJson.address;
          urlKind = resolvedKind;
          urlTarget = resolvedTarget;
          didResolveDomain = true;
          if (resJson.resolvedFromDomain) {
            const domainLabel = resJson.resolvedFromDomain;
            setResolvedDomainsByAddress((prev) => ({
              ...prev,
              [resolvedTarget]: domainLabel,
            }));
          }
          if (resJson.resolvedAt) {
            const ts = resJson.resolvedAt;
            setResolvedAtByAddress((prev) => ({
              ...prev,
              [resolvedTarget]: ts,
            }));
          }
        }

        const endpoint =
          resolvedKind === "wallet"
            ? `/api/audit/wallet?address=${encodeURIComponent(resolvedTarget)}`
            : `/api/audit/token?address=${encodeURIComponent(resolvedTarget)}${initialSourceParam === "snapshot" ? "&source=snapshot" : ""}`;
        const res = await fetch(endpoint, { signal: controller.signal });
        let json: {
          audit?: TokenAuditResult | WalletAuditResult;
          xray?: ApiXrayTrace[];
          mode?: "live" | "demo";
          demoMode?: boolean;
          error?: string;
        } | null = null;
        try {
          json = (await res.json()) as {
            audit?: TokenAuditResult | WalletAuditResult;
            xray?: ApiXrayTrace[];
            mode?: "live" | "demo";
            demoMode?: boolean;
            error?: string;
          };
        } catch {
          json = null;
        }
        if (cancelled || controller.signal.aborted) return;
        if (json) applyModeFromResponse(json);
        if (!res.ok || !json?.audit) {
          throw new Error(
            json?.error || `Failed to load Solana check (${res.status}).`
          );
        }
        const nextXray = json.xray ?? [];
        if (resolvedKind === "wallet") {
          const wAudit = json.audit as WalletAuditResult;
          walletXrayRef.current = nextXray;
          if (!wAudit.coverage.degraded && wAudit.copyabilityScore !== null) {
            walletCacheRef.current.set(resolvedTarget, {
              audit: wAudit,
              xray: nextXray,
            });
          }
          setWalletAudit(wAudit);
          setWalletIsSnapshot(Boolean(json.demoMode || json.mode === "demo"));
        } else {
          const tAudit = json.audit as TokenAuditResult;
          const tSnap = Boolean(json.demoMode || json.mode === "demo");
          tokenXrayRef.current = nextXray;
          if (!tAudit.degraded) {
            tokenCacheRef.current.set(resolvedTarget, {
              audit: tAudit,
              xray: nextXray,
              isSnapshot: tSnap,
            });
          }
          setTokenAudit(tAudit);
          setTokenIsSnapshot(tSnap);
        }
        setXrayTraces(nextXray);
      } catch (err) {
        if (!cancelled && !controller.signal.aborted) {
          setXrayTraces([]);
          setError(err instanceof Error ? err.message : "Failed to run check.");
        }
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          finished = true;
          if (didResolveDomain) {
            syncUrlQuery(urlKind, urlTarget, { replace: true });
            setInputAddress(urlTarget);
          }
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (!finished) {
        mountedRef.current = false;
      }
    };
  }, [
    applyModeFromResponse,
    hasUrlTarget,
    initialAuditKind,
    initialCompareAddrs.length,
    initialTargetAddress,
      initialTokenAudit,
      initialTokenSnap,
      initialWalletSnap,
      syncUrlQuery,
    ]);

  useEffect(() => {
    function handlePopState() {
      activeAbortRef.current?.abort();
      setLoading(false);
      setError(null);
      setSearchOpen(false);
      setMobileNavOpen(false);

      const url = new URL(window.location.href);
      const sourceParam = url.searchParams.get("source")?.trim() || "";
      const pathWallet = url.pathname.startsWith("/w/")
        ? decodeURIComponent(url.pathname.slice(3).split("/")[0] || "").trim()
        : "";
      const walletParam =
        pathWallet || url.searchParams.get("wallet")?.trim() || "";
      const compareParam = url.searchParams.get("compare");
      const compareAddrs = parseCompareAddressesParam(compareParam);
      const tokenParam = url.searchParams.get("token")?.trim() || "";
      const tabParam = url.searchParams.get("tab")?.trim() || "";

      if (walletParam) {
        setInputAddress(walletParam);
        const snap = initialCompareSnapshots?.[walletParam];
        if (sourceParam === "snapshot" && snap) {
          walletXrayRef.current = snap.xray;
          setWalletAudit(snap.audit);
          setWalletIsSnapshot(true);
          setXrayTraces(snap.xray);
          setTab("wallet");
          return;
        }
        const cached = walletCacheRef.current.get(walletParam);
        if (cached) {
          walletXrayRef.current = cached.xray;
          setWalletAudit(cached.audit);
          setWalletIsSnapshot(false);
          setXrayTraces(cached.xray);
          setTab("wallet");
          return;
        }
        if (snap) {
          walletXrayRef.current = snap.xray;
          setWalletAudit(snap.audit);
          setWalletIsSnapshot(true);
          setXrayTraces(snap.xray);
          setTab("wallet");
          return;
        }
        void executeAudit("wallet", walletParam, false);
        return;
      }

      if (compareAddrs.length > 0) {
        const useSnap = sourceParam === "snapshot";
        setInputAddress("");
        setSearchHint(null);
        setCompareQueue(
          compareAddrs.filter((a) => isBase58String(a, 32, 44)).slice(0, 3)
        );
        setComparePreferSnapshot(useSnap);
        setCompareRequested(compareAddrs);
        setCompareRunNonce((n) => n + 1);
        setTab("compare");
        if (useSnap && initialCompareSnapshots) {
          setXrayTraces(
            compareAddrs.flatMap(
              (addr) => initialCompareSnapshots[addr]?.xray ?? []
            )
          );
        }
        return;
      }

      if (tokenParam) {
        setInputAddress(tokenParam);
        const snapTok =
          sourceParam === "snapshot" &&
          initialTokenAudit?.audit.tokenAddress === tokenParam
            ? initialTokenAudit
            : null;
        if (snapTok) {
          tokenXrayRef.current = snapTok.xray;
          setTokenAudit(snapTok.audit);
          setTokenIsSnapshot(true);
          setXrayTraces(snapTok.xray);
          setTab("token");
          return;
        }
        const cachedToken = tokenCacheRef.current.get(tokenParam);
        if (cachedToken) {
          tokenXrayRef.current = cachedToken.xray;
          setTokenAudit(cachedToken.audit);
          setTokenIsSnapshot(cachedToken.isSnapshot);
          setXrayTraces(cachedToken.xray);
          setTab("token");
          return;
        }
        void executeAudit(
          "token",
          tokenParam,
          false,
          sourceParam === "snapshot"
        );
        return;
      }

      if (
        tabParam === "watchlist" ||
        tabParam === "log" ||
        tabParam === "compare"
      ) {
        if (tabParam === "compare") {
          setInputAddress("");
          setSearchHint(null);
        }
        setTab(tabParam);
        return;
      }

      setInputAddress("");
      setSearchHint(null);
      setTab("overview");
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [executeAudit, initialCompareSnapshots]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    const trimmed = inputAddress.trim();
    const cleanQ = trimmed.replace(/^\$+/, "").trim();
    searchAbortRef.current?.abort();

    if (
      !cleanQ ||
      cleanQ.length < 2 ||
      isBase58String(trimmed, 32, 44) ||
      isValidSolDomain(trimmed) ||
      EVM_ADDRESS_RE.test(trimmed)
    ) {
      return;
    }

    const timer = setTimeout(() => {
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setSearchLoading(true);

      void (async () => {
        try {
          const res = await fetch(
            `/api/search?q=${encodeURIComponent(cleanQ)}`,
            { signal: controller.signal }
          );
          const json = (await res.json()) as {
            items?: SearchTokenItem[];
            mode?: "live" | "demo";
            demoMode?: boolean;
          };
          if (controller.signal.aborted) return;
          applyModeFromResponse(json);
          if (res.ok && Array.isArray(json.items)) {
            setSearchResults(json.items);
            setSearchQueryDone(cleanQ);
            setSearchOpen(true);
          }
        } catch {
          // Ignore aborted / transient search error
        } finally {
          if (!controller.signal.aborted) {
            setSearchLoading(false);
          }
        }
      })();
    }, 280);

    return () => {
      clearTimeout(timer);
      searchAbortRef.current?.abort();
    };
  }, [applyModeFromResponse, inputAddress]);

  async function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = inputAddress.trim();
    if (!trimmed) {
      return;
    }

    setSearchHint(null);

    if (EVM_ADDRESS_RE.test(trimmed)) {
      activeAbortRef.current?.abort();
      searchAbortRef.current?.abort();
      setSearchOpen(false);
      setSearchResults([]);
      setSearchQueryDone("");
      setXrayTraces([]);
      syncUrlQuery(null);
      setError(
        "This is an EVM (0x) address. Parallax audits Solana token mints & wallets only."
      );
      return;
    }

    const looksLikeSolanaAddr: boolean =
      isBase58String(trimmed, 32, 44) || isValidSolDomain(trimmed);

    if (!looksLikeSolanaAddr) {
      const cleanQ = trimmed.replace(/^\$+/, "").trim();
      if (!cleanQ) return;

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setSearchLoading(true);
      setError(null);
      try {
        let items = searchResults;
        if (searchQueryDone.toLowerCase() !== cleanQ.toLowerCase()) {
          const res = await fetch(
            `/api/search?q=${encodeURIComponent(cleanQ)}`,
            { signal: controller.signal }
          );
          const json = (await res.json()) as {
            items?: SearchTokenItem[];
            mode?: "live" | "demo";
            demoMode?: boolean;
            error?: string;
          };
          if (controller.signal.aborted) return;
          applyModeFromResponse(json);
          if (!res.ok) {
            throw new Error(json.error || "Failed to search Solana tokens.");
          }
          items = Array.isArray(json.items) ? json.items : [];
          setSearchResults(items);
          setSearchQueryDone(cleanQ);
        }

        if (items.length === 1 && Boolean(items[0].verifiedAssetLabel)) {
          setSearchOpen(false);
          await executeAudit("token", items[0].tokenAddress, true);
          return;
        }
        if (items.length >= 1) {
          setSearchOpen(true);
          setSearchHint(
            items.length === 1
              ? `1 unverified mint matched "${cleanQ}": verify LP, 24h volume & contract address below before running audit.`
              : `Multiple Solana mints matched "${cleanQ}": select the canonical mint with real LP & 24h volume below.`
          );
          return;
        }
        setSearchOpen(false);
        setXrayTraces([]);
        syncUrlQuery(null);
        setError(
          `No Solana token found on CoinGecko for '${trimmed}'. Parallax audits Solana tokens & wallets only.`
        );
      } catch (err) {
        if (!controller.signal.aborted) {
          setXrayTraces([]);
          syncUrlQuery(null);
          setError(
            err instanceof Error ? err.message : "Failed to search Solana tokens."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchLoading(false);
        }
      }
      return;
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setLoading(true);
    setError(null);
    setSearchOpen(false);
    setXrayTraces([]);
    try {
      const res = await fetch(
        `/api/resolve?address=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal }
      );
      let json: {
        address?: string;
        resolvedFromDomain?: string;
        resolvedAt?: string;
        kind?: "token" | "wallet";
        mode?: "live" | "demo";
        demoMode?: boolean;
        error?: string;
      } | null = null;
      try {
        json = (await res.json()) as {
          address?: string;
          resolvedFromDomain?: string;
          resolvedAt?: string;
          kind?: "token" | "wallet";
          mode?: "live" | "demo";
          demoMode?: boolean;
          error?: string;
        };
      } catch {
        json = null;
      }
      if (controller.signal.aborted) return;
      if (json) applyModeFromResponse(json);
      if (!res.ok || !json?.kind) {
        throw new Error(
          json?.error || `Invalid Solana address or domain (${res.status}).`
        );
      }
      const targetAddress = json.address || trimmed;
      if (!isBase58String(targetAddress, 32, 44)) {
        throw new Error("Resolved address is not a valid Solana Base58 address.");
      }
      if (json.resolvedFromDomain) {
        const domainLabel = json.resolvedFromDomain;
        setResolvedDomainsByAddress((prev) => ({
          ...prev,
          [targetAddress]: domainLabel,
        }));
      }
      if (json.resolvedAt) {
        const ts = json.resolvedAt;
        setResolvedAtByAddress((prev) => ({
          ...prev,
          [targetAddress]: ts,
        }));
      }
      await executeAudit(json.kind, targetAddress, true);
    } catch (err) {
      if (!controller.signal.aborted) {
        setXrayTraces([]);
        setError(
          err instanceof Error ? err.message : "Failed to resolve address."
        );
        setLoading(false);
      }
    }
  }

  const handleWalletConnected = useCallback(
    (address: string, walletName: string, wallet?: DetectedSolanaWallet) => {
      walletSubCleanupRef.current?.();
      walletSubCleanupRef.current = null;
      connectedWalletRef.current = wallet ?? null;
      setConnectedAddress(address);
      setConnectedWalletName(walletName);
      if (wallet?.subscribe) {
        walletSubCleanupRef.current = wallet.subscribe((nextAddr) => {
          if (!nextAddr) {
            setConnectedAddress(null);
            setConnectedWalletName(null);
          } else {
            setConnectedAddress(nextAddr);
          }
        });
      }
    },
    []
  );

  const handleWalletDisconnected = useCallback(() => {
    walletSubCleanupRef.current?.();
    walletSubCleanupRef.current = null;
    void connectedWalletRef.current?.disconnect().catch(() => {});
    connectedWalletRef.current = null;
    setConnectedAddress(null);
    setConnectedWalletName(null);
  }, []);

  const isShowingRecordedTrace =
    tab === "overview" ||
    tab === "watchlist" ||
    tab === "log" ||
    demoMode ||
    (tab === "wallet" && walletIsSnapshot) ||
    (tab === "token" && tokenIsSnapshot) ||
    (tab === "compare" && compareIsSnapshot);

  const apiTraceLabel =
    xrayTraces.length > 0
      ? isShowingRecordedTrace
        ? `API Trace (${xrayTraces.length} recorded)`
        : `API Trace (${xrayTraces.length})`
      : "API Trace";

  const handleInputChange = (nextVal: string) => {
    setInputAddress(nextVal);
    setSearchHint(null);
    const nextTrimmed = nextVal.trim();
    const nextClean = nextTrimmed.replace(/^\$+/, "").trim();
    if (
      !nextClean ||
      nextClean.length < 2 ||
      isBase58String(nextTrimmed, 32, 44) ||
      isValidSolDomain(nextTrimmed) ||
      EVM_ADDRESS_RE.test(nextTrimmed)
    ) {
      setSearchResults([]);
      setSearchQueryDone("");
      setSearchOpen(false);
      setSearchLoading(false);
    } else if (nextClean.toLowerCase() !== searchQueryDone.toLowerCase()) {
      setSearchResults([]);
      setSearchQueryDone("");
    }
  };

  const handleInputFocus = () => {
    const activeCleanQ = inputAddress.trim().replace(/^\$+/, "").trim();
    if (
      activeCleanQ.length >= 2 &&
      searchQueryDone.toLowerCase() === activeCleanQ.toLowerCase() &&
      searchResults.length > 0
    ) {
      setSearchOpen(true);
    }
  };

  const activeCleanQ = inputAddress.trim().replace(/^\$+/, "").trim();
  const isSearchFresh =
    activeCleanQ.length >= 2 &&
    searchQueryDone.toLowerCase() === activeCleanQ.toLowerCase();

  const searchDropdownNode = !searchOpen ? null : !isSearchFresh && searchLoading ? (
    <div className="absolute left-0 right-0 z-40 mt-2 rounded-xl border border-[#E4E7F0] bg-white shadow-lg px-4 py-3 text-xs text-[#5C647D] flex items-center gap-2">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4F5BFF]" />
      Searching Solana mint candidates on CoinGecko...
    </div>
  ) : !isSearchFresh ? null : (
    <div className="absolute left-0 right-0 z-40 mt-2 rounded-xl border border-[#E4E7F0] bg-white text-[#111526] shadow-lg overflow-hidden">
      {searchResults.length === 0 ? (
        <div className="px-4 py-3 text-xs text-[#5C647D]">
          No Solana mints matched{" "}
          <span className="font-mono font-bold text-[#111526]">
            {inputAddress.trim()}
          </span>{" "}
          on CoinGecko (Solana tokens only).
        </div>
      ) : (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7F0] bg-[#F8F9FB] px-4 py-2 text-xs font-semibold text-[#5C647D]">
            <span>Solana Mint Candidates ({searchResults.length})</span>
            {searchResults.length > 1 ? (
              <span className="text-[#B45309]">
                Compare LP, 24h Vol &amp; mint before opening
              </span>
            ) : null}
          </div>
          <ul className="max-h-80 overflow-y-auto divide-y divide-[#E4E7F0]">
            {searchResults.map((item) => {
              const img = sanitizeImageUrl(item.imageUrl);
              const showImg = Boolean(img && !brokenImages[item.tokenAddress]);
              return (
                <li key={item.tokenAddress}>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchHint(null);
                      void executeAudit("token", item.tokenAddress, true);
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#F8F9FB] transition flex items-center justify-between gap-3 tabular-nums"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {showImg ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={img!}
                          alt={item.symbol}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [item.tokenAddress]: true,
                            }))
                          }
                          className="h-7 w-7 rounded-lg border border-[#E4E7F0] object-cover shrink-0 bg-[#F1F3F8]"
                        />
                      ) : (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EEF0FF] text-xs font-bold text-[#4F5BFF] uppercase">
                          {item.symbol.slice(0, 2)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-xs text-[#111526]">
                            {formatTicker(item.symbol)}
                          </span>
                          <span className="truncate text-xs text-[#5C647D] max-w-[160px]">
                            {item.name}
                          </span>
                          <span className="rounded bg-[#F1F3F8] px-1.5 py-0.5 font-mono text-xs text-[#5C647D]">
                            {item.dex}
                          </span>
                          {item.verifiedAssetLabel ? (
                            <span className="rounded-md bg-[#EEF0FF] border border-[#C7CEFF] px-1.5 py-0.5 text-xs font-semibold text-[#4F5BFF]">
                              {item.verifiedAssetLabel}
                            </span>
                          ) : null}
                          {item.skewedLiquidity ? (
                            <span className="rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-xs font-semibold text-[#B45309]">
                              Skewed LP
                            </span>
                          ) : null}
                        </div>
                        <div className="font-mono text-xs text-[#5C647D]">
                          {item.tokenAddress.slice(0, 6)}...
                          {item.tokenAddress.slice(-6)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold text-[#111526]">
                        LP {formatCompactUsd(item.reserveUsd)}
                      </div>
                      <div className="text-xs text-[#5C647D]">
                        Vol {formatCompactUsd(item.h24VolumeUsd)}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof LayoutGrid;
  }> = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    {
      id: "compare",
      label: compareQueue.length > 0 ? `Compare (${compareQueue.length})` : "Compare",
      icon: Scale,
    },
    { id: "wallet", label: "Wallet Audit", icon: Wallet },
    { id: "token", label: "Token Top 20", icon: ShieldCheck },
    {
      id: "watchlist",
      label: `Watchlist (${initialIndex.cleanHumanWallets.length})`,
      icon: Users,
    },
    { id: "log", label: `Scan Log (${initialIndex.meta.tokensAnalyzed})`, icon: Layers },
  ];

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex flex-1 flex-col justify-between p-3.5 overflow-y-auto">
      <div className="space-y-5">
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => {
              switchTab("overview");
              setMobileNavOpen(false);
            }}
            className="flex items-center gap-2 text-left group"
          >
            <ParallaxLogo size={28} />
            <span className="text-sm font-bold tracking-tight text-[#111526]">
              Parallax
            </span>
          </button>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-1 text-[#5C647D] hover:bg-black/5 hover:text-[#111526]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="rounded-lg p-1 text-[#5C647D] hover:bg-black/5 hover:text-[#111526] transition"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            switchTab("overview");
            setMobileNavOpen(false);
            setTimeout(() => searchInputRef.current?.focus(), 60);
          }}
          className="w-full inline-flex items-center gap-2 rounded-lg border border-[#D5D9E6] bg-white px-3 py-2 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
        >
          <Plus className="h-3.5 w-3.5" />
          New Wallet Audit
        </button>

        <nav className="space-y-1" aria-label="Workspace sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  if (!isMobile) {
                    tabBtnRefs.current[item.id] = el;
                  }
                }}
                type="button"
                onClick={() => {
                  switchTab(item.id);
                  setMobileNavOpen(false);
                }}
                aria-current={active ? "page" : undefined}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-xs transition ${
                  active
                    ? "bg-white border border-[#E4E7F0] font-semibold text-[#111526]"
                    : "border border-transparent text-[#474F66] hover:bg-white/70 hover:text-[#111526]"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active ? "text-[#4F5BFF]" : "text-[#5C647D]"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-1.5 pt-3 border-t border-[#E4E7F0]">
          <div className="px-2 text-xs font-medium text-[#5C647D]">
            Pinned Cases
          </div>
          {defaultShowdownAddrs.map((addr) => {
            const snap = initialCompareSnapshots?.[addr]?.audit;
            const score = snap?.copyabilityScore ?? null;
            const active = tab === "wallet" && walletAudit?.walletAddress === addr;
            const scoreToneCls =
              score !== null && score >= 70
                ? "text-[#059669]"
                : score !== null && score >= 45
                  ? "text-[#B45309]"
                  : "text-[#BE123C]";
            return (
              <button
                key={addr}
                type="button"
                onClick={() => openWalletFromOverview(addr, { preferSnapshot: true })}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition tabular-nums ${
                  active
                    ? "bg-white border border-[#E4E7F0] font-semibold text-[#111526]"
                    : "border border-transparent text-[#474F66] hover:bg-white/70 hover:text-[#111526]"
                }`}
              >
                <span className="font-mono truncate">
                  {addr.slice(0, 6)}...{addr.slice(-4)}
                </span>
                <span className={`font-semibold ${scoreToneCls}`}>
                  {score ?? "N/A"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-3 border-t border-[#E4E7F0] flex items-center justify-between px-1 text-xs text-[#5C647D]">
        <Link href="/method" className="hover:text-[#111526] hover:underline">
          Methodology
        </Link>
        <button
          type="button"
          onClick={() => {
            setXrayOpen(true);
            setMobileNavOpen(false);
          }}
          className="hover:text-[#111526] hover:underline"
        >
          Trace ({xrayTraces.length})
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] text-[#111526]">
      {/* Desktop Warm Editorial Left Sidebar */}
      {sidebarOpen ? (
        <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-[#E4E7F0] bg-[#F1F3F8] sticky top-0 h-screen">
          {renderSidebarContent(false)}
        </aside>
      ) : null}

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen ? (
        <div
          className="fixed inset-0 z-50 flex md:hidden bg-[#111526]/35 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-72 max-w-[82vw] h-full bg-[#F1F3F8] border-r border-[#E4E7F0] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Bar (No Solana Mainnet Pill, No API Trace) */}
        <header className="sticky top-0 z-30 h-14 border-b border-[#E4E7F0] bg-[#F8F9FB]/95 backdrop-blur-sm">
          <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open menu"
                className="inline-flex md:hidden items-center justify-center rounded-lg border border-[#D5D9E6] bg-white p-1.5 text-[#111526] hover:border-[#4F5BFF]"
              >
                <Menu className="h-4 w-4" />
              </button>

              {!sidebarOpen ? (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  title="Expand sidebar"
                  aria-label="Expand sidebar"
                  className="hidden md:inline-flex items-center justify-center rounded-lg border border-[#D5D9E6] bg-white p-1.5 text-[#5C647D] hover:border-[#4F5BFF] hover:text-[#111526] transition"
                >
                  <PanelLeft className="h-4 w-4" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => switchTab("overview")}
                className={`flex items-center gap-2 text-left shrink-0 ${
                  sidebarOpen ? "md:hidden" : ""
                }`}
              >
                <ParallaxLogo size={26} />
                <span className="text-sm font-bold tracking-tight text-[#111526]">
                  Parallax
                </span>
              </button>

              {tab !== "overview" ? (
                <div ref={searchContainerRef} className="relative flex-1 max-w-md hidden sm:block">
                  <form
                    onSubmit={handleSearchSubmit}
                    className="flex items-center gap-2 rounded-lg border border-[#D5D9E6] bg-white px-2.5 py-1 focus-within:border-[#4F5BFF] transition"
                  >
                    {searchLoading ? (
                      <Loader2 className="h-3.5 w-3.5 text-[#4F5BFF] shrink-0 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5 text-[#5C647D] shrink-0" />
                    )}
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={inputAddress}
                      onChange={(e) => handleInputChange(e.target.value)}
                      onFocus={handleInputFocus}
                      aria-label="Search Solana wallet, .sol domain, or token"
                      placeholder="Audit wallet, .sol domain, or token..."
                      className="w-full bg-transparent font-mono text-xs text-[#111526] placeholder:text-[#5C647D]/70 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={loading || !inputAddress.trim()}
                      className="rounded-md bg-[#4F5BFF] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#3E4AE8] disabled:opacity-45 transition shrink-0"
                    >
                      Audit
                    </button>
                  </form>
                  {searchDropdownNode}
                </div>
              ) : null}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <WalletConnectButton
                theme="light"
                connectedAddress={connectedAddress}
                connectedWalletName={connectedWalletName}
                onConnect={handleWalletConnected}
                onDisconnect={handleWalletDisconnected}
                onAuditMyWallet={(addr) => void executeAudit("wallet", addr)}
                onCompareMyWallet={(addr) =>
                  openCompareWith(
                    demoMode
                      ? [addr, FEATURED_HUMAN_WALLET]
                      : [addr, FEATURED_HUMAN_WALLET, FEATURED_RELAYER_WALLET]
                  )
                }
              />
            </div>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 space-y-5">
          {tab === "token" ? (
            trending.length > 0 ? (
              <div className="relative flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <div
                    ref={trendingStripRef}
                    className="flex items-center gap-1.5 overflow-x-auto pr-8 pb-0.5 scrollbar-none"
                  >
                    <span className="inline-flex items-center gap-1 shrink-0 text-xs font-semibold text-[#5C647D] mr-1">
                      <Flame className="h-3.5 w-3.5 text-orange-500" /> Trending:
                    </span>
                    {trending.map((item) => {
                      const active =
                        tab === "token" &&
                        tokenAudit?.tokenAddress === item.tokenAddress;
                      return (
                        <button
                          key={item.tokenAddress}
                          type="button"
                          onClick={() => void executeAudit("token", item.tokenAddress)}
                          className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition tabular-nums ${
                            active
                              ? "border-[#4F5BFF] bg-[#EEF0FF] text-[#4F5BFF]"
                              : "border-[#E4E7F0] bg-white text-[#111526] hover:border-[#4F5BFF]"
                          }`}
                        >
                          <span>{formatTicker(item.symbol)}</span>
                          <span className="text-xs font-normal text-[#5C647D]">
                            Vol {formatCompactUsd(item.h24VolumeUsd)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#F8F9FB] via-[#F8F9FB]/85 to-transparent"
                  />
                </div>
                <div className="inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Scroll trending tokens left"
                    onClick={() =>
                      trendingStripRef.current?.scrollBy({
                        left: -260,
                        behavior: "smooth",
                      })
                    }
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#E4E7F0] bg-white text-[#5C647D] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll trending tokens right"
                    onClick={() =>
                      trendingStripRef.current?.scrollBy({
                        left: 260,
                        behavior: "smooth",
                      })
                    }
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#E4E7F0] bg-white text-[#5C647D] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E7F0] bg-white px-4 py-2 text-xs text-[#5C647D]">
                <span>
                  {tokenIsSnapshot
                    ? "Token Top 20 loads from the Dec 3 verified snapshot (0 live CoinGecko calls)."
                    : "Token Top 20 audit loaded."}
                  {trendingError ? ` ${trendingError}` : ""}
                </span>
                <button
                  type="button"
                  disabled={trendingLoading}
                  onClick={() => void loadLiveTrending()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5D9E6] bg-[#F8F9FB] px-2.5 py-1 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] disabled:opacity-50 transition"
                >
                  {trendingLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin text-[#4F5BFF]" />
                  ) : (
                    <Flame className="h-3 w-3 text-orange-500" />
                  )}
                  Load Live Trending
                </button>
              </div>
            )
          ) : null}

          {/* Queued Compare Selection Strip */}
          {compareQueue.length > 0 && tab !== "compare" ? (
            <div className="rounded-xl border border-[#E4E7F0] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-[#4F5BFF]">
                  <Scale className="h-3.5 w-3.5" /> Compare Queue ({compareQueue.length}/3):
                </span>
                {compareQueue.map((addr) => (
                  <span
                    key={addr}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E4E7F0] bg-[#F8F9FB] px-2 py-0.5 font-mono text-xs font-medium text-[#111526]"
                  >
                    {addr.slice(0, 5)}...{addr.slice(-4)}
                    <button
                      type="button"
                      onClick={() => toggleCompareWallet(addr)}
                      aria-label={`Remove ${addr} from compare queue`}
                      className="text-[#5C647D] hover:text-[#BE123C]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCompareQueue([])}
                  className="text-xs font-medium text-[#5C647D] hover:text-[#111526] px-2 py-1"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => openCompareWith(compareQueue)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#4F5BFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3E4AE8] transition"
                >
                  Compare Selected ({compareQueue.length}/3) &rarr;
                </button>
              </div>
            </div>
          ) : null}

          {/* Active Workspace */}
          {loading ? (
            <div className="rounded-xl border border-[#E4E7F0] bg-white p-12 flex flex-col items-center justify-center gap-3 text-[#5C647D]">
              <Loader2 className="h-7 w-7 animate-spin text-[#4F5BFF]" />
              <p className="text-sm font-semibold text-[#111526]">
                {demoMode
                  ? "Loading verified CoinGecko snapshot..."
                  : "Running live CoinGecko + Solana RPC pre-trade checks..."}
              </p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 space-y-4">
              <p className="text-sm font-semibold text-[#BE123C]">{error}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void executeAudit("token", FEATURED_STONK_TOKEN)}
                  className="rounded-lg bg-[#4F5BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3E4AE8] transition"
                >
                  Check Coin: $STONK
                </button>
                <button
                  type="button"
                  onClick={() => openWalletFromOverview(FEATURED_HUMAN_WALLET, { preferSnapshot: true })}
                  className="rounded-lg border border-[#D5D9E6] bg-white px-4 py-2 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] transition"
                >
                  Check Snapshot: Caution Wallet
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("watchlist")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5D9E6] bg-white px-4 py-2 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] transition"
                >
                  <Users className="h-3.5 w-3.5" />
                  Browse Watchlist ({initialIndex.cleanHumanWallets.length})
                </button>
              </div>
            </div>
          ) : tab === "overview" ? (
            <div className="space-y-7">
              {/* Deep-Cobalt Commercial Fintech Hero */}
              <section className="rounded-2xl bg-gradient-to-br from-[#0A1138] via-[#13206E] to-[#2638C2] text-white p-6 sm:p-8 space-y-6 shadow-[0_12px_36px_rgba(10,17,56,0.16)]">
                <div className="grid gap-6 lg:grid-cols-12 items-center">
                  <div className="lg:col-span-6 space-y-4">
                    <h1 className="text-2xl sm:text-[32px] font-bold tracking-[-0.03em] leading-[1.15] text-white">
                      See which Solana wallets survive real copy delay.
                    </h1>
                    <p className="text-sm text-[#DCE3FF] leading-relaxed">
                      <strong className="font-bold text-white tabular-nums">
                        {overviewStats.memesUncopyablePnlPct.toFixed(1)}%
                      </strong>{" "}
                      of top-20 memecoin profit in our Dec 3 study went to wallets flagged by our copyability screen (shared app relayers, HFT/maker bots, transfer-funded or zero-buy sellers). Audit 1m candle delay drag, pool flow size limits, and live RPC signers before you follow.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          openCompareWith(defaultShowdownAddrs, {
                            preferSnapshot: true,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#0A1138] hover:bg-[#EEF1FF] transition"
                      >
                        Compare 3-Wallet Showdown
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <a
                        href="#qa"
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 transition"
                      >
                        How it works &amp; Q&amp;A
                      </a>
                    </div>
                  </div>

                  <div className="lg:col-span-6 space-y-3">
                    <div ref={searchContainerRef} className="relative">
                      <form
                        onSubmit={handleSearchSubmit}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-2xl sm:rounded-full bg-white p-1.5 shadow-[0_10px_28px_rgba(5,10,36,0.28)] focus-within:ring-2 focus-within:ring-[#93A0FF]"
                      >
                        <div className="flex flex-1 items-center min-w-0">
                          {searchLoading ? (
                            <Loader2 className="h-4 w-4 text-[#4F5BFF] ml-3 shrink-0 animate-spin" />
                          ) : (
                            <Search className="h-4 w-4 text-[#5C647D] ml-3 shrink-0" />
                          )}
                          <input
                            ref={searchInputRef}
                            type="text"
                            value={inputAddress}
                            onChange={(e) => handleInputChange(e.target.value)}
                            onFocus={handleInputFocus}
                            aria-label="Search Solana wallet, .sol domain, or token"
                            placeholder={
                              demoMode
                                ? "Paste wallet/mint, or search BONK, SPCXx..."
                                : "Paste Solana wallet, .sol domain, or token..."
                            }
                            className="w-full bg-transparent px-3 py-2 font-mono text-base sm:text-xs text-[#111526] placeholder:text-[#5C647D]/80 focus:outline-none"
                          />
                          {inputAddress ? (
                            <button
                              type="button"
                              onClick={() => {
                                setInputAddress("");
                                setSearchOpen(false);
                                setSearchHint(null);
                                searchInputRef.current?.focus();
                              }}
                              aria-label="Clear search input"
                              className="mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#5C647D] hover:bg-[#F1F3F8] hover:text-[#111526] transition"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                        <button
                          type="submit"
                          disabled={loading || !inputAddress.trim()}
                          className="inline-flex items-center justify-center gap-2 rounded-xl sm:rounded-full bg-[#4F5BFF] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#3E4AE8] disabled:opacity-50 transition shrink-0"
                        >
                          {loading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            "Audit Wallet"
                          )}
                        </button>
                      </form>

                      {searchHint ? (
                        <p className="mt-1.5 px-2 text-xs font-medium text-[#FDE68A]">
                          {searchHint}
                        </p>
                      ) : null}

                      {searchDropdownNode}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#DCE3FF]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[#B8C4FF]">Try:</span>
                        {connectedAddress ? (
                          <button
                            type="button"
                            onClick={() =>
                              void executeAudit("wallet", connectedAddress)
                            }
                            className="rounded-md bg-white/15 px-2.5 py-1 font-semibold text-white hover:bg-white/25 transition"
                          >
                            My Wallet
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            void executeAudit("token", FEATURED_STONK_TOKEN)
                          }
                          className="underline decoration-white/40 underline-offset-4 hover:text-white hover:decoration-white transition"
                        >
                          $STONK Pool
                        </button>
                        <span aria-hidden="true" className="text-white/35">
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void executeAudit(
                              "token",
                              demoMode
                                ? FEATURED_DEMO_EQUITY_TOKEN
                                : FEATURED_LIVE_EQUITY_TOKEN
                            )
                          }
                          className="underline decoration-white/40 underline-offset-4 hover:text-white hover:decoration-white transition"
                        >
                          {demoMode ? "$SPCXx Stock" : "$NVDAx Stock"}
                        </button>
                        <span aria-hidden="true" className="text-white/35">
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={() => switchTab("watchlist")}
                          className="underline decoration-white/40 underline-offset-4 hover:text-white hover:decoration-white transition tabular-nums"
                        >
                          Watchlist ({watchlistExportCount}/{initialIndex.cleanHumanWallets.length})
                        </button>
                      </div>

                      <span className="inline-flex items-center gap-1.5 text-xs text-[#DCE3FF]">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#86EFAC]" />
                        Read-only. Nothing is signed.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Data Provenance Strip */}
                <div className="border-t border-white/15 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#DCE3FF]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="text-[#B8C4FF]">Prices and pools from</span>
                    <a
                      href="https://www.coingecko.com/en/api"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-white hover:underline"
                    >
                      CoinGecko API
                    </a>
                    <span className="font-semibold text-white">GeckoTerminal</span>
                    <span className="font-semibold text-white">Solana RPC</span>
                    <span className="font-semibold text-white">Jupiter v1</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSampleDetailsOpen((prev) => !prev)}
                    aria-expanded={sampleDetailsOpen}
                    className="inline-flex items-center gap-1 font-medium text-[#DCE3FF] hover:text-white hover:underline tabular-nums"
                  >
                    <span>
                      Dec 3 Sample ({overviewStats.memesCount} Memecoins · 340 of{" "}
                      {initialIndex.overallAggregates.totalSlots} Slots)
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        sampleDetailsOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {sampleDetailsOpen ? (
                  <div className="pt-3 border-t border-white/15 text-xs text-[#DCE3FF] leading-relaxed tabular-nums">
                    Dec 3 snapshot ({initialIndex.meta.snapshotAt.slice(0, 10)}):{" "}
                    {overviewStats.memesUncopyablePnlPct.toFixed(1)}% of Top-20 PnL (
                    {overviewStats.memesUncopyableSlotPct.toFixed(1)}% of trader slots ·
                    median pool {overviewStats.memesMedianPoolPct}% ·{" "}
                    {overviewStats.exTrumpPct.toFixed(1)}% excluding $TRUMP) failed
                    copyability checks across {overviewStats.memesCount} memecoins. Full{" "}
                    {initialIndex.meta.tokensAnalyzed}-pool index in{" "}
                    <button
                      type="button"
                      onClick={() => switchTab("log")}
                      className="font-semibold text-white underline underline-offset-2"
                    >
                      Scan Log
                    </button>{" "}
                    (excludes {overviewStats.majorsSharePct.toFixed(1)}% bridged/stable/xStocks
                    control pools from this headline).
                  </div>
                ) : null}
              </section>

              {/* 3-Wallet Snapshot Showdown Above the Fold (0 CoinGecko calls) */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold tracking-tight text-[#111526]">
                    Snapshot Showdown
                  </h2>
                  <span className="text-xs text-[#5C647D]">
                    Dec 3 &amp; Dec 6 verified snapshots · 0 live CoinGecko calls
                  </span>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  {defaultShowdownAddrs.map((addr, idx) => {
                    const snapAudit = initialCompareSnapshots?.[addr]?.audit;
                    const score = snapAudit?.copyabilityScore ?? null;
                    const preset30 = snapAudit?.latencyPresets.find(
                      (p) => p.delaySec === 30
                    );
                    const flow = snapAudit ? derivePoolFlowSummary(snapAudit) : null;
                    const bucketStats = snapAudit
                      ? summarizePoolFlowBuckets(snapAudit.replays)
                      : null;
                    const maxOrder10 = estimateSafeCopySizeUsd(
                      flow?.medianCandleVolumeUsd
                    );
                    const cap1000 = evaluateCopySizeCapacity(
                      1000,
                      flow?.medianCandleVolumeUsd,
                      flow?.sampleCount
                    );
                    const cap25 = evaluateCopySizeCapacity(
                      25,
                      flow?.medianCandleVolumeUsd,
                      flow?.sampleCount
                    );
                    const pass25 = snapAudit
                      ? countPassingFlowBuckets(snapAudit.replays, 25)
                      : null;
                    const pass1000 = snapAudit
                      ? countPassingFlowBuckets(snapAudit.replays, 1000)
                      : null;
                    const totalBuckets = bucketStats?.bucketCount ?? 0;
                    const cap1000Badge =
                      cap1000.status === "exceeds"
                        ? {
                            statusText: "FAIL",
                            cls: "border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]",
                          }
                        : cap1000.status === "tight"
                          ? {
                              statusText: "TIGHT",
                              cls: "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]",
                            }
                          : {
                              statusText: "PASS",
                              cls: "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]",
                            };
                    const cap25Badge =
                      cap25.status === "exceeds"
                        ? {
                            statusText: "FAIL",
                            cls: "border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]",
                          }
                        : cap25.status === "tight"
                          ? {
                              statusText: "TIGHT",
                              cls: "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]",
                            }
                          : {
                              statusText: "PASS",
                              cls: "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]",
                            };
                    const snapDateShort = snapAudit?.fetchedAt
                      ? snapAudit.fetchedAt.slice(5, 10)
                      : "12-06";

                    const cardConfig =
                      idx === 0
                        ? {
                            badge:
                              cap1000.status === "exceeds" && maxOrder10 !== null
                                ? `Cleanest · ~$${Math.round(maxOrder10).toLocaleString("en-US")}/order max`
                                : "Cleanest Cadence",
                            badgeCls:
                              "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]",
                            scoreCls: "text-[#059669]",
                            reason:
                              cap1000.status === "exceeds" &&
                              pass25 !== null &&
                              pass1000 !== null &&
                              totalBuckets > 0
                                ? `Wallet-level cap ~$${Math.round(maxOrder10 ?? 35).toLocaleString("en-US")}/order (10% of median sampled 1m flow across pools): $1,000 fit in ${pass1000}/${totalBuckets} minutes vs ${pass25}/${totalBuckets} at $25. Latest FOLD buy hit the 25% model cap at +30s; median modeled drag was 0.69% across 10 swaps.`
                                : "Balanced human DEX cadence with positive Ex-Top1 PnL.",
                            cta: "Inspect #1 Survivor",
                            ctaCls:
                              "bg-[#4F5BFF] text-white hover:bg-[#3E4AE8]",
                          }
                        : idx === 1
                          ? {
                              badge: "Transfer-Funded Caution",
                              badgeCls:
                                "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]",
                              scoreCls: "text-[#B45309]",
                              reason:
                                "Dec 6 snapshot flagged inbound transfers matching sold tokens (ZEC, TTWO, ANT) prior to same-tx filtering: ZEC and ANT show same-tx cross-pool legs, while only a sell is visible for TTWO.",
                              cta: "Inspect Caution Wallet",
                              ctaCls:
                                "border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]",
                            }
                          : {
                              badge: "Shared Relayer Trap",
                              badgeCls:
                                "border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]",
                              scoreCls: "text-[#BE123C]",
                              reason:
                                "Not a single trader: shared app relayer routing millions of co-signed orders across pools. Skip copying this address.",
                              cta: "Inspect Relayer Trap",
                              ctaCls:
                                "border border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239] hover:bg-[#FFE4E6]",
                            };

                    return (
                      <article
                        key={addr}
                        className="rounded-2xl border border-[#E4E7F0] bg-white p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(17,21,38,0.03)] hover:shadow-[0_8px_24px_rgba(17,21,38,0.06)] transition tabular-nums"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${cardConfig.badgeCls}`}
                            >
                              {cardConfig.badge}
                            </span>
                            <span className="font-mono text-xs text-[#5C647D]">
                              {addr.slice(0, 6)}...{addr.slice(-4)}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-3 pt-1">
                            <div>
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5C647D]">
                                Cadence Score · {snapDateShort === "12-06" ? "Dec 6" : snapDateShort}
                              </div>
                              <div className={`text-3xl font-bold tracking-tight ${cardConfig.scoreCls}`}>
                                {score !== null ? score : "N/A"}
                                <span className="text-sm font-normal text-[#5C647D]">
                                  /100
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-[#111526] mt-0.5">
                                {snapAudit?.verdictLabel ?? "Snapshot Ready"}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-xs text-[#5C647D] whitespace-nowrap">
                                +30s median drag
                              </div>
                              <div className="text-base font-bold text-[#BE123C]">
                                {typeof (preset30?.medianDragPct ?? preset30?.dragPct) === "number"
                                  ? `-${(preset30!.medianDragPct ?? preset30!.dragPct)!.toFixed(2)}%`
                                  : "N/A"}
                              </div>
                              {typeof preset30?.exactCandleCount === "number" &&
                              typeof preset30?.modeledCount === "number" ? (
                                <div className="text-xs font-mono text-[#5C647D]">
                                  {preset30.exactCandleCount}/{preset30.modeledCount} exact
                                </div>
                              ) : null}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-[#E4E7F0] text-xs space-y-2">
                            {idx === 0 && maxOrder10 !== null ? (
                              <>
                                {pass25 !== null && pass1000 !== null && totalBuckets > 0 ? (
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                                    <span className={`rounded-md border px-2 py-0.5 ${cap1000Badge.cls}`}>
                                      $1,000 Gate: {cap1000Badge.statusText} ({pass1000}/{totalBuckets})
                                    </span>
                                    <span className={`rounded-md border px-2 py-0.5 ${cap25Badge.cls}`}>
                                      $25 Gate: {cap25Badge.statusText} ({pass25}/{totalBuckets})
                                    </span>
                                  </div>
                                ) : null}
                                <div className="font-semibold text-[#111526]">
                                  10% of sampled median 1m flow ≈ ${maxOrder10}/order
                                  {bucketStats && bucketStats.zeroExternalFlowBuckets > 0 ? (
                                    <span className="font-normal text-[#5C647D]">
                                      {" "}· {bucketStats.zeroExternalFlowBuckets}/{bucketStats.bucketCount} zero-flow min
                                    </span>
                                  ) : null}
                                </div>
                              </>
                            ) : null}
                            <p className="text-[#111526] leading-relaxed">
                              {cardConfig.reason}
                            </p>
                            <p className="text-[11px] text-[#5C647D]">
                              Historical sample. Actual fills depend on live liquidity, routing and fees.
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            openWalletFromOverview(addr, { preferSnapshot: true })
                          }
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${cardConfig.ctaCls}`}
                        >
                          {cardConfig.cta}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>

              <OverviewCommercialSections
                memesCount={overviewStats.memesCount}
                memesUncopyablePnlPct={overviewStats.memesUncopyablePnlPct}
                totalSlotsAnalyzed={initialIndex.overallAggregates.totalSlots}
                watchlistScreenedCount={initialIndex.cleanHumanWallets.length}
                watchlistExportCount={watchlistExportCount}
                onOpenTrace={() => setXrayOpen(true)}
              />
            </div>
          ) : tab === "compare" ? (
            <CompareWalletsView
              key={compareRunNonce}
              demoMode={demoMode}
              requestedAddresses={compareRequested}
              runNonce={compareRunNonce}
              connectedAddress={connectedAddress}
              initialSnapshots={initialCompareSnapshots}
              initialSnapshotAt={initialCompareSnapshotAt}
              preferSnapshotOnMount={comparePreferSnapshot}
              getCachedWallet={getCachedWallet}
              onCacheWallet={cacheWalletResult}
              onSyncCompareUrl={handleSyncCompareUrl}
              onUpdateXray={handleUpdateXray}
              onSnapshotModeChange={setCompareIsSnapshot}
              onInspectWallet={openWalletFromOverview}
              onSyncQueue={handleSyncQueue}
            />
          ) : tab === "watchlist" ? (
            <CleanWalletsView
              summary={initialIndex}
              demoMode={demoMode}
              storedAudits={initialCompareSnapshots}
              onSelectToken={(addr) => void executeAudit("token", addr)}
              onSelectWallet={(addr) => openWalletFromOverview(addr)}
              onOpenScanLog={() => switchTab("log")}
              compareQueue={compareQueue}
              onToggleCompare={toggleCompareWallet}
            />
          ) : tab === "log" ? (
            <RealityIndexView
              summary={initialIndex}
              demoMode={demoMode}
              demoWalletAddresses={demoWalletAddresses}
              onSelectToken={(addr) => void executeAudit("token", addr)}
              onSelectWallet={(addr) => openWalletFromOverview(addr)}
            />
          ) : tab === "token" && tokenAudit ? (
            <TokenAuditView
              key={tokenAudit.tokenAddress}
              audit={tokenAudit}
              demoMode={demoMode}
              isSnapshot={tokenIsSnapshot}
              onRefreshLive={() =>
                void executeAudit("token", tokenAudit.tokenAddress, true)
              }
              demoWalletAddresses={demoWalletAddresses}
              onSelectToken={(mint) => void executeAudit("token", mint)}
              onSelectWallet={(addr) => openWalletFromOverview(addr)}
              onAppendXray={(trace) => {
                tokenXrayRef.current = [trace, ...tokenXrayRef.current];
                setXrayTraces((prev) => [trace, ...prev]);
              }}
              compareQueue={compareQueue}
              onToggleCompare={toggleCompareWallet}
            />
          ) : tab === "wallet" && walletAudit ? (
            <WalletAuditView
              key={`${walletAudit.walletAddress}-${walletOpenNonce}`}
              audit={walletAudit}
              initialCopySizeUsd={walletInitialCopySizeUsd}
              initialDelaySec={walletInitialDelaySec}
              demoMode={demoMode}
              isSnapshot={walletIsSnapshot}
              connectedAddress={connectedAddress}
              onRefreshLive={() =>
                void executeAudit(
                  "wallet",
                  walletAudit.walletAddress,
                  true,
                  false,
                  true
                )
              }
              resolvedDomainLabel={
                resolvedDomainsByAddress[walletAudit.walletAddress] ?? null
              }
              resolvedDomainAt={
                resolvedAtByAddress[walletAudit.walletAddress] ?? null
              }
              onSelectToken={(mint) => void executeAudit("token", mint)}
              onAppendXray={(trace) => {
                walletXrayRef.current = [trace, ...walletXrayRef.current];
                setXrayTraces((prev) => [trace, ...prev]);
              }}
              isInCompare={compareQueue.includes(walletAudit.walletAddress)}
              compareCount={compareQueue.length}
              onToggleCompare={toggleCompareWallet}
              onOpenCompare={() => openCompareWith(compareQueue)}
            />
          ) : (
            <div className="rounded-xl border border-[#E4E7F0] bg-white p-10 text-center space-y-3">
              <p className="text-sm font-bold text-[#111526]">
                Paste any Solana token or wallet above, or pick an example to inspect it.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void executeAudit("token", FEATURED_STONK_TOKEN)}
                  className="rounded-lg bg-[#4F5BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3E4AE8] transition"
                >
                  Check Coin: $STONK
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openWalletFromOverview(FEATURED_HUMAN_WALLET, {
                      preferSnapshot: true,
                    })
                  }
                  className="rounded-lg border border-[#D5D9E6] bg-white px-4 py-2 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] transition"
                >
                  Inspect Caution Wallet
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("watchlist")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5D9E6] bg-white px-4 py-2 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] transition"
                >
                  <Users className="h-3.5 w-3.5" />
                  Browse Watchlist ({initialIndex.cleanHumanWallets.length})
                </button>
              </div>
            </div>
          )}
        </main>

        {/* Clean 1-Line Footer with API Trace + Methodology */}
        <footer className="border-t border-[#E4E7F0] bg-[#F1F3F8] text-[#474F66]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 text-xs">
            <span>
              Data powered by{" "}
              <a
                href="https://www.coingecko.com/en/api"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#111526] underline decoration-[#D5D9E6] underline-offset-2 hover:text-[#4F5BFF]"
              >
                CoinGecko API
              </a>{" "}
              · Solana RPC · Jupiter · Pre-copy filter, not a backtester
            </span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  switchTab("overview");
                  setTimeout(() => {
                    document
                      .getElementById("qa")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }, 60);
                }}
                className="font-medium text-[#111526] hover:text-[#4F5BFF] hover:underline"
              >
                Q&amp;A
              </button>
              <Link
                href="/method"
                className="font-medium text-[#111526] hover:text-[#4F5BFF] hover:underline"
              >
                Methodology
              </Link>
              <button
                type="button"
                onClick={() => setXrayOpen(true)}
                aria-label="API Trace"
                className="inline-flex items-center gap-1.5 font-medium text-[#111526] hover:text-[#4F5BFF] hover:underline"
              >
                <Radar className="h-3.5 w-3.5 text-[#4F5BFF]" />
                <span>{apiTraceLabel}</span>
              </button>
            </div>
          </div>
        </footer>
      </div>

      <ApiXrayDrawer
        open={xrayOpen}
        onClose={() => setXrayOpen(false)}
        traces={xrayTraces}
      />
    </div>
  );
}
