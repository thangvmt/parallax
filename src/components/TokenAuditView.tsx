"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Download,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import {
  type ClassifiedTrader,
  type TokenAuditResult,
  buildSolscanAccountUrl,
  formatCompactUsd,
  formatTokenPriceUsd,
  sanitizeImageUrl,
} from "@/lib/forensics";
import { exportTokenReceiptPng } from "@/lib/export-receipt";

interface TokenAuditViewProps {
  audit: TokenAuditResult;
  onSelectWallet: (walletAddress: string) => void;
}

type FilterTab = "ALL" | "HUMAN" | "BOTS" | "DUMPERS";

function getPillClass(severity: ClassifiedTrader["severity"]): string {
  switch (severity) {
    case "green":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "amber":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "danger":
      return "bg-red-100 text-red-800 border-red-300";
    default:
      return "bg-rose-50 text-rose-700 border-rose-200";
  }
}

function getRowBgClass(trader: ClassifiedTrader): string {
  if (trader.copyable) {
    return "bg-[#F2FCF6]";
  }
  if (trader.category === "ZERO_BUY_DUMPER") {
    return "bg-[#FFF6F6]";
  }
  return "bg-white";
}

function getAuthorityStyle(value: string): string {
  const norm = value.toLowerCase();
  if (norm === "no") return "text-emerald-700";
  if (norm === "yes") return "text-rose-700";
  return "text-slate-600";
}

export function TokenAuditView({ audit, onSelectWallet }: TokenAuditViewProps) {
  const [filter, setFilter] = useState<FilterTab>("ALL");

  const filteredTraders = useMemo(() => {
    switch (filter) {
      case "HUMAN":
        return audit.traders.filter((t) => t.copyable);
      case "BOTS":
        return audit.traders.filter(
          (t) =>
            t.category === "HFT_BOT" ||
            t.category === "PRICE_ANOMALY_ROUTER" ||
            t.category === "HIGH_FREQ_TRADER" ||
            t.category === "NO_TRADES"
        );
      case "DUMPERS":
        return audit.traders.filter(
          (t) =>
            t.category === "ZERO_BUY_DUMPER" ||
            t.category === "UNBOUGHT_INVENTORY"
        );
      default:
        return audit.traders;
    }
  }, [audit.traders, filter]);

  const safeImageUrl = sanitizeImageUrl(audit.imageUrl);

  return (
    <div className="space-y-5">
      {audit.degraded ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-xs font-medium text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <strong className="font-bold">Partial Upstream Coverage:</strong>{" "}
            {audit.missingSources.join(", ")}. Some market or holder metrics may be incomplete.
          </div>
        </div>
      ) : null}

      {/* Hero Summary */}
      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="ceramic-card rounded-[22px] p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {safeImageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={safeImageUrl}
                  alt={audit.symbol}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-2xl border border-slate-200 object-cover bg-slate-100"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF0FF] font-bold text-[#4F5BFF]">
                  {audit.symbol.slice(0, 2)}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl font-extrabold tracking-tight text-[#181C2E]">
                    ${audit.symbol}
                  </h2>
                  <span className="text-sm font-semibold text-slate-500">
                    {audit.name}
                  </span>
                  {audit.safety.gtVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                      <ShieldCheck className="h-3 w-3" /> GT Verified
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {audit.tokenAddress}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void exportTokenReceiptPng(audit)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#181C2E] shadow-xs hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
            >
              <Download className="h-3.5 w-3.5" />
              Export Receipt PNG
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 pt-2 border-t border-slate-100 tabular-nums">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Spot Price
              </div>
              <div className="mt-0.5 text-base font-extrabold text-[#181C2E]">
                {formatTokenPriceUsd(audit.priceUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Market Cap
              </div>
              <div className="mt-0.5 text-base font-extrabold text-[#181C2E]">
                {formatCompactUsd(audit.marketCapUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                24h Volume
              </div>
              <div className="mt-0.5 text-base font-extrabold text-[#181C2E]">
                {formatCompactUsd(audit.volume24hUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pool Reserve
              </div>
              <div className="mt-0.5 text-base font-extrabold text-[#181C2E]">
                {formatCompactUsd(audit.safety.poolReserveUsd)}
              </div>
            </div>
          </div>
        </div>

        {/* High-Contrast Dark Navy Reality Card */}
        <div className="navy-card rounded-[22px] p-6 text-white flex flex-col justify-between gap-4 tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
              PARALLAX TOP-TRADER REALITY
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
              {audit.totalTradersAnalyzed} Wallets
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-3xl font-extrabold tracking-tight text-rose-400">
                {audit.uncopyablePct}%
              </div>
              <div className="text-xs font-medium text-slate-300">
                Uncopyable (Bots / Dumpers)
              </div>
            </div>
            <div>
              <div className="text-3xl font-extrabold tracking-tight text-emerald-400">
                {audit.humanCount} / {audit.totalTradersAnalyzed}
              </div>
              <div className="text-xs font-medium text-slate-300">
                Human-Paced Candidates
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-white/10 pt-3 text-xs">
            <div>
              <span className="text-slate-400 block">Headline PnL</span>
              <span className="text-sm font-bold text-white">
                {formatCompactUsd(audit.headlinePnlUsd, true)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Human Copyable PnL</span>
              <span className="text-sm font-bold text-emerald-300">
                {formatCompactUsd(audit.humanCopyablePnlUsd, true)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Safety Strip */}
      <section className="ceramic-card rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            <strong className="text-slate-500 font-semibold">GT Score:</strong>{" "}
            <strong className="text-[#181C2E]">
              {audit.safety.gtScore ?? "N/A"}
            </strong>
          </span>
          <span>
            <strong className="text-slate-500 font-semibold">Mint Auth:</strong>{" "}
            <strong className={getAuthorityStyle(audit.safety.mintAuthority)}>
              {audit.safety.mintAuthority}
            </strong>
          </span>
          <span>
            <strong className="text-slate-500 font-semibold">
              Freeze Auth:
            </strong>{" "}
            <strong className={getAuthorityStyle(audit.safety.freezeAuthority)}>
              {audit.safety.freezeAuthority}
            </strong>
          </span>
          <span>
            <strong className="text-slate-500 font-semibold">Holders:</strong>{" "}
            <strong className="text-[#181C2E]">
              {audit.safety.holderCount !== null
                ? audit.safety.holderCount.toLocaleString("en-US")
                : "N/A"}
            </strong>
          </span>
          <span>
            <strong className="text-slate-500 font-semibold">
              Non-LP Top 10:
            </strong>{" "}
            <strong className="text-[#181C2E]">
              {audit.safety.nonLpTop10Pct !== null
                ? `${audit.safety.nonLpTop10Pct}%`
                : "N/A"}
            </strong>
          </span>
        </div>
        {audit.safety.poolName ? (
          <span className="font-mono text-[11px] text-slate-500">
            Pool: {audit.safety.poolName} ({audit.safety.dexId ?? "solana"})
          </span>
        ) : null}
      </section>

      {/* Top Traders Table */}
      <section className="ceramic-card rounded-[22px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-extrabold text-[#181C2E]">
              Top Traders Forensics
            </h3>
            <p className="text-xs text-slate-500">
              Heuristic classification · informational only, not financial advice · click any wallet to replay +10s to +3m latency
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            {(
              [
                ["ALL", `All (${audit.totalTradersAnalyzed})`],
                ["HUMAN", `Human (${audit.humanCount})`],
                ["BOTS", `Bots / Routers (${audit.botRouterCount})`],
                ["DUMPERS", `Zero-Buy / Unbought (${audit.dumperUnboughtCount})`],
              ] as Array<[FilterTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  filter === key
                    ? "bg-white text-[#181C2E] shadow-xs"
                    : "text-slate-500 hover:text-[#181C2E]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {audit.topTradersUnavailableReason ? (
          <div className="flex items-start gap-3 p-6 text-sm text-amber-800 bg-amber-50/70">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-bold">Top Traders Unavailable for This Token</p>
              <p className="mt-1 text-xs text-amber-700">
                {audit.topTradersUnavailableReason}
              </p>
            </div>
          </div>
        ) : filteredTraders.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No wallets match the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-6 pr-3 text-center w-12">#</th>
                  <th className="py-3 px-3">Wallet</th>
                  <th className="py-3 px-3 text-right">Realized PnL</th>
                  <th className="py-3 px-3 text-right">Buys / Sells</th>
                  <th className="py-3 px-3 text-right">Avg Buy → Sell</th>
                  <th className="py-3 px-4">Reality Check</th>
                  <th className="py-3 pl-3 pr-6 text-right">Delay Replay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTraders.map((trader) => {
                  const safeExplorer = buildSolscanAccountUrl(trader.address);
                  return (
                    <tr
                      key={trader.address}
                      className={`${getRowBgClass(trader)} hover:bg-slate-50/90 transition`}
                    >
                      <td
                        className={`py-3.5 pl-6 pr-3 text-center font-bold ${
                          trader.copyable ? "text-emerald-700" : "text-slate-400"
                        }`}
                      >
                        {trader.rank}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#181C2E]">
                            {trader.address.slice(0, 4)}...
                            {trader.address.slice(-4)}
                          </span>
                          {safeExplorer ? (
                            <a
                              href={safeExplorer}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-slate-400 hover:text-[#4F5BFF]"
                              title="View on Solscan"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-extrabold text-[#181C2E]">
                        {formatCompactUsd(trader.realizedPnlUsd, true)}
                      </td>
                      <td
                        className={`py-3.5 px-3 text-right text-xs font-semibold ${
                          trader.buyCount === 0
                            ? "text-red-700 font-extrabold"
                            : "text-slate-600"
                        }`}
                      >
                        {trader.buyCount.toLocaleString("en-US")} /{" "}
                        {trader.sellCount.toLocaleString("en-US")}
                      </td>
                      <td className="py-3.5 px-3 text-right text-xs text-slate-600">
                        {formatTokenPriceUsd(trader.avgBuyPriceUsd)} →{" "}
                        {formatTokenPriceUsd(trader.avgSellPriceUsd)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          title={trader.reasons.join(" · ")}
                          className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${getPillClass(
                            trader.severity
                          )}`}
                        >
                          {trader.label}
                        </span>
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectWallet(trader.address)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#EEF0FF] px-3 py-1.5 text-xs font-bold text-[#4F5BFF] hover:bg-[#4F5BFF] hover:text-white transition"
                        >
                          Simulate <ArrowRight className="h-3 w-3" />
                        </button>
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
