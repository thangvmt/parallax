"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Layers,
  Loader2,
  Radar,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import type { ApiXrayTrace } from "@/lib/coingecko-types";
import {
  type TokenAuditResult,
  type WalletAuditResult,
} from "@/lib/forensics";
import type { RealityIndexSummary } from "@/lib/reality-index";
import { ApiXrayDrawer } from "./ApiXrayDrawer";
import { CleanWalletsView } from "./CleanWalletsView";
import { RealityIndexView } from "./RealityIndexView";
import { TokenAuditView } from "./TokenAuditView";
import { WalletAuditView } from "./WalletAuditView";

const FEATURED_STONK_TOKEN = "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx";
const FEATURED_FARTCOIN_TOKEN = "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump";
const FEATURED_HUMAN_WALLET = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
const FEATURED_RELAYER_WALLET = "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51";

interface ParallaxAppProps {
  initialIndex: RealityIndexSummary;
  initialServerMode: "live" | "demo";
}

type ActiveTab = "clean" | "check" | "log";

export function ParallaxApp({
  initialIndex,
  initialServerMode,
}: ParallaxAppProps) {
  const searchParams = useSearchParams();

  const initialWallet = searchParams.get("wallet")?.trim() || "";
  const initialToken = searchParams.get("token")?.trim() || "";
  const initialAuditKind: "token" | "wallet" | null = initialWallet
    ? "wallet"
    : initialToken
      ? "token"
      : null;

  const [tab, setTab] = useState<ActiveTab>(initialAuditKind ? "check" : "clean");
  const [checkKind, setCheckKind] = useState<"token" | "wallet" | null>(
    initialAuditKind
  );
  const [inputAddress, setInputAddress] = useState<string>(
    initialWallet || initialToken || ""
  );
  const [tokenAudit, setTokenAudit] = useState<TokenAuditResult | null>(null);
  const [walletAudit, setWalletAudit] = useState<WalletAuditResult | null>(null);
  const [xrayTraces, setXrayTraces] = useState<ApiXrayTrace[]>([]);
  const [xrayOpen, setXrayOpen] = useState(false);
  const [demoMode, setDemoMode] = useState(initialServerMode === "demo");
  const [loading, setLoading] = useState(initialAuditKind !== null);
  const [error, setError] = useState<string | null>(null);

  const activeAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(false);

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
    (kind: "token" | "wallet" | null, value?: string) => {
      if (typeof window === "undefined") return;
      const url = new URL(window.location.href);
      url.searchParams.delete("token");
      url.searchParams.delete("wallet");
      if (kind && value) {
        url.searchParams.set(kind, value);
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    },
    []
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

  const switchTab = useCallback(
    (nextTab: ActiveTab) => {
      if (nextTab !== "check") {
        activeAbortRef.current?.abort();
        setLoading(false);
        setError(null);
        syncUrlQuery(null);
      }
      setTab(nextTab);
    },
    [syncUrlQuery]
  );

  const executeAudit = useCallback(
    async (
      targetMode: "token" | "wallet",
      address: string,
      pushUrl = true
    ) => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      setLoading(true);
      setError(null);
      setTab("check");
      setCheckKind(targetMode);
      setInputAddress(address);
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
        if (targetMode === "wallet") {
          setWalletAudit(json.audit as WalletAuditResult);
        } else {
          setTokenAudit(json.audit as TokenAuditResult);
        }
        setXrayTraces(json.xray ?? []);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Failed to run check.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [applyModeFromResponse, syncUrlQuery]
  );

  // Check health on mount so static pages always sync live vs demo banner accurately
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/health");
        if (!res.ok || !active) return;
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

  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;
    if (!initialAuditKind) return;

    const targetAddr = initialWallet || initialToken;
    if (!targetAddr) return;

    let cancelled = false;
    const controller = new AbortController();
    activeAbortRef.current = controller;

    (async () => {
      try {
        const endpoint =
          initialAuditKind === "wallet"
            ? `/api/audit/wallet?address=${encodeURIComponent(targetAddr)}`
            : `/api/audit/token?address=${encodeURIComponent(targetAddr)}`;
        const res = await fetch(endpoint, { signal: controller.signal });
        const json = (await res.json()) as {
          audit?: TokenAuditResult | WalletAuditResult;
          xray?: ApiXrayTrace[];
          mode?: "live" | "demo";
          demoMode?: boolean;
          error?: string;
        };
        if (cancelled || controller.signal.aborted) return;
        applyModeFromResponse(json);
        if (!res.ok || !json.audit) {
          throw new Error(json.error || "Failed to load Solana check.");
        }
        if (initialAuditKind === "wallet") {
          setWalletAudit(json.audit as WalletAuditResult);
        } else {
          setTokenAudit(json.audit as TokenAuditResult);
        }
        setXrayTraces(json.xray ?? []);
      } catch (err) {
        if (!cancelled && !controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Failed to run check.");
        }
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [applyModeFromResponse, initialAuditKind, initialWallet, initialToken]);

  async function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = inputAddress.trim();
    if (!trimmed) {
      return;
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setLoading(true);
    setError(null);
    setTab("check");
    try {
      const res = await fetch(
        `/api/resolve?address=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal }
      );
      const json = (await res.json()) as {
        kind?: "token" | "wallet";
        mode?: "live" | "demo";
        demoMode?: boolean;
        error?: string;
      };
      if (controller.signal.aborted) return;
      applyModeFromResponse(json);
      if (!res.ok || !json.kind) {
        throw new Error(json.error || "Invalid Solana address.");
      }
      await executeAudit(json.kind, trimmed, true);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          err instanceof Error ? err.message : "Failed to resolve address."
        );
        setLoading(false);
      }
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <div>
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#F4F5F9]/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-5 py-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => switchTab("clean")}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#181C2E] font-mono text-sm font-bold text-white shadow-xs hover:bg-[#4F5BFF] transition"
                title="Parallax Clean Wallets"
              >
                P/
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => switchTab("clean")}
                    className="text-base font-extrabold tracking-tight text-[#181C2E] hover:text-[#4F5BFF] transition"
                  >
                    Parallax
                  </button>
                  <span className="hidden sm:inline-block rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#4F5BFF]">
                    Solana Pre-Trade Check
                  </span>
                  {demoMode ? (
                    <span className="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                      Demo
                    </span>
                  ) : null}
                </div>
                <p className="hidden sm:block text-[11px] font-medium text-slate-500">
                  Check a coin before buying, or a wallet before copying
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/method"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Method</span>
              </Link>

              <button
                type="button"
                onClick={() => setXrayOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#181C2E] px-3 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#252B46] transition"
              >
                <Radar className="h-3.5 w-3.5 text-[#818CF8]" />
                <span>API X-Ray ({xrayTraces.length})</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 sm:px-5 py-6 space-y-5">
          {/* Action-First Search Header */}
          <section className="space-y-3.5">
            <div className="max-w-3xl">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] leading-tight">
                <span className="text-[#181C2E]">
                  Check any Solana coin before buying, or any wallet before copying.
                </span>
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Catches micro-buy maker bots, ticker clones, non-DEX transfer dumpers, shared app relayers, and 1-hit wonder PnL.
              </p>
            </div>

            <form
              onSubmit={handleSearchSubmit}
              className="ceramic-card rounded-2xl p-2 flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1 flex items-center">
                <Search className="h-4 w-4 text-slate-400 ml-3 shrink-0" />
                <input
                  type="text"
                  value={inputAddress}
                  onChange={(e) => setInputAddress(e.target.value)}
                  placeholder="Paste any Solana token mint or wallet address..."
                  className="w-full bg-transparent px-3 py-2.5 font-mono text-xs sm:text-sm text-[#181C2E] placeholder:text-slate-400 focus:outline-none"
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

            {/* Quick Try Presets + Navigation Tabs */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                  <Sparkles className="h-3.5 w-3.5 text-[#4F5BFF]" /> Quick try:
                </span>
                <button
                  type="button"
                  onClick={() => void executeAudit("token", FEATURED_STONK_TOKEN)}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-[#181C2E] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                >
                  Coin: $STONK
                </button>
                <button
                  type="button"
                  onClick={() => void executeAudit("token", FEATURED_FARTCOIN_TOKEN)}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-[#181C2E] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                >
                  Coin: $Fartcoin
                </button>
                <button
                  type="button"
                  onClick={() => void executeAudit("wallet", FEATURED_HUMAN_WALLET)}
                  className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-600 hover:text-white transition"
                >
                  Wallet: Human Whale
                </button>
                <button
                  type="button"
                  onClick={() => void executeAudit("wallet", FEATURED_RELAYER_WALLET)}
                  className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-800 hover:bg-rose-600 hover:text-white transition"
                >
                  Wallet: FOMO Relayer
                </button>
              </div>

              <div className="flex items-center rounded-xl bg-white border border-slate-200 p-1 text-xs font-bold shadow-xs self-start">
                <button
                  type="button"
                  onClick={() => switchTab("clean")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    tab === "clean"
                      ? "bg-[#181C2E] text-white"
                      : "text-slate-600 hover:text-[#181C2E]"
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Clean Wallets ({initialIndex.cleanHumanWallets.length})
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("check")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    tab === "check"
                      ? "bg-[#181C2E] text-white"
                      : "text-slate-600 hover:text-[#181C2E]"
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Check Result
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("log")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    tab === "log"
                      ? "bg-[#181C2E] text-white"
                      : "text-slate-600 hover:text-[#181C2E]"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  30-Pool Scan Log
                </button>
              </div>
            </div>
          </section>

          {/* Error Banner */}
          {error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-800">
              {error}
            </div>
          ) : null}

          {/* Active Workspace */}
          {loading ? (
            <div className="ceramic-card rounded-[22px] p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-[#4F5BFF]" />
              <p className="text-sm font-semibold">
                {demoMode
                  ? "Loading verified CoinGecko snapshot..."
                  : "Running live CoinGecko + Solana RPC pre-trade checks..."}
              </p>
            </div>
          ) : tab === "clean" ? (
            <CleanWalletsView
              summary={initialIndex}
              demoMode={demoMode}
              onSelectToken={(addr) => void executeAudit("token", addr)}
              onSelectWallet={(addr) => void executeAudit("wallet", addr)}
              onOpenScanLog={() => switchTab("log")}
            />
          ) : tab === "log" ? (
            <RealityIndexView
              summary={initialIndex}
              demoMode={demoMode}
              demoWalletAddresses={demoWalletAddresses}
              onSelectToken={(addr) => void executeAudit("token", addr)}
              onSelectWallet={(addr) => void executeAudit("wallet", addr)}
            />
          ) : checkKind === "token" && tokenAudit ? (
            <TokenAuditView
              audit={tokenAudit}
              demoMode={demoMode}
              demoWalletAddresses={demoWalletAddresses}
              onSelectWallet={(addr) => void executeAudit("wallet", addr)}
            />
          ) : checkKind === "wallet" && walletAudit ? (
            <WalletAuditView
              audit={walletAudit}
              demoMode={demoMode}
              onSelectToken={(mint) => void executeAudit("token", mint)}
              onSelectWallet={(addr) => void executeAudit("wallet", addr)}
            />
          ) : (
            <div className="ceramic-card rounded-[22px] p-10 text-center space-y-3">
              <p className="text-sm font-bold text-[#181C2E]">
                Paste any Solana token or wallet above, or pick a Quick try example to inspect it.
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
                  onClick={() => switchTab("clean")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                >
                  <Users className="h-3.5 w-3.5" />
                  Back to Clean Wallets ({initialIndex.cleanHumanWallets.length})
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Attribution Footer */}
      <footer className="border-t border-slate-200/80 bg-white/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-4 text-xs text-slate-500">
          <span>
            <strong className="text-slate-700">Data by CoinGecko API</strong> ·
            Solana Pre-Trade Check ·{" "}
            <Link
              href="/method"
              className="text-[#4F5BFF] hover:underline font-semibold"
            >
              Methodology
            </Link>
          </span>
          <span>
            Heuristics filter traps but cannot predict future prices · Not financial advice.
          </span>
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
