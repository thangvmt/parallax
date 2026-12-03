"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Flame,
  Layers,
  Loader2,
  Radar,
  Search,
  Wallet,
} from "lucide-react";
import type { ApiXrayTrace } from "@/lib/coingecko-types";
import {
  type TokenAuditResult,
  type WalletAuditResult,
  formatCompactUsd,
} from "@/lib/forensics";
import type { RealityIndexSummary } from "@/lib/reality-index";
import type { TrendingPoolToken } from "@/app/api/trending/route";
import { ApiXrayDrawer } from "./ApiXrayDrawer";
import { RealityIndexView } from "./RealityIndexView";
import { TokenAuditView } from "./TokenAuditView";
import { WalletAuditView } from "./WalletAuditView";

const DEFAULT_TOKEN_ADDRESS = "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx"; // STONK
const FEATURED_HUMAN_WALLET = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq"; // STONK #6

interface ParallaxAppProps {
  initialIndex: RealityIndexSummary;
  initialServerMode: "live" | "demo";
}

export function ParallaxApp({
  initialIndex,
  initialServerMode,
}: ParallaxAppProps) {
  const searchParams = useSearchParams();

  const initialWallet = searchParams.get("wallet")?.trim() || "";
  const initialToken = searchParams.get("token")?.trim() || "";
  const initialMode: "index" | "token" | "wallet" = initialWallet
    ? "wallet"
    : initialToken
      ? "token"
      : "index";
  const initialInput =
    initialWallet || initialToken || DEFAULT_TOKEN_ADDRESS;

  const [mode, setMode] = useState<"index" | "token" | "wallet">(initialMode);
  const [inputAddress, setInputAddress] = useState<string>(initialInput);
  const [trending, setTrending] = useState<TrendingPoolToken[]>([]);
  const [tokenAudit, setTokenAudit] = useState<TokenAuditResult | null>(null);
  const [walletAudit, setWalletAudit] = useState<WalletAuditResult | null>(null);
  const [xrayTraces, setXrayTraces] = useState<ApiXrayTrace[]>([]);
  const [xrayOpen, setXrayOpen] = useState(false);
  const [demoMode, setDemoMode] = useState(initialServerMode === "demo");
  const [loading, setLoading] = useState(initialMode !== "index");
  const [error, setError] = useState<string | null>(null);

  const activeAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(false);

  const syncUrlQuery = useCallback(
    (nextMode: "index" | "token" | "wallet", value?: string) => {
      if (typeof window === "undefined") return;
      const url = new URL(window.location.href);
      url.searchParams.delete("token");
      url.searchParams.delete("wallet");
      if (nextMode !== "index" && value) {
        url.searchParams.set(nextMode, value);
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    },
    []
  );

  const switchToIndex = useCallback(() => {
    activeAbortRef.current?.abort();
    setLoading(false);
    setError(null);
    setMode("index");
    syncUrlQuery("index");
  }, [syncUrlQuery]);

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
      setMode(targetMode);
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
          demoMode?: boolean;
          error?: string;
        };
        if (controller.signal.aborted) return;
        if (!res.ok || !json.audit) {
          throw new Error(
            json.error ||
              `Failed to audit Solana ${targetMode === "wallet" ? "wallet" : "token"}.`
          );
        }
        if (typeof json.demoMode === "boolean") {
          setDemoMode(json.demoMode);
        }
        if (targetMode === "wallet") {
          setWalletAudit(json.audit as WalletAuditResult);
        } else {
          setTokenAudit(json.audit as TokenAuditResult);
        }
        setXrayTraces(json.xray ?? []);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Failed to run audit.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [syncUrlQuery]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/trending");
        if (!res.ok) return;
        const json = (await res.json()) as {
          items?: TrendingPoolToken[];
          demoMode?: boolean;
        };
        if (active) {
          if (typeof json.demoMode === "boolean") {
            setDemoMode(json.demoMode);
          }
          if (Array.isArray(json.items)) {
            setTrending(json.items);
          }
        }
      } catch {
        // Progressive enhancement only
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;
    if (initialMode === "index") return;

    const targetAddr = initialWallet || initialToken;
    if (!targetAddr) return;

    let cancelled = false;
    const controller = new AbortController();
    activeAbortRef.current = controller;

    (async () => {
      try {
        const endpoint =
          initialMode === "wallet"
            ? `/api/audit/wallet?address=${encodeURIComponent(targetAddr)}`
            : `/api/audit/token?address=${encodeURIComponent(targetAddr)}`;
        const res = await fetch(endpoint, { signal: controller.signal });
        const json = (await res.json()) as {
          audit?: TokenAuditResult | WalletAuditResult;
          xray?: ApiXrayTrace[];
          demoMode?: boolean;
          error?: string;
        };
        if (cancelled || controller.signal.aborted) return;
        if (!res.ok || !json.audit) {
          throw new Error(json.error || "Failed to load Solana audit.");
        }
        if (typeof json.demoMode === "boolean") {
          setDemoMode(json.demoMode);
        }
        if (initialMode === "wallet") {
          setWalletAudit(json.audit as WalletAuditResult);
        } else {
          setTokenAudit(json.audit as TokenAuditResult);
        }
        setXrayTraces(json.xray ?? []);
      } catch (err) {
        if (!cancelled && !controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Failed to run audit.");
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
  }, [initialMode, initialWallet, initialToken]);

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
    try {
      const res = await fetch(
        `/api/resolve?address=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal }
      );
      const json = (await res.json()) as {
        kind?: "token" | "wallet";
        demoMode?: boolean;
        error?: string;
      };
      if (controller.signal.aborted) return;
      if (!res.ok || !json.kind) {
        throw new Error(json.error || "Invalid Solana address.");
      }
      if (typeof json.demoMode === "boolean") {
        setDemoMode(json.demoMode);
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
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={switchToIndex}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#181C2E] font-mono text-sm font-bold text-white shadow-xs hover:bg-[#4F5BFF] transition"
                title="Parallax Reality Index"
              >
                P/
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={switchToIndex}
                    className="text-base font-extrabold tracking-tight text-[#181C2E] hover:text-[#4F5BFF] transition"
                  >
                    Parallax
                  </button>
                  <span className="hidden sm:inline-block rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#4F5BFF]">
                    Solana Forensics
                  </span>
                  {demoMode ? (
                    <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                      Zero-Key Demo
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] font-medium text-slate-500">
                  Leaderboard &amp; Copy-Trade Reality Checker
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/method"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Method
              </Link>

              <button
                type="button"
                onClick={() => void executeAudit("wallet", FEATURED_HUMAN_WALLET)}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
              >
                <Wallet className="h-3.5 w-3.5" />
                Sample Whale
              </button>

              <button
                type="button"
                onClick={() => setXrayOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#181C2E] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#252B46] transition"
              >
                <Radar className="h-3.5 w-3.5 text-[#818CF8]" />
                API X-Ray ({xrayTraces.length})
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-5 py-8 space-y-6">
          {/* Headline + Search */}
          <section className="space-y-4">
            <div className="max-w-3xl">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.035em] leading-[1.08]">
                <span className="text-[#181C2E] block">
                  Leaderboard PnL is not the trader you think.
                </span>
                <span className="text-[#4F5BFF] block">
                  Strip bots and dumpers before you copy.
                </span>
              </h1>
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
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={switchToIndex}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                      mode === "index"
                        ? "bg-white text-[#181C2E] shadow-xs"
                        : "text-slate-500 hover:text-[#181C2E]"
                    }`}
                  >
                    <Layers className="h-3 w-3" />
                    Index
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("token");
                      setError(null);
                      if (tokenAudit) {
                        setInputAddress(tokenAudit.tokenAddress);
                      } else {
                        setInputAddress(DEFAULT_TOKEN_ADDRESS);
                      }
                    }}
                    className={`rounded-lg px-3 py-1.5 transition ${
                      mode === "token"
                        ? "bg-white text-[#181C2E] shadow-xs"
                        : "text-slate-500 hover:text-[#181C2E]"
                    }`}
                  >
                    Token Audit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("wallet");
                      setError(null);
                      if (walletAudit) {
                        setInputAddress(walletAudit.walletAddress);
                      } else {
                        setInputAddress(FEATURED_HUMAN_WALLET);
                      }
                    }}
                    className={`rounded-lg px-3 py-1.5 transition ${
                      mode === "wallet"
                        ? "bg-white text-[#181C2E] shadow-xs"
                        : "text-slate-500 hover:text-[#181C2E]"
                    }`}
                  >
                    Wallet Replay
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F5BFF] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#3E4AE8] disabled:opacity-60 transition"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Audit"
                  )}
                </button>
              </div>
            </form>

            {/* Trending Quick-Pick Strip */}
            {trending.length > 0 ? (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <span className="inline-flex items-center gap-1 shrink-0 text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                  <Flame className="h-3.5 w-3.5 text-orange-500" /> Trending
                  Solana:
                </span>
                {trending.map((item) => {
                  const active =
                    mode === "token" &&
                    tokenAudit?.tokenAddress === item.tokenAddress;
                  return (
                    <button
                      key={item.tokenAddress}
                      type="button"
                      onClick={() =>
                        void executeAudit("token", item.tokenAddress)
                      }
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition tabular-nums ${
                        active
                          ? "border-[#4F5BFF] bg-[#EEF0FF] text-[#4F5BFF]"
                          : "border-slate-200 bg-white text-[#181C2E] hover:border-slate-300"
                      }`}
                    >
                      <span>${item.symbol}</span>
                      <span className="text-[11px] font-medium text-slate-400">
                        {formatCompactUsd(item.h24VolumeUsd)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </section>

          {/* Error Banner */}
          {error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-800">
              {error}
            </div>
          ) : null}

          {/* Content Area */}
          {loading ? (
            <div className="ceramic-card rounded-[22px] p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-[#4F5BFF]" />
              <p className="text-sm font-semibold">
                {demoMode
                  ? "Loading verified CoinGecko snapshot..."
                  : "Querying live CoinGecko Analyst onchain endpoints..."}
              </p>
            </div>
          ) : mode === "index" ? (
            <RealityIndexView
              summary={initialIndex}
              onSelectToken={(addr) => void executeAudit("token", addr)}
              onSelectWallet={(addr) => void executeAudit("wallet", addr)}
            />
          ) : mode === "token" && tokenAudit ? (
            <TokenAuditView
              audit={tokenAudit}
              onSelectWallet={(addr) => void executeAudit("wallet", addr)}
            />
          ) : mode === "wallet" && walletAudit ? (
            <WalletAuditView
              audit={walletAudit}
              onSelectToken={(mint) => void executeAudit("token", mint)}
            />
          ) : (
            <div className="ceramic-card rounded-[22px] p-10 text-center space-y-3">
              <p className="text-sm font-bold text-[#181C2E]">
                {mode === "wallet"
                  ? "Paste any Solana wallet address above (or click Sample Whale) to simulate copy-trade latency."
                  : "Paste any Solana token mint above (or pick a trending pool) to audit its Top Traders."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {mode === "wallet" ? (
                  <button
                    type="button"
                    onClick={() =>
                      void executeAudit("wallet", FEATURED_HUMAN_WALLET)
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#EEF0FF] px-4 py-2 text-xs font-bold text-[#4F5BFF] hover:bg-[#4F5BFF] hover:text-white transition"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Load Sample Whale ({FEATURED_HUMAN_WALLET.slice(0, 4)}...
                    {FEATURED_HUMAN_WALLET.slice(-4)})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void executeAudit("token", DEFAULT_TOKEN_ADDRESS)
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#EEF0FF] px-4 py-2 text-xs font-bold text-[#4F5BFF] hover:bg-[#4F5BFF] hover:text-white transition"
                  >
                    Inspect $STONK Top Traders
                  </button>
                )}
                <button
                  type="button"
                  onClick={switchToIndex}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Back to 30-Pool Reality Index
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Attribution Footer */}
      <footer className="border-t border-slate-200/80 bg-white/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs text-slate-500">
          <span>
            <strong className="text-slate-700">Data by CoinGecko API</strong> ·
            Built for Long Tail Hackathon on Solana ·{" "}
            <Link href="/method" className="text-[#4F5BFF] hover:underline font-semibold">
              Methodology
            </Link>
          </span>
          <span>
            Scores &amp; delay simulations are Parallax heuristics ·
            Informational only, not financial advice.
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
