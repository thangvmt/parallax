"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  Download,
  ExternalLink,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import {
  BENCHMARK_MINTS,
  type LatencyPresetSeconds,
  type WalletAuditResult,
  buildSolscanAccountUrl,
  buildSolscanTxUrl,
  formatCompactUsd,
  formatTokenPriceUsd,
} from "@/lib/forensics";
import { exportWalletReceiptPng } from "@/lib/export-receipt";

interface WalletAuditViewProps {
  audit: WalletAuditResult;
  onSelectToken: (tokenAddress: string) => void;
}

const DELAY_OPTIONS: LatencyPresetSeconds[] = [10, 30, 60, 180];
const COPY_SIZE_OPTIONS = [500, 1000, 5000];

export function WalletAuditView({ audit, onSelectToken }: WalletAuditViewProps) {
  const [selectedDelaySec, setSelectedDelaySec] =
    useState<LatencyPresetSeconds>(30);
  const [copySizeUsd, setCopySizeUsd] = useState<number>(1000);

  const activePreset =
    audit.latencyPresets.find((p) => p.delaySec === selectedDelaySec) ??
    audit.latencyPresets[1];

  const estimatedDragDollars =
    activePreset.avgDragBps !== null
      ? Math.round((copySizeUsd * activePreset.avgDragBps) / 10_000)
      : null;

  const toneColors =
    audit.verdictTone === "green"
      ? "text-emerald-400"
      : audit.verdictTone === "amber"
        ? "text-amber-400"
        : audit.verdictTone === "neutral"
          ? "text-slate-300"
          : "text-rose-400";

  const safeAccountUrl = buildSolscanAccountUrl(audit.walletAddress);
  const realizedColor =
    audit.lifetime.realizedPnlUsd === null
      ? "text-slate-300"
      : audit.lifetime.realizedPnlUsd >= 0
        ? "text-emerald-300"
        : "text-rose-300";

  return (
    <div className="space-y-5">
      {audit.coverage.degraded ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-xs font-medium text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <strong className="font-bold">Degraded Upstream Coverage:</strong>{" "}
            {audit.coverage.missingSources.join(", ")}. Green Copyable status is withheld until full verification succeeds.
          </div>
        </div>
      ) : null}

      {/* Top KPI + Latency Controls */}
      <section className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="navy-card rounded-[22px] p-6 text-white flex flex-col justify-between gap-5 tabular-nums">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                WALLET COPY-TRADE REALITY CHECK
              </span>
              <div className="mt-1 flex items-center gap-2">
                <h2 className="font-mono text-lg font-bold text-white">
                  {audit.walletAddress.slice(0, 6)}...
                  {audit.walletAddress.slice(-6)}
                </h2>
                {safeAccountUrl ? (
                  <a
                    href={safeAccountUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-400 hover:text-white"
                    title="Open on Solscan"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void exportWalletReceiptPng(audit, selectedDelaySec)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 transition"
            >
              <Download className="h-3.5 w-3.5" />
              Receipt PNG
            </button>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <div className={`text-3xl font-extrabold ${toneColors}`}>
                {audit.copyabilityScore !== null ? (
                  <>
                    {audit.copyabilityScore}
                    <span className="text-base font-semibold text-slate-400">
                      /100
                    </span>
                  </>
                ) : (
                  "N/A"
                )}
              </div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                {audit.verdictLabel}
              </div>
            </div>

            <div>
              <div className="text-3xl font-extrabold text-rose-400">
                {activePreset.dragPct !== null
                  ? `-${activePreset.dragPct.toFixed(2)}%`
                  : "N/A"}
              </div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                Avg {activePreset.label} Entry Drag
              </div>
            </div>

            <div>
              <div className="text-3xl font-extrabold text-amber-300">
                {estimatedDragDollars !== null
                  ? `-$${estimatedDragDollars}`
                  : "N/A"}
              </div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                Slippage / ${copySizeUsd.toLocaleString("en-US")}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-white/10 pt-3 text-xs">
            <div>
              <span className="text-slate-400 block">Lifetime Realized</span>
              <span className={`text-sm font-bold ${realizedColor}`}>
                {formatCompactUsd(audit.lifetime.realizedPnlUsd, true)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">
                Win Rate (Top 30 Sample)
              </span>
              <span className="text-sm font-bold text-white">
                {audit.lifetime.winRatePct !== null
                  ? `${audit.lifetime.winRatePct}% (${audit.lifetime.closedTokenCount} tokens)`
                  : "N/A"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Live Holdings</span>
              <span className="text-sm font-bold text-white">
                {formatCompactUsd(audit.portfolio.totalValueUsd)}
              </span>
            </div>
          </div>
        </div>

        {/* Delay & Capital Controls + Forensic Flags */}
        <div className="ceramic-card rounded-[22px] p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Clock className="h-3.5 w-3.5 text-[#4F5BFF]" /> Copy Execution
                Latency
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {audit.ohlcvMatchedTrades} OHLCV · {audit.modeledTrades} Modeled
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {DELAY_OPTIONS.map((sec) => {
                const p = audit.latencyPresets.find((x) => x.delaySec === sec);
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
                      {p?.dragPct !== null && p?.dragPct !== undefined
                        ? `-${p.dragPct.toFixed(1)}%`
                        : "N/A"}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-bold text-slate-500">
                Simulated Order Size
              </span>
              <div className="flex gap-1.5">
                {COPY_SIZE_OPTIONS.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setCopySizeUsd(sz)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums ${
                      copySizeUsd === sz
                        ? "bg-[#181C2E] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    ${sz.toLocaleString("en-US")}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Forensic Signals &amp; Heuristic Breakdown
            </div>
            {audit.flags.map((flag, i) => (
              <div
                key={i}
                className="flex items-start gap-2 text-xs font-medium text-slate-700"
              >
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#4F5BFF] mt-0.5" />
                <span>{flag}</span>
              </div>
            ))}
            {audit.scoreBreakdown.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {audit.scoreBreakdown.map((item, idx) => (
                  <span
                    key={idx}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      item.delta > 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-rose-50 text-rose-700"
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

      {/* Transfer + Lifetime + Holdings Row */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="ceramic-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#181C2E]">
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
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
              <div>
                <strong className="font-bold">
                  Inbound transfers preceded sells:
                </strong>{" "}
                {audit.transfers.inboundFundedSymbols.join(", ")}. Copy-trading
                transfer-seeded sells often means catching someone else&apos;s
                exit liquidity.
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-600">
              No significant prior inbound token transfers matched this
              wallet&apos;s recent non-SOL DEX sells.
            </p>
          )}
        </div>

        <div className="ceramic-card rounded-2xl p-5 space-y-3 tabular-nums">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#181C2E]">
              Lifetime Extremes
            </h3>
            <span className="font-mono text-xs text-slate-500">
              Top 30 tokens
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
            <h3 className="text-sm font-extrabold text-[#181C2E]">
              Top Current Holdings
            </h3>
            <span className="font-mono text-[11px] text-slate-500">
              {audit.coverage.balances === "ok"
                ? `${audit.portfolio.unpricedLookalikeCount} unpriced · ${audit.portfolio.thinLiquidityCount} thin`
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
                  <span className="font-bold text-[#181C2E]">
                    {formatCompactUsd(h.valueUsd)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Trade-by-Trade Replay Table */}
      <section className="ceramic-card rounded-[22px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-extrabold text-[#181C2E]">
              Recent Swap Latency Replay ({activePreset.label})
            </h3>
            <p className="text-xs text-slate-500">
              Heuristic model comparing wallet fill price vs simulated copy fill{" "}
              {activePreset.label} later (1m OHLCV when aligned, modeled drag otherwise · informational only)
            </p>
          </div>
        </div>

        {audit.replays.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No recent non-anomalous DEX swaps found for this wallet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse tabular-nums">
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
                  <th className="py-3 px-3 text-right">Drag</th>
                  <th className="py-3 pl-3 pr-6 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {audit.replays.map((r) => {
                  const delayedPrice = r.delayedPriceBySec[selectedDelaySec];
                  const dragBps = r.dragBpsBySec[selectedDelaySec];
                  const txUrl = buildSolscanTxUrl(r.txHash);
                  const timeLabel = r.timestamp
                    ? r.timestamp.replace("T", " ").slice(0, 19)
                    : "N/A";
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80">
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
                      <td className="py-3 px-3 text-right font-bold text-[#181C2E]">
                        {formatCompactUsd(r.volumeUsd)}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-600">
                        {formatTokenPriceUsd(r.walletPriceUsd)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-[#181C2E]">
                        {formatTokenPriceUsd(delayedPrice)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-rose-600">
                        {dragBps !== null
                          ? `-${(dragBps / 100).toFixed(2)}%`
                          : "N/A"}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            r.matchMode === "ohlcv_1m"
                              ? "bg-[#EEF0FF] text-[#4F5BFF]"
                              : r.matchMode === "modeled"
                                ? "bg-slate-100 text-slate-600"
                                : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {r.matchMode === "ohlcv_1m"
                            ? "OHLCV 1m"
                            : r.matchMode === "modeled"
                              ? "Modeled"
                              : "Unpriced"}
                        </span>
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
