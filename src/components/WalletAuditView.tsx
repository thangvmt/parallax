"use client";

import { useState } from "react";
import {
  AlertCircle,
  Clock,
  Download,
  ExternalLink,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import {
  type LatencyPresetSeconds,
  type WalletAuditResult,
  formatCompactUsd,
  formatTokenPriceUsd,
} from "@/lib/forensics";
import { exportWalletReceiptPng } from "@/lib/export-receipt";

interface WalletAuditViewProps {
  audit: WalletAuditResult;
}

const DELAY_OPTIONS: LatencyPresetSeconds[] = [10, 30, 60, 180];
const COPY_SIZE_OPTIONS = [500, 1000, 5000];

export function WalletAuditView({ audit }: WalletAuditViewProps) {
  const [selectedDelaySec, setSelectedDelaySec] =
    useState<LatencyPresetSeconds>(30);
  const [copySizeUsd, setCopySizeUsd] = useState<number>(1000);

  const activePreset =
    audit.latencyPresets.find((p) => p.delaySec === selectedDelaySec) ??
    audit.latencyPresets[1];

  const estimatedDragDollars = Math.round(
    (copySizeUsd * activePreset.avgDragBps) / 10_000
  );

  const toneColors =
    audit.verdictTone === "green"
      ? "text-emerald-400"
      : audit.verdictTone === "amber"
        ? "text-amber-400"
        : "text-rose-400";

  return (
    <div className="space-y-5">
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
                <a
                  href={`https://solscan.io/account/${audit.walletAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-400 hover:text-white"
                  title="Open on Solscan"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>

            <button
              type="button"
              onClick={() => exportWalletReceiptPng(audit, selectedDelaySec)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 transition"
            >
              <Download className="h-3.5 w-3.5" />
              Receipt PNG
            </button>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <div className={`text-3xl font-extrabold ${toneColors}`}>
                {audit.copyabilityScore}
                <span className="text-base font-semibold text-slate-400">
                  /100
                </span>
              </div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                {audit.verdictLabel}
              </div>
            </div>

            <div>
              <div className="text-3xl font-extrabold text-rose-400">
                -{activePreset.dragPct.toFixed(2)}%
              </div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                Avg {activePreset.label} Entry Drag
              </div>
            </div>

            <div>
              <div className="text-3xl font-extrabold text-amber-300">
                -${estimatedDragDollars}
              </div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                Slippage / ${copySizeUsd.toLocaleString("en-US")}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-white/10 pt-3 text-xs">
            <div>
              <span className="text-slate-400 block">Lifetime Realized</span>
              <span
                className={`text-sm font-bold ${
                  audit.lifetime.realizedPnlUsd >= 0
                    ? "text-emerald-300"
                    : "text-rose-300"
                }`}
              >
                {formatCompactUsd(audit.lifetime.realizedPnlUsd, true)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Solana Win Rate</span>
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
                      -{p?.dragPct.toFixed(1)}%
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

          <div className="border-t border-slate-100 pt-3 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Forensic Signals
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
          </div>
        </div>
      </section>

      {/* Transfer + Portfolio Risk Row */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="ceramic-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#181C2E]">
              Inbound Transfer &amp; Dump Audit
            </h3>
            <span className="font-mono text-xs text-slate-500">
              {audit.transfers.recentInboundCount} In /{" "}
              {audit.transfers.recentOutboundCount} Out
            </span>
          </div>
          {audit.transfers.inboundFundedSymbols.length > 0 ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
              <div>
                <strong className="font-bold">
                  Inbound transfers match sold tokens:
                </strong>{" "}
                {audit.transfers.inboundFundedSymbols.join(", ")}. Copy-trading
                transfer-seeded sells often means catching someone else&apos;s
                exit liquidity.
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-600">
              No recent inbound token transfers matched this wallet&apos;s
              recent DEX sell tokens.
            </p>
          )}
        </div>

        <div className="ceramic-card rounded-2xl p-5 space-y-3 tabular-nums">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#181C2E]">
              Holdings &amp; Lifetime Extremes
            </h3>
            <span className="font-mono text-xs text-slate-500">
              {audit.portfolio.unpricedLookalikeCount} unpriced ·{" "}
              {audit.portfolio.thinLiquidityCount} thin pools
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="font-bold text-emerald-700 flex items-center gap-1 mb-1">
                <TrendingUp className="h-3.5 w-3.5" /> Top Realized Wins
              </span>
              {audit.lifetime.topWinners.length === 0 ? (
                <p className="text-slate-400">None recorded</p>
              ) : (
                audit.lifetime.topWinners.map((w) => (
                  <div
                    key={w.address}
                    className="flex justify-between py-0.5 text-slate-700"
                  >
                    <span className="font-semibold">{w.symbol}</span>
                    <span className="font-bold text-emerald-700">
                      {formatCompactUsd(w.realizedPnlUsd, true)}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div>
              <span className="font-bold text-rose-700 mb-1 block">
                Top Realized Losses
              </span>
              {audit.lifetime.topLosers.length === 0 ? (
                <p className="text-slate-400">None recorded</p>
              ) : (
                audit.lifetime.topLosers.map((l) => (
                  <div
                    key={l.address}
                    className="flex justify-between py-0.5 text-slate-700"
                  >
                    <span className="font-semibold">{l.symbol}</span>
                    <span className="font-bold text-rose-700">
                      {formatCompactUsd(l.realizedPnlUsd, true)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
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
              Compares wallet fill price vs simulated copy-trader fill{" "}
              {activePreset.label} later (1m OHLCV candles when inside live
              window, modeled drag for older trades)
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
                  return (
                    <tr key={r.txHash} className="hover:bg-slate-50/80">
                      <td className="py-3 pl-6 pr-3 font-mono text-slate-600">
                        <a
                          href={`https://solscan.io/tx/${r.txHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-[#4F5BFF] hover:underline"
                        >
                          {r.timestamp.replace("T", " ").slice(0, 19)}
                        </a>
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
                        -{(dragBps / 100).toFixed(2)}%
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            r.matchMode === "ohlcv_1m"
                              ? "bg-[#EEF0FF] text-[#4F5BFF]"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {r.matchMode === "ohlcv_1m" ? "OHLCV 1m" : "Modeled"}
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
