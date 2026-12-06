"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Flame,
  Layers,
  LayoutGrid,
  Loader2,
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
  type SearchTokenItem,
  type TokenAuditResult,
  type WalletAuditResult,
  formatCompactUsd,
  formatTicker,
  isBase58String,
  isValidSolDomain,
  parseCompareAddressesParam,
  sanitizeImageUrl,
} from "@/lib/forensics";
import type { RealityIndexSummary } from "@/lib/reality-index";
import type { TrendingPoolToken } from "@/app/api/trending/route";
import { ApiXrayDrawer } from "./ApiXrayDrawer";
import { CleanWalletsView } from "./CleanWalletsView";
import { CompareWalletsView } from "./CompareWalletsView";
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
  const initialToken = searchParams.get("token")?.trim() || "";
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
          : "overview"
  );
  const [inputAddress, setInputAddress] = useState<string>(
    initialWallet || initialToken || ""
  );
  const [tokenAudit, setTokenAudit] = useState<TokenAuditResult | null>(
    initialTokenAudit ? initialTokenAudit.audit : null
  );
  const [walletAudit, setWalletAudit] = useState<WalletAuditResult | null>(null);
  const [tokenIsSnapshot, setTokenIsSnapshot] = useState(
    Boolean(initialTokenAudit)
  );
  const [walletIsSnapshot, setWalletIsSnapshot] = useState(false);
  const [trending, setTrending] = useState<TrendingPoolToken[]>([]);
  const [xrayTraces, setXrayTraces] = useState<ApiXrayTrace[]>(
    initialWallet || initialCompareAddrs.length > 0
      ? []
      : initialToken && initialTokenAudit
        ? initialTokenAudit.xray
        : []
  );
  const [xrayOpen, setXrayOpen] = useState(false);
  const [demoMode, setDemoMode] = useState(initialServerMode === "demo");
  const [loading, setLoading] = useState(
    initialWallet || initialToken ? true : false
  );
  const [error, setError] = useState<string | null>(null);
  const [compareQueue, setCompareQueue] = useState<string[]>(() =>
    initialCompareToLoad.filter((a) => isBase58String(a, 32, 44))
  );
  const [compareRequested, setCompareRequested] =
    useState<string[]>(initialCompareToLoad);
  const [comparePreferSnapshot, setComparePreferSnapshot] = useState<boolean>(
    false
  );
  const [compareRunNonce, setCompareRunNonce] = useState<number>(
    initialCompareToLoad.length > 0 ? 1 : 0
  );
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
  const tabBtnRefs = useRef<Partial<Record<ActiveTab, HTMLButtonElement | null>>>({});
  const mountedRef = useRef(false);
  const tokenXrayRef = useRef<ApiXrayTrace[]>(
    initialTokenAudit ? initialTokenAudit.xray : []
  );
  const walletXrayRef = useRef<ApiXrayTrace[]>([]);
  const walletCacheRef = useRef(
    new Map<string, { audit: WalletAuditResult; xray: ApiXrayTrace[] }>()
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
    (kind: "token" | "wallet" | "compare" | null, value?: string) => {
      if (typeof window === "undefined") return;
      const url = new URL(window.location.href);
      if (url.pathname.startsWith("/w/")) {
        if (kind === "wallet" && value) {
          window.history.replaceState(null, "", `/w/${encodeURIComponent(value)}`);
          return;
        }
        url.pathname = "/";
      }
      url.searchParams.delete("token");
      url.searchParams.delete("wallet");
      url.searchParams.delete("compare");
      if (kind && value) {
        url.searchParams.set(kind, value);
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    },
    []
  );

  const handleSyncCompareUrl = useCallback(
    (addrs: string[]) => {
      if (addrs.length >= 2) {
        syncUrlQuery("compare", addrs.join(","));
      } else {
        syncUrlQuery(null);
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
        syncUrlQuery(null);
        return;
      }
      if (clean.length >= 2) {
        syncUrlQuery("compare", clean.join(","));
      } else {
        syncUrlQuery(null);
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
      pushUrl = true
    ) => {
      activeAbortRef.current?.abort();
      setError(null);
      setSearchOpen(false);
      setSearchHint(null);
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
        syncUrlQuery(targetMode, address);
      }

      try {
        const endpoint =
          targetMode === "wallet"
            ? `/api/audit/wallet?address=${encodeURIComponent(address)}`
            : `/api/audit/token?address=${encodeURIComponent(address)}`;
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
          tokenXrayRef.current = nextXray;
          setTokenAudit(json.audit as TokenAuditResult);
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

  const handleInspectWallet = useCallback(
    (addr: string) => {
      void executeAudit("wallet", addr);
    },
    [executeAudit]
  );

  const switchTab = useCallback(
    (nextTab: ActiveTab) => {
      if (nextTab === "overview" || nextTab === "watchlist" || nextTab === "log") {
        activeAbortRef.current?.abort();
        setLoading(false);
        setError(null);
        syncUrlQuery(null);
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
          void executeAudit("token", FEATURED_STONK_TOKEN);
        } else {
          setXrayTraces(tokenXrayRef.current);
          syncUrlQuery("token", tokenAudit.tokenAddress);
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
          syncUrlQuery("wallet", defaultSnap.audit.walletAddress);
        } else {
          void executeAudit("wallet", FEATURED_HUMAN_WALLET);
        }
      } else {
        setXrayTraces(walletXrayRef.current);
        syncUrlQuery("wallet", walletAudit.walletAddress);
      }
    },
    [
      compareQueue,
      executeAudit,
      initialCompareSnapshots,
      openCompareWith,
      syncUrlQuery,
      tokenAudit,
      walletAudit,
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

  // Lazy-load Trending Solana strip only when user opens Token Top 20 tab
  useEffect(() => {
    if (tab !== "token" || trending.length > 0) {
      return;
    }
    let active = true;
    const controller = new AbortController();
    (async () => {
      try {
        const trendRes = await fetch("/api/trending", {
          signal: controller.signal,
        });
        if (!active || !trendRes.ok) return;
        const tJson = (await trendRes.json()) as {
          items?: TrendingPoolToken[];
        };
        if (active && Array.isArray(tJson.items)) {
          setTrending(tJson.items.slice(0, 8));
        }
      } catch {
        // Ignore aborted or network error
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [tab, trending.length]);

  useEffect(() => {
    return () => {
      walletSubCleanupRef.current?.();
      walletSubCleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;

    if (!hasUrlTarget || initialCompareAddrs.length > 0) {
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
            : `/api/audit/token?address=${encodeURIComponent(resolvedTarget)}`;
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
          tokenXrayRef.current = nextXray;
          setTokenAudit(json.audit as TokenAuditResult);
          setTokenIsSnapshot(Boolean(json.demoMode || json.mode === "demo"));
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
            syncUrlQuery(urlKind, urlTarget);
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
    syncUrlQuery,
  ]);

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

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <div>
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0D111F]/92 text-white backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-5 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => switchTab("overview")}
                className="flex items-center gap-2.5 text-left group shrink-0"
                title="Parallax Overview"
              >
                <ParallaxLogo
                  size={36}
                  className="transition-transform group-hover:scale-105"
                />
                <span className="hidden min-[430px]:inline text-base font-extrabold tracking-tight text-white group-hover:text-[#9AA3FF] transition">
                  Parallax
                </span>
              </button>
              <span
                className={
                  demoMode
                    ? "hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200"
                    : "hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300"
                }
              >
                <span
                  className={
                    demoMode
                      ? "h-1.5 w-1.5 rounded-full bg-amber-400"
                      : "h-1.5 w-1.5 rounded-full bg-emerald-400"
                  }
                />
                {demoMode ? "Demo Snapshot" : "Solana Mainnet"}
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              <nav className="flex items-center gap-1 text-xs font-semibold text-[#C7CEEC]">
                <Link
                  href="/method"
                  aria-label="Methodology"
                  title="Methodology & Limitations"
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-xl px-2 sm:px-2.5 py-1.5 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#9AA3FF]" />
                  <span className="hidden md:inline">Methodology</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setXrayOpen(true)}
                  aria-label="API Trace"
                  title="Inspect CoinGecko & Solana RPC endpoints"
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1 rounded-xl px-2 sm:px-2.5 py-1.5 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <Radar className="h-3.5 w-3.5 text-emerald-300" />
                  <span className="hidden md:inline">
                    {xrayTraces.length > 0
                      ? `API Trace (${xrayTraces.length})`
                      : "API Trace"}
                  </span>
                  {xrayTraces.length > 0 ? (
                    <span className="md:hidden rounded bg-white/15 px-1 py-0.2 font-mono text-[10px] font-bold text-emerald-200">
                      {xrayTraces.length}
                    </span>
                  ) : null}
                </button>
              </nav>

              <WalletConnectButton
                theme="dark"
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

        {/* Forensic Command Hero */}
        <section className="parallax-hero-stage relative border-b border-white/10 text-white overflow-x-clip">
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden"
            aria-hidden="true"
          >
            <svg
              className="hidden md:block absolute -right-10 -top-6 h-72 w-[420px] opacity-[0.14]"
              viewBox="0 0 420 280"
              fill="none"
            >
              <path
                d="M110 210L245 75L345 145"
                stroke="#34D399"
                strokeWidth="1.8"
                strokeDasharray="5 5"
              />
              <path
                d="M140 230L280 95L385 165"
                stroke="#818CF8"
                strokeWidth="2"
              />
              <circle cx="245" cy="75" r="5" fill="#34D399" />
              <circle cx="280" cy="95" r="5" fill="#818CF8" />
            </svg>
          </div>

          <div className="relative mx-auto max-w-6xl px-4 sm:px-5 pt-4 pb-4 space-y-3">
            <div className="max-w-3xl">
              <h1 className="text-2xl sm:text-[30px] font-extrabold tracking-[-0.03em] leading-[1.15] text-white">
                Audit Solana Wallets Before You Copy
              </h1>
              <p className="mt-1.5 text-xs sm:text-[13px] text-[#C7CEEC] max-w-2xl leading-relaxed">
                Copy-delay forensics, relayer unmasking, and live Jupiter quotes across Solana tokens and xStocks.
              </p>
            </div>

            <div ref={searchContainerRef} className="relative">
              <form
                onSubmit={handleSearchSubmit}
                className="rounded-2xl bg-white p-2 flex flex-col sm:flex-row gap-2 shadow-[0_20px_48px_rgba(0,0,0,0.34)] ring-1 ring-white/15 focus-within:ring-2 focus-within:ring-[#4F5BFF] transition-shadow"
              >
                <div className="relative flex-1 flex items-center">
                  {searchLoading ? (
                    <Loader2 className="h-4 w-4 text-[#4F5BFF] ml-3 shrink-0 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4 text-slate-400 ml-3 shrink-0" />
                  )}
                  <input
                    type="text"
                    value={inputAddress}
                    onChange={(e) => {
                      const nextVal = e.target.value;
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
                      } else if (
                        nextClean.toLowerCase() !== searchQueryDone.toLowerCase()
                      ) {
                        setSearchResults([]);
                        setSearchQueryDone("");
                      }
                    }}
                    onFocus={() => {
                      const activeCleanQ = inputAddress
                        .trim()
                        .replace(/^\$+/, "")
                        .trim();
                      if (
                        activeCleanQ.length >= 2 &&
                        searchQueryDone.toLowerCase() === activeCleanQ.toLowerCase() &&
                        searchResults.length > 0
                      ) {
                        setSearchOpen(true);
                      }
                    }}
                    placeholder={
                      demoMode
                        ? "Paste a Solana wallet/mint, or search BONK, SPCXx..."
                        : "Paste a Solana wallet, classic .sol domain (e.g. toly.sol), mint, or search BONK, NVDAx..."
                    }
                    className="w-full bg-transparent px-3 py-2.5 font-mono text-xs sm:text-sm text-[#181C2E] placeholder:text-slate-400 focus:outline-none focus-visible:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || !inputAddress.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F5BFF] px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#3E4AE8] disabled:opacity-50 transition shrink-0"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Check Now"}
                </button>
              </form>

              {searchHint ? (
                <p className="mt-1.5 px-2 text-xs font-semibold text-[#C7CEEC]">
                  {searchHint}
                </p>
              ) : null}

              {(() => {
                const activeCleanQ = inputAddress
                  .trim()
                  .replace(/^\$+/, "")
                  .trim();
                const isFresh =
                  activeCleanQ.length >= 2 &&
                  searchQueryDone.toLowerCase() === activeCleanQ.toLowerCase();
                if (!searchOpen) return null;
                if (!isFresh && searchLoading) {
                  return (
                    <div className="absolute left-0 right-0 z-40 mt-2 rounded-2xl border border-slate-200 bg-white shadow-xl px-4 py-3 text-xs text-slate-500 flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4F5BFF]" />
                      Searching Solana mint candidates on CoinGecko...
                    </div>
                  );
                }
                if (!isFresh) return null;
                return (
                  <div className="absolute left-0 right-0 z-40 mt-2 rounded-2xl border border-slate-200 bg-white text-[#181C2E] shadow-xl overflow-hidden">
                    {searchResults.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-slate-500">
                        No Solana mints matched{" "}
                        <span className="font-mono font-bold text-[#181C2E]">
                          {inputAddress.trim()}
                        </span>{" "}
                        on CoinGecko (Solana tokens only).
                      </div>
                    ) : (
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <span>
                            Solana Mint Candidates ({searchResults.length})
                          </span>
                          {searchResults.length > 1 ? (
                            <span className="text-amber-700">
                              Anti-clone check: compare LP, 24h Vol &amp; mint before opening
                            </span>
                          ) : null}
                        </div>
                        <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                          {searchResults.map((item) => {
                            const img = sanitizeImageUrl(item.imageUrl);
                            const showImg = Boolean(
                              img && !brokenImages[item.tokenAddress]
                            );
                            return (
                              <li key={item.tokenAddress}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchOpen(false);
                                    setSearchHint(null);
                                    void executeAudit("token", item.tokenAddress, true);
                                  }}
                                  className="w-full px-4 py-2.5 text-left hover:bg-[#F5F7FF] transition flex items-center justify-between gap-3 tabular-nums"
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
                                        className="h-7 w-7 rounded-lg border border-slate-200 object-cover shrink-0 bg-slate-100"
                                      />
                                    ) : (
                                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EEF0FF] text-[11px] font-extrabold text-[#4F5BFF] uppercase">
                                        {item.symbol.slice(0, 2)}
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-extrabold text-xs text-[#181C2E]">
                                          {formatTicker(item.symbol)}
                                        </span>
                                        <span className="truncate text-xs text-slate-500 max-w-[160px]">
                                          {item.name}
                                        </span>
                                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                                          {item.dex}
                                        </span>
                                        {item.verifiedAssetLabel ? (
                                          <span className="rounded-full bg-[#EEF0FF] px-1.5 py-0.5 text-[10px] font-bold text-[#4F5BFF]">
                                            {item.verifiedAssetLabel}
                                          </span>
                                        ) : null}
                                        {item.skewedLiquidity ? (
                                          <span className="rounded-full bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                            Skewed LP
                                          </span>
                                        ) : null}
                                        {item.matchingPoolCount > 1 ? (
                                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                            {item.matchingPoolCount} pools
                                          </span>
                                        ) : null}
                                      </div>
                                      <div className="font-mono text-[10px] text-slate-400">
                                        {item.tokenAddress.slice(0, 6)}...
                                        {item.tokenAddress.slice(-6)}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="text-xs font-extrabold text-[#181C2E]">
                                      LP {formatCompactUsd(item.reserveUsd)}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      24h Vol {formatCompactUsd(item.h24VolumeUsd)}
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
              })()}
            </div>

            {/* Compact Preset Strip & Provenance */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
              <span className="font-bold uppercase tracking-wider text-slate-400 mr-1">
                Try:
              </span>
              {connectedAddress ? (
                <>
                  <button
                    type="button"
                    onClick={() => void executeAudit("wallet", connectedAddress)}
                    className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-200 hover:bg-emerald-500/25 transition"
                  >
                    Audit My Wallet
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openCompareWith(
                        demoMode
                          ? [connectedAddress, FEATURED_HUMAN_WALLET]
                          : [
                              connectedAddress,
                              FEATURED_HUMAN_WALLET,
                              FEATURED_RELAYER_WALLET,
                            ]
                      )
                    }
                    className="rounded-full border border-white/15 bg-white/8 px-2.5 py-1 font-semibold text-[#D6DDF7] hover:bg-white/15 hover:text-white transition"
                  >
                    Compare Me vs Whale
                  </button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() =>
                  openCompareWith(defaultShowdownAddrs, { preferSnapshot: true })
                }
                className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 font-semibold text-white hover:bg-white/20 transition"
              >
                {demoMode ? "3-Wallet Showdown (Demo)" : "3-Wallet Showdown"}
              </button>
              <button
                type="button"
                onClick={() => void executeAudit("wallet", FEATURED_HUMAN_WALLET)}
                className="rounded-full border border-white/15 bg-white/8 px-2.5 py-1 font-semibold text-[#D6DDF7] hover:bg-white/15 hover:text-white transition"
              >
                Whale ($STONK #6)
              </button>
              <button
                type="button"
                onClick={() => void executeAudit("wallet", FEATURED_RELAYER_WALLET)}
                className="rounded-full border border-white/15 bg-white/8 px-2.5 py-1 font-semibold text-[#D6DDF7] hover:bg-white/15 hover:text-white transition"
              >
                Relayer Trap
              </button>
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
                className="rounded-full border border-white/15 bg-white/8 px-2.5 py-1 font-semibold text-[#D6DDF7] hover:bg-white/15 hover:text-white transition"
              >
                {demoMode ? "$SPCXx Stock" : "$NVDAx Stock"}
              </button>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:ml-auto font-semibold text-slate-300">
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Read-Only · Zero Signing
                </span>
                <button
                  type="button"
                  onClick={() => switchTab("log")}
                  className="text-white/90 hover:text-[#9AA3FF] underline decoration-white/30 transition"
                >
                  {initialIndex.meta.tokensAnalyzed} Pools Audited &rarr;
                </button>
              </div>
            </div>
          </div>
        </section>

        <main className="mx-auto max-w-6xl px-4 sm:px-5 py-5 space-y-5">
          {/* Single-Row Navigation Bar + Discovery Trending Strip */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative max-w-full">
                <div className="inline-flex max-w-full items-center rounded-xl bg-white border border-slate-200 p-1 pr-7 sm:pr-1 text-xs font-bold shadow-xs overflow-x-auto scrollbar-none">
                  <button
                    ref={(el) => {
                      tabBtnRefs.current.overview = el;
                    }}
                    type="button"
                    onClick={() => switchTab("overview")}
                    aria-current={tab === "overview" ? "page" : undefined}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 whitespace-nowrap transition-colors duration-100 ${
                      tab === "overview"
                        ? "bg-[#181C2E] text-white shadow-xs"
                        : "bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-[#181C2E]"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Overview
                  </button>
                  <button
                    ref={(el) => {
                      tabBtnRefs.current.compare = el;
                    }}
                    type="button"
                    onClick={() => switchTab("compare")}
                    aria-current={tab === "compare" ? "page" : undefined}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 whitespace-nowrap transition-colors duration-100 ${
                      tab === "compare"
                        ? "bg-[#181C2E] text-white shadow-xs"
                        : "bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-[#181C2E]"
                    }`}
                  >
                    <Scale className="h-3.5 w-3.5" />
                    {compareQueue.length > 0
                      ? `Compare (${compareQueue.length})`
                      : "Compare"}
                  </button>
                  <button
                    ref={(el) => {
                      tabBtnRefs.current.wallet = el;
                    }}
                    type="button"
                    onClick={() => switchTab("wallet")}
                    aria-current={tab === "wallet" ? "page" : undefined}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 whitespace-nowrap transition-colors duration-100 ${
                      tab === "wallet"
                        ? "bg-[#181C2E] text-white shadow-xs"
                        : "bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-[#181C2E]"
                    }`}
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Wallet Audit
                  </button>
                  <button
                    ref={(el) => {
                      tabBtnRefs.current.token = el;
                    }}
                    type="button"
                    onClick={() => switchTab("token")}
                    aria-current={tab === "token" ? "page" : undefined}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 whitespace-nowrap transition-colors duration-100 ${
                      tab === "token"
                        ? "bg-[#181C2E] text-white shadow-xs"
                        : "bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-[#181C2E]"
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Token Top 20
                  </button>
                  <button
                    ref={(el) => {
                      tabBtnRefs.current.watchlist = el;
                    }}
                    type="button"
                    onClick={() => switchTab("watchlist")}
                    aria-current={tab === "watchlist" ? "page" : undefined}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 whitespace-nowrap transition-colors duration-100 ${
                      tab === "watchlist"
                        ? "bg-[#181C2E] text-white shadow-xs"
                        : "bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-[#181C2E]"
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Watchlist ({initialIndex.cleanHumanWallets.length})
                  </button>
                  <button
                    ref={(el) => {
                      tabBtnRefs.current.log = el;
                    }}
                    type="button"
                    onClick={() => switchTab("log")}
                    aria-current={tab === "log" ? "page" : undefined}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 whitespace-nowrap transition-colors duration-100 ${
                      tab === "log"
                        ? "bg-[#181C2E] text-white shadow-xs"
                        : "bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-[#181C2E]"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Scan Log (30)
                  </button>
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none sm:hidden absolute inset-y-1 right-1 w-8 rounded-r-lg bg-gradient-to-l from-white via-white/85 to-transparent"
                />
              </div>

              <span className="hidden lg:inline-flex items-center gap-2 text-[11px] font-semibold text-slate-400">
                CoinGecko API · Solana RPC · Jupiter v1
              </span>
            </div>

            {tab === "token" && trending.length > 0 ? (
              <div className="relative">
                <div className="flex items-center gap-1.5 overflow-x-auto pr-10 pb-0.5 scrollbar-none">
                  <span className="inline-flex items-center gap-1 shrink-0 text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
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
                        className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition tabular-nums ${
                          active
                            ? "border-[#4F5BFF] bg-[#EEF0FF] text-[#4F5BFF]"
                            : "border-slate-200 bg-white text-[#181C2E] hover:border-[#4F5BFF]"
                        }`}
                      >
                        <span>{formatTicker(item.symbol)}</span>
                        <span className="text-[10px] font-medium text-slate-400">
                          Vol {formatCompactUsd(item.h24VolumeUsd)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#F4F5F9] via-[#F4F5F9]/85 to-transparent"
                />
              </div>
            ) : null}
          </section>

          {/* Queued Compare Selection Strip */}
          {compareQueue.length > 0 && tab !== "compare" ? (
            <div className="ceramic-card rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 border border-indigo-200/80 bg-[#FAFBFF]">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-[#4F5BFF]">
                  <Scale className="h-3.5 w-3.5" /> Compare Queue ({compareQueue.length}/3):
                </span>
                {compareQueue.map((addr) => (
                  <span
                    key={addr}
                    className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#181C2E]"
                  >
                    {addr.slice(0, 5)}...{addr.slice(-4)}
                    <button
                      type="button"
                      onClick={() => toggleCompareWallet(addr)}
                      aria-label={`Remove ${addr} from compare queue`}
                      className="text-slate-400 hover:text-rose-600"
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
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => openCompareWith(compareQueue)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#4F5BFF] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#3E4AE8] transition"
                >
                  Compare Selected ({compareQueue.length}/3) &rarr;
                </button>
              </div>
            </div>
          ) : null}

          {/* Active Workspace (strictly hides stale results whenever error != null) */}
          {loading ? (
            <div className="ceramic-card rounded-[22px] p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-[#4F5BFF]" />
              <p className="text-sm font-semibold">
                {demoMode
                  ? "Loading verified CoinGecko snapshot..."
                  : "Running live CoinGecko + Solana RPC pre-trade checks..."}
              </p>
            </div>
          ) : error ? (
            <div className="ceramic-card rounded-[22px] border border-rose-200 bg-rose-50/70 p-6 space-y-4">
              <p className="text-sm font-bold text-rose-800">{error}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void executeAudit("token", FEATURED_STONK_TOKEN)}
                  className="rounded-xl bg-[#4F5BFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#3E4AE8] transition"
                >
                  Check Coin: $STONK
                </button>
                <button
                  type="button"
                  onClick={() => void executeAudit("wallet", FEATURED_HUMAN_WALLET)}
                  className="rounded-xl border border-emerald-200 bg-white px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50 transition"
                >
                  Check Wallet: Human Whale
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("watchlist")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                >
                  <Users className="h-3.5 w-3.5" />
                  Browse Watchlist ({initialIndex.cleanHumanWallets.length})
                </button>
              </div>
            </div>
          ) : tab === "overview" ? (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="ceramic-card rounded-[22px] p-5 flex flex-col justify-between gap-4 border border-slate-200/80">
                  <div className="space-y-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF0FF] text-[#4F5BFF]">
                      <Scale className="h-4.5 w-4.5" />
                    </span>
                    <h2 className="text-base font-extrabold text-[#181C2E]">
                      Compare Copyability
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Paste 2 or 3 Solana wallets or .sol domains to simulate +10s to +3m 1m-OHLCV fill drag, check max safe copy size, and rank human survivability.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => switchTab("compare")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F5BFF] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#3E4AE8] transition"
                    >
                      Open Compare
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openCompareWith(defaultShowdownAddrs, {
                          preferSnapshot: true,
                        })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                    >
                      Load Sample
                    </button>
                  </div>
                </div>

                <div className="ceramic-card rounded-[22px] p-5 flex flex-col justify-between gap-4 border border-slate-200/80">
                  <div className="space-y-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <Wallet className="h-4.5 w-4.5" />
                    </span>
                    <h2 className="text-base font-extrabold text-[#181C2E]">
                      Audit Wallet &amp; Relayers
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Verify +2s/+5s/+10s tick fills, inspect priority fees &amp; Jito tips on Solana RPC, and unmask shared FOMO relayers before copying.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void executeAudit("wallet", FEATURED_HUMAN_WALLET)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#181C2E] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4F5BFF] transition"
                    >
                      Inspect Human Whale
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void executeAudit("wallet", FEATURED_RELAYER_WALLET)
                      }
                      className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition"
                    >
                      Inspect Relayer
                    </button>
                  </div>
                </div>

                <div className="ceramic-card rounded-[22px] p-5 flex flex-col justify-between gap-4 border border-slate-200/80">
                  <div className="space-y-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                      <ShieldCheck className="h-4.5 w-4.5" />
                    </span>
                    <h2 className="text-base font-extrabold text-[#181C2E]">
                      Token &amp; xStocks Desk
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Screen Top-20 PnL copyability, cross-pool &amp; global RWA dispersion, live Jupiter v1 quote impact at $500 to $5k, and issuer controls on tokenized US stocks.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void executeAudit("token", FEATURED_STONK_TOKEN)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#181C2E] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4F5BFF] transition"
                    >
                      Audit $STONK Pool
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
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
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                    >
                      {demoMode ? "Audit $SPCXx" : "Audit $NVDAx"}
                    </button>
                  </div>
                </div>
              </div>

              <section className="rounded-[22px] bg-[#0D111F] text-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
                <div className="space-y-1 max-w-2xl">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#9AA3FF]">
                    Solana Reality Index
                  </p>
                  <p className="text-sm font-semibold text-white">
                    Across {initialIndex.meta.tokensAnalyzed} audited Solana pools (Dec 3 snapshot),{" "}
                    <span className="text-amber-300 font-extrabold">
                      {initialIndex.cohorts.all_30.uncopyablePnlPct.toFixed(1)}%
                    </span>{" "}
                    of Top-20 wallet PnL falls outside Parallax&apos;s human-copyable heuristic (bots, relayers, arb, or non-DEX/unbought flows;{" "}
                    {initialIndex.cohorts.memes_17.uncopyablePnlPct.toFixed(1)}% across{" "}
                    {initialIndex.cohorts.memes_17.tokenCount} pure memecoins).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <div className="rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-center tabular-nums">
                    <div className="text-sm font-extrabold text-white">
                      {initialIndex.meta.tokensAnalyzed}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-300">
                      Pools Audited
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-center tabular-nums">
                    <div className="text-sm font-extrabold text-emerald-300">
                      {initialIndex.cleanHumanWallets.length}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-300">
                      Watchlist Candidates
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab("watchlist")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-[#181C2E] hover:bg-[#EEF0FF] hover:text-[#4F5BFF] transition"
                  >
                    <Users className="h-3.5 w-3.5" />
                    Browse Watchlist ({initialIndex.cleanHumanWallets.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab("log")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/15 transition"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Scan Log
                  </button>
                </div>
              </section>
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
              onInspectWallet={handleInspectWallet}
              onSyncQueue={handleSyncQueue}
            />
          ) : tab === "watchlist" ? (
            <CleanWalletsView
              summary={initialIndex}
              demoMode={demoMode}
              onSelectToken={(addr) => void executeAudit("token", addr)}
              onSelectWallet={(addr) => void executeAudit("wallet", addr)}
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
              onSelectWallet={(addr) => void executeAudit("wallet", addr)}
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
              onSelectWallet={(addr) => void executeAudit("wallet", addr)}
              onAppendXray={(trace) => {
                tokenXrayRef.current = [trace, ...tokenXrayRef.current];
                setXrayTraces((prev) => [trace, ...prev]);
              }}
              compareQueue={compareQueue}
              onToggleCompare={toggleCompareWallet}
            />
          ) : tab === "wallet" && walletAudit ? (
            <WalletAuditView
              key={walletAudit.walletAddress}
              audit={walletAudit}
              demoMode={demoMode}
              isSnapshot={walletIsSnapshot}
              onRefreshLive={() =>
                void executeAudit("wallet", walletAudit.walletAddress, true)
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
            <div className="ceramic-card rounded-[22px] p-10 text-center space-y-3">
              <p className="text-sm font-bold text-[#181C2E]">
                Paste any Solana token or wallet above, or pick an example to inspect it.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void executeAudit("token", FEATURED_STONK_TOKEN)}
                  className="rounded-xl bg-[#EEF0FF] px-4 py-2 text-xs font-bold text-[#4F5BFF] hover:bg-[#4F5BFF] hover:text-white transition"
                >
                  Check Coin: $STONK
                </button>
                <button
                  type="button"
                  onClick={() => void executeAudit("wallet", FEATURED_HUMAN_WALLET)}
                  className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-600 hover:text-white transition"
                >
                  Check Wallet: Human Whale
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("watchlist")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                >
                  <Users className="h-3.5 w-3.5" />
                  Browse Watchlist ({initialIndex.cleanHumanWallets.length})
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Institutional 3-Column Footer */}
      <footer className="mt-10 border-t border-white/10 bg-[#0D111F] text-[#C7CEEC]">
        <div className="mx-auto max-w-6xl px-4 sm:px-5 py-8 space-y-6">
          <div className="grid gap-6 md:grid-cols-[1.4fr_1fr_1fr]">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <ParallaxLogo size={30} />
                <span className="text-base font-extrabold tracking-tight text-white">
                  Parallax
                </span>
              </div>
              <p className="text-xs text-[#C7CEEC] leading-relaxed max-w-sm">
                Copy-trade forensics for Solana. Measure delay drag and unmask
                shared app relayers before following any wallet.
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/12 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                Read-Only · Zero Signing
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-white">
                Product &amp; Audit
              </div>
              <ul className="space-y-1.5">
                <li>
                  <button
                    type="button"
                    onClick={() => switchTab("compare")}
                    className="hover:text-white transition"
                  >
                    Compare Wallets
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => switchTab("wallet")}
                    className="hover:text-white transition"
                  >
                    Wallet Audit
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => switchTab("token")}
                    className="hover:text-white transition"
                  >
                    Token Top 20
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => switchTab("watchlist")}
                    className="hover:text-white transition"
                  >
                    Watchlist ({initialIndex.cleanHumanWallets.length})
                  </button>
                </li>
                <li>
                  <Link href="/method" className="text-[#9AA3FF] hover:text-white transition">
                    Methodology
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setXrayOpen(true)}
                    className="inline-flex items-center gap-1 hover:text-white transition"
                  >
                    <Radar className="h-3 w-3 text-emerald-300" />
                    <span>
                      {xrayTraces.length > 0
                        ? `API Trace (${xrayTraces.length})`
                        : "API Trace"}
                    </span>
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2 text-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-white">
                Data Provenance
              </div>
              <ul className="space-y-1.5 text-[#C7CEEC]">
                <li>CoinGecko Onchain API (1m OHLCV &amp; PnL)</li>
                <li>Solana Mainnet RPC (ATA &amp; Co-Signers)</li>
                <li>
                  Snapshot v{initialIndex.meta.methodologyVersion} ·{" "}
                  {initialIndex.meta.tokensAnalyzed} Pools Audited
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[11px] text-[#9BA5CC]">
            <span>Data by CoinGecko API · Built for Solana Copy-Traders</span>
            <span>
              Deterministic heuristics filter traps but cannot predict future prices · Not financial advice.
            </span>
          </div>
        </div>
      </footer>

      <ApiXrayDrawer
        open={xrayOpen}
        onClose={() => setXrayOpen(false)}
        traces={xrayTraces}
      />
    </div>
  );
}
