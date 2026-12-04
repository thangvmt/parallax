"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Filter,
  Layers,
  Users,
} from "lucide-react";
import {
  buildGmgnWalletUrl,
  buildSolscanAccountUrl,
  formatCompactUsd,
  formatTicker,
} from "@/lib/forensics";
import type { CleanHumanWalletRow, RealityIndexSummary } from "@/lib/reality-index";

interface CleanWalletsViewProps {
  summary: RealityIndexSummary;
  demoMode: boolean;
  onSelectToken: (tokenAddress: string) => void;
  onSelectWallet: (walletAddress: string) => void;
  onOpenScanLog: () => void;
  compareQueue?: string[];
  onToggleCompare?: (walletAddress: string) => void;
}

export function CleanWalletsView({
  summary,
  demoMode,
  onSelectToken,
  onSelectWallet,
  onOpenScanLog,
  compareQueue = [],
  onToggleCompare,
}: CleanWalletsViewProps) {
  const [onlyHolding, setOnlyHolding] = useState(false);
  const [hideTrump, setHideTrump] = useState(true);
  const [onlyMultiCoin, setOnlyMultiCoin] = useState(false);
  const [onlyMidSize, setOnlyMidSize] = useState(false);
  const [sortMode, setSortMode] = useState<"holding_first" | "pnl">("holding_first");
  const [copiedType, setCopiedType] = useState<"addresses" | "gmgn" | string | null>(null);

  const stats = summary.watchlistStats;
  const hasMultiCoin = summary.cleanHumanWallets.some((w) => w.tokenCount >= 2);

  const filteredWallets = useMemo(() => {
    const filtered = summary.cleanHumanWallets.filter((w) => {
      if (onlyHolding && !w.stillHolding) return false;
      if (hideTrump && w.isTrumpOnly) return false;
      if (onlyMultiCoin && w.tokenCount < 2) return false;
      if (onlyMidSize && w.totalRealizedPnlUsd >= 50_000) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortMode === "holding_first") {
        if (a.stillHolding !== b.stillHolding) {
          return a.stillHolding ? -1 : 1;
        }
        if (a.stillHolding && b.stillHolding) {
          const holdDiff =
            (b.remainingHoldingUsd ?? 0) - (a.remainingHoldingUsd ?? 0);
          if (holdDiff !== 0) return holdDiff;
        }
      }
      return b.totalRealizedPnlUsd - a.totalRealizedPnlUsd;
    });
  }, [
    summary.cleanHumanWallets,
    onlyHolding,
    hideTrump,
    onlyMultiCoin,
    onlyMidSize,
    sortMode,
  ]);

  async function copyText(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(tag);
      setTimeout(() => {
        setCopiedType((prev) => (prev === tag ? null : prev));
      }, 1_800);
    } catch {
      // Clipboard blocked in restricted context
    }
  }

  function handleCopyAddresses() {
    const text = filteredWallets.map((w) => w.address).join("\n");
    void copyText(text, "addresses");
  }

  function handleCopyGmgnJson() {
    const payload = filteredWallets.slice(0, 50).map((w) => ({
      address: w.address,
      name: `${formatTicker(w.bestSymbol)} (${w.stillHolding ? "Holding" : "Realized"} ${formatCompactUsd(w.totalRealizedPnlUsd)})`,
    }));
    void copyText(JSON.stringify(payload, null, 2), "gmgn");
  }

  return (
    <div className="space-y-4">
      {/* Compact Proof Banner + Action Export Strip */}
      <section className="ceramic-card rounded-[22px] p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              <Users className="h-3 w-3" />
              Snapshot Watchlist Candidates
            </span>
            <span className="text-[11px] font-medium text-slate-400">
              Snapshot {summary.meta.snapshotAt.slice(0, 10)}
              {stats.rpcVerifiedAt
                ? ` · RPC holdings verified ${stats.rpcVerifiedAt.slice(0, 10)}`
                : ""}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#181C2E] leading-snug">
            Filtered out{" "}
            <span className="text-rose-600">
              {stats.memesFlaggedSlots} flagged slots ({stats.memesUniqueFlaggedAddresses} unique addresses)
            </span>{" "}
            across {stats.watchlistPoolCount} meme &amp; protocol pools &rarr;{" "}
            <span className="text-emerald-700">
              {summary.cleanHumanWallets.length} watchlist candidates
            </span>
            .
          </h2>
          <p className="text-xs text-slate-500">
            Pre-screened across {stats.watchlistPoolCount} meme &amp; protocol pools (removed {stats.excludedBotCount} hidden automated, burst &amp; inbound-funded sellers). Run Pre-Copy Check on any wallet before copying.{" "}
            <button
              type="button"
              onClick={onOpenScanLog}
              className="inline-flex items-center gap-1 font-bold text-[#4F5BFF] hover:underline"
            >
              <Layers className="h-3 w-3" /> See 30-Pool Scan Log
            </button>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={filteredWallets.length === 0}
            onClick={handleCopyAddresses}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#181C2E] hover:border-[#4F5BFF] hover:text-[#4F5BFF] disabled:opacity-40 transition"
          >
            {copiedType === "addresses" ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedType === "addresses"
              ? `Copied ${filteredWallets.length}`
              : `Copy Addresses (${filteredWallets.length})`}
          </button>

          <button
            type="button"
            disabled={filteredWallets.length === 0}
            onClick={handleCopyGmgnJson}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F5BFF] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#3E4AE8] disabled:opacity-40 transition"
          >
            {copiedType === "gmgn" ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedType === "gmgn"
              ? "Copied GMGN JSON"
              : "Copy GMGN / Axiom JSON"}
          </button>
        </div>
      </section>

      {/* Filter Bar + Table */}
      <section className="ceramic-card rounded-[22px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 bg-slate-50/60">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wider text-slate-400 mr-1">
              <Filter className="h-3 w-3" /> Filters:
            </span>
            <button
              type="button"
              onClick={() => setOnlyHolding((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 transition ${
                onlyHolding
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
            >
              Still Holding
            </button>
            <button
              type="button"
              onClick={() => setHideTrump((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 transition ${
                hideTrump
                  ? "border-[#4F5BFF] bg-[#EEF0FF] text-[#4F5BFF]"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
            >
              Ex-$TRUMP Outliers
            </button>
            {hasMultiCoin ? (
              <button
                type="button"
                onClick={() => setOnlyMultiCoin((v) => !v)}
                className={`rounded-lg border px-3 py-1.5 transition ${
                  onlyMultiCoin
                    ? "border-[#4F5BFF] bg-[#EEF0FF] text-[#4F5BFF]"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                Multi-Coin (2+)
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setOnlyMidSize((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 transition ${
                onlyMidSize
                  ? "border-[#4F5BFF] bg-[#EEF0FF] text-[#4F5BFF]"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
            >
              Realized PnL &lt; $50K
            </button>
            <button
              type="button"
              onClick={() =>
                setSortMode((m) => (m === "holding_first" ? "pnl" : "holding_first"))
              }
              title="Toggle sort between Holding First and Highest Realized PnL"
              className={`rounded-lg border px-3 py-1.5 transition ${
                sortMode === "holding_first"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
            >
              Sort: {sortMode === "holding_first" ? "Holding First" : "Highest PnL"}
            </button>
          </div>

          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            Showing {filteredWallets.length} / {summary.cleanHumanWallets.length} candidates
          </span>
        </div>

        <p className="px-5 py-2 border-b border-slate-100 bg-slate-50/40 text-[11px] font-semibold text-[#4F5BFF] sm:hidden">
          Swipe horizontally to view Holding, Buys/Sells &amp; Pre-Copy Check &rarr;
        </p>

        {filteredWallets.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No wallets match these active filters. Try clearing one toggle above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-5 pr-3">Wallet</th>
                  <th className="py-3 px-3">Found in Pool</th>
                  <th className="py-3 px-3 text-right">Realized PnL</th>
                  <th className="py-3 px-3">On-Chain Holding (RPC)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Buys / Sells</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Pre-Copy Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {filteredWallets.map((w: CleanHumanWalletRow) => {
                  const solscanUrl = buildSolscanAccountUrl(w.address);
                  const gmgnUrl = buildGmgnWalletUrl(w.address);
                  const canCheckInCurrentMode = !demoMode || w.hasDemoReplay;

                  return (
                    <tr key={w.address} className="hover:bg-slate-50/90 transition">
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#181C2E]">
                            {w.address.slice(0, 5)}...{w.address.slice(-4)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyText(w.address, w.address)}
                            title="Copy wallet address"
                            className="text-slate-400 hover:text-[#4F5BFF]"
                          >
                            {copiedType === w.address ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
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
                          {solscanUrl ? (
                            <a
                              href={solscanUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-slate-400 hover:text-[#4F5BFF]"
                              title="View on Solscan"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectToken(w.bestTokenAddress)}
                            className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:border-[#4F5BFF] hover:bg-[#EEF0FF] hover:text-[#4F5BFF] transition"
                          >
                            {formatTicker(w.bestSymbol)}
                          </button>
                          {w.tokenCount > 1 ? (
                            <span className="rounded-full bg-[#EEF0FF] px-1.5 py-0.5 text-[10px] font-bold text-[#4F5BFF]">
                              {w.tokenCount} coins
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-extrabold text-emerald-700">
                        {formatCompactUsd(w.totalRealizedPnlUsd, true)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {w.holdingStatus === "holding" ? (
                          <span className="inline-flex items-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                            Holding ~{formatCompactUsd(w.remainingHoldingUsd)}
                          </span>
                        ) : w.holdingStatus === "dust" ? (
                          <span className="inline-flex items-center whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                            &lt; $100
                          </span>
                        ) : w.holdingStatus === "zero" ? (
                          <span className="inline-flex items-center whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                            0 on-chain
                          </span>
                        ) : (
                          <span className="inline-flex items-center whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-400">
                            Unverified
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right text-xs font-semibold text-slate-600 whitespace-nowrap">
                        {w.totalBuyCount.toLocaleString("en-US")} /{" "}
                        {w.totalSellCount.toLocaleString("en-US")}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        {canCheckInCurrentMode ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {onToggleCompare ? (
                              (() => {
                                const inCompare = compareQueue.includes(w.address);
                                return (
                                  <button
                                    type="button"
                                    disabled={!inCompare && compareQueue.length >= 3}
                                    onClick={() => onToggleCompare(w.address)}
                                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-40 ${
                                      inCompare
                                        ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                        : "border-slate-200 bg-white text-slate-600 hover:border-[#4F5BFF] hover:text-[#4F5BFF]"
                                    }`}
                                  >
                                    {inCompare ? (
                                      <>
                                        <Check className="h-3 w-3" /> Added
                                      </>
                                    ) : (
                                      "+ Compare"
                                    )}
                                  </button>
                                );
                              })()
                            ) : null}
                            <button
                              type="button"
                              onClick={() => onSelectWallet(w.address)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#EEF0FF] px-3 py-1.5 text-xs font-bold text-[#4F5BFF] hover:bg-[#4F5BFF] hover:text-white transition"
                            >
                              Check Wallet <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <span
                            title="Add COINGECKO_API_KEY to replay arbitrary unindexed wallets live"
                            className="inline-flex items-center whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-400"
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
