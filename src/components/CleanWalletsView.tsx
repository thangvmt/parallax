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
  type WalletAuditResult,
  buildGmgnWalletUrl,
  buildSolscanAccountUrl,
  formatCompactUsd,
  formatTicker,
} from "@/lib/forensics";
import type { CleanHumanWalletRow, RealityIndexSummary } from "@/lib/reality-index";

interface CleanWalletsViewProps {
  summary: RealityIndexSummary;
  demoMode: boolean;
  storedAudits?: Record<string, { audit: WalletAuditResult }>;
  onSelectToken: (tokenAddress: string) => void;
  onSelectWallet: (walletAddress: string) => void;
  onOpenScanLog: () => void;
  compareQueue?: string[];
  onToggleCompare?: (walletAddress: string) => void;
}

export function CleanWalletsView({
  summary,
  demoMode,
  storedAudits,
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

  const getLowStoredAudit = (address: string) => {
    const audit = storedAudits?.[address]?.audit;
    if (
      audit &&
      typeof audit.copyabilityScore === "number" &&
      audit.copyabilityScore < 70
    ) {
      return audit;
    }
    return null;
  };

  const exportableWallets = filteredWallets.filter(
    (w) => !getLowStoredAudit(w.address)
  );
  const excludedCautionCount = filteredWallets.length - exportableWallets.length;

  function handleCopyAddresses() {
    const text = exportableWallets.map((w) => w.address).join("\n");
    void copyText(text, "addresses");
  }

  function handleCopyGmgnJson() {
    const payload = exportableWallets.slice(0, 50).map((w) => ({
      address: w.address,
      name: `${formatTicker(w.bestSymbol)} (${w.stillHolding ? "Holding" : "Realized"} ${formatCompactUsd(w.totalRealizedPnlUsd)})`,
    }));
    void copyText(JSON.stringify(payload, null, 2), "gmgn");
  }

  return (
    <div className="space-y-4">
      {/* Compact Proof Banner + Action Export Strip */}
      <section className="rounded-xl border border-[#E6E3DC] bg-white p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B665E]">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-semibold text-[#065F46]">
              <Users className="h-3 w-3" />
              Watchlist Candidates
            </span>
            <span>
              Snapshot {summary.meta.snapshotAt.slice(0, 10)}
              {stats.rpcVerifiedAt
                ? ` · RPC holdings verified ${stats.rpcVerifiedAt.slice(0, 10)}`
                : ""}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-[#1C1917] leading-snug">
            Filtered{" "}
            <span className="text-[#BE123C]">
              {stats.memesFlaggedSlots} flagged slots
            </span>{" "}
            across {stats.watchlistPoolCount} pools &rarr;{" "}
            <span className="text-[#0F766E]">
              {summary.cleanHumanWallets.length} candidates
            </span>
            .
          </h2>
          <p className="text-xs text-[#6B665E]">
            Run Pre-Copy Check on any candidate before copying; stored wallet audits under 70/100 are badged and omitted from export.{" "}
            <button
              type="button"
              onClick={onOpenScanLog}
              className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
            >
              <Layers className="h-3 w-3" /> Scan Log
            </button>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exportableWallets.length === 0}
            onClick={handleCopyAddresses}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1917] hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-40 transition"
          >
            {copiedType === "addresses" ? (
              <Check className="h-3.5 w-3.5 text-[#0F766E]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedType === "addresses"
              ? `Copied ${exportableWallets.length}`
              : `Copy Addresses (${exportableWallets.length})`}
          </button>

          <button
            type="button"
            disabled={exportableWallets.length === 0}
            onClick={handleCopyGmgnJson}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D655E] disabled:opacity-40 transition"
          >
            {copiedType === "gmgn" ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedType === "gmgn"
              ? "Copied GMGN JSON"
              : `Copy GMGN / Axiom JSON (${exportableWallets.length})`}
          </button>
        </div>
      </section>

      {/* Filter Bar + Table */}
      <section className="rounded-xl border border-[#E6E3DC] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E3DC] px-5 py-3.5 bg-[#FAF9F6]">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 text-xs text-[#6B665E] mr-1">
              <Filter className="h-3 w-3" /> Filters:
            </span>
            <button
              type="button"
              onClick={() => setOnlyHolding((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 transition ${
                onlyHolding
                  ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                  : "border-[#D6D3CB] bg-white text-[#57534E] hover:border-[#1C1917]"
              }`}
            >
              Still Holding
            </button>
            <button
              type="button"
              onClick={() => setHideTrump((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 transition ${
                hideTrump
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                  : "border-[#D6D3CB] bg-white text-[#57534E] hover:border-[#1C1917]"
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
                    ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                    : "border-[#D6D3CB] bg-white text-[#57534E] hover:border-[#1C1917]"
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
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                  : "border-[#D6D3CB] bg-white text-[#57534E] hover:border-[#1C1917]"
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
                  ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                  : "border-[#D6D3CB] bg-white text-[#57534E] hover:border-[#1C1917]"
              }`}
            >
              Sort: {sortMode === "holding_first" ? "Holding First" : "Highest PnL"}
            </button>
          </div>

          <span className="text-xs font-medium text-[#6B665E] tabular-nums">
            Showing {filteredWallets.length} / {summary.cleanHumanWallets.length}
            {excludedCautionCount > 0 ? ` (${excludedCautionCount} caution omitted from export)` : ""}
          </span>
        </div>

        <p className="px-5 py-2 border-b border-[#E6E3DC] bg-[#FAF9F6] text-xs font-medium text-[#0F766E] sm:hidden">
          Swipe horizontally to view Holding, Buys/Sells &amp; Pre-Copy Check &rarr;
        </p>

        {filteredWallets.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6B665E]">
            No wallets match these active filters. Try clearing one toggle above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E6E3DC] bg-[#FAF9F6] text-xs font-semibold text-[#6B665E]">
                  <th className="py-3 pl-5 pr-3">Wallet</th>
                  <th className="py-3 px-3">Found in Pool</th>
                  <th className="py-3 px-3 text-right">Realized PnL</th>
                  <th className="py-3 px-3">On-Chain Holding (RPC)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Buys / Sells</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Pre-Copy Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E3DC] text-xs sm:text-sm">
                {filteredWallets.map((w: CleanHumanWalletRow) => {
                  const solscanUrl = buildSolscanAccountUrl(w.address);
                  const gmgnUrl = buildGmgnWalletUrl(w.address);
                  const canCheckInCurrentMode = !demoMode || w.hasDemoReplay;
                  const lowAudit = getLowStoredAudit(w.address);

                  return (
                    <tr key={w.address} className="hover:bg-[#FAF9F6] transition">
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#1C1917]">
                            {w.address.slice(0, 5)}...{w.address.slice(-4)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyText(w.address, w.address)}
                            title="Copy wallet address"
                            className="text-[#6B665E] hover:text-[#0F766E]"
                          >
                            {copiedType === w.address ? (
                              <Check className="h-3 w-3 text-[#0F766E]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                          {gmgnUrl ? (
                            <a
                              href={gmgnUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded bg-[#F3F1EC] px-1.5 py-0.5 text-xs font-semibold text-[#57534E] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                            >
                              GMGN
                            </a>
                          ) : null}
                          {solscanUrl ? (
                            <a
                              href={solscanUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#6B665E] hover:text-[#0F766E]"
                              title="View on Solscan"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                          {lowAudit ? (
                            <span
                              title="Excluded from 1-click JSON export because stored wallet audit scored under 70"
                              className="inline-flex items-center rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-xs font-semibold text-[#92400E]"
                            >
                              Audited {lowAudit.copyabilityScore}/100 · {lowAudit.verdictLabel}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectToken(w.bestTokenAddress)}
                            className="inline-flex items-center rounded-md border border-[#E6E3DC] bg-[#FAF9F6] px-2 py-0.5 text-xs font-semibold text-[#1C1917] hover:border-[#0F766E] hover:text-[#0F766E] transition"
                          >
                            {formatTicker(w.bestSymbol)}
                          </button>
                          {w.tokenCount > 1 ? (
                            <span className="rounded-md bg-[#F0FDFA] px-1.5 py-0.5 text-xs font-semibold text-[#0F766E]">
                              {w.tokenCount} coins
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-[#0F766E]">
                        {formatCompactUsd(w.totalRealizedPnlUsd, true)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {w.holdingStatus === "holding" ? (
                          <span className="inline-flex items-center whitespace-nowrap rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#065F46]">
                            Holding ~{formatCompactUsd(w.remainingHoldingUsd)}
                          </span>
                        ) : w.holdingStatus === "dust" ? (
                          <span className="inline-flex items-center whitespace-nowrap rounded-md border border-[#E6E3DC] bg-[#F3F1EC] px-2.5 py-0.5 text-xs font-medium text-[#57534E]">
                            &lt; $100
                          </span>
                        ) : w.holdingStatus === "zero" ? (
                          <span className="inline-flex items-center whitespace-nowrap rounded-md border border-[#E6E3DC] bg-[#F3F1EC] px-2.5 py-0.5 text-xs font-medium text-[#6B665E]">
                            0 on-chain
                          </span>
                        ) : (
                          <span className="inline-flex items-center whitespace-nowrap rounded-md border border-[#E6E3DC] bg-[#F3F1EC] px-2.5 py-0.5 text-xs font-medium text-[#6B665E]">
                            Unverified
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right text-xs font-medium text-[#57534E] whitespace-nowrap">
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
                                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                                      inCompare
                                        ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                                        : "border-[#D6D3CB] bg-white text-[#57534E] hover:border-[#0F766E] hover:text-[#0F766E]"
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
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#F0FDFA] border border-[#99F6E4] px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#0F766E] hover:text-white transition"
                            >
                              Check Wallet <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <span
                            title="Add COINGECKO_API_KEY to replay arbitrary unindexed wallets live"
                            className="inline-flex items-center whitespace-nowrap rounded-lg border border-[#E6E3DC] bg-[#F3F1EC] px-2.5 py-1 text-xs font-medium text-[#6B665E]"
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
