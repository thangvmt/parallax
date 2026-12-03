"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Download,
  ExternalLink,
  Layers,
  ShieldAlert,
  Users,
} from "lucide-react";
import {
  buildSolscanAccountUrl,
  formatCompactUsd,
} from "@/lib/forensics";
import { exportRealityIndexPng } from "@/lib/export-receipt";
import type {
  CohortId,
  RealityIndexSummary,
  RealityIndexTokenRow,
  TokenCohortTag,
} from "@/lib/reality-index";

interface RealityIndexViewProps {
  summary: RealityIndexSummary;
  onSelectToken: (tokenAddress: string) => void;
  onSelectWallet: (walletAddress: string) => void;
}

type SortKey = "uncopyablePct" | "headlinePnlUsd" | "humanCopyablePnlUsd" | "h24VolumeUsd";

const COHORT_TABS: Array<{ id: CohortId; shortLabel: string }> = [
  { id: "memes_24", shortLabel: "24 Memecoins & Alts" },
  { id: "all_30", shortLabel: "All 30 Pools" },
  { id: "memes_excl_trump_23", shortLabel: "23 Excl. $TRUMP" },
  { id: "xstocks_2", shortLabel: "2 xStocks" },
];

const CATEGORY_UI: Record<string, { label: string; barColor: string; dotColor: string }> = {
  HFT_BOT: {
    label: "HFT Bots (>=1,500 swaps)",
    barColor: "bg-rose-500",
    dotColor: "bg-rose-500",
  },
  UNBOUGHT_INVENTORY: {
    label: "Unbought Supply / Sold Lower",
    barColor: "bg-orange-500",
    dotColor: "bg-orange-500",
  },
  ZERO_BUY_DUMPER: {
    label: "Zero-Buy Transfer Dumpers",
    barColor: "bg-red-600",
    dotColor: "bg-red-600",
  },
  PRICE_ANOMALY_ROUTER: {
    label: "Router / Arb Anomalies",
    barColor: "bg-amber-500",
    dotColor: "bg-amber-500",
  },
  HIGH_FREQ_TRADER: {
    label: "High-Freq Bots",
    barColor: "bg-amber-400",
    dotColor: "bg-amber-400",
  },
  HUMAN_COPYABLE: {
    label: "Human-Paced Candidates",
    barColor: "bg-emerald-500",
    dotColor: "bg-emerald-500",
  },
};

function cohortBadge(cohort: TokenCohortTag) {
  switch (cohort) {
    case "xstock":
      return (
        <span className="rounded-full bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-bold text-[#4F5BFF]">
          xStock
        </span>
      );
    case "stable_major":
      return (
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
          Stable/Major
        </span>
      );
    default:
      return (
        <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700">
          Meme/Alt
        </span>
      );
  }
}

export function RealityIndexView({
  summary,
  onSelectToken,
  onSelectWallet,
}: RealityIndexViewProps) {
  const [cohortId, setCohortId] = useState<CohortId>("memes_24");
  const [sortBy, setSortBy] = useState<SortKey>("headlinePnlUsd");
  const [sortDesc, setSortDesc] = useState<boolean>(true);

  const activeCohort = summary.cohorts[cohortId];

  const filteredTokens = useMemo(() => {
    const base = summary.tokens.filter((t) => {
      if (cohortId === "all_30") return true;
      if (cohortId === "memes_24") return t.cohort === "memecoin_alt";
      if (cohortId === "memes_excl_trump_23") {
        return t.cohort === "memecoin_alt" && t.symbol !== "TRUMP";
      }
      return t.cohort === "xstock";
    });
    return [...base].sort((a, b) => {
      const diff = a[sortBy] - b[sortBy];
      return sortDesc ? -diff : diff;
    });
  }, [summary.tokens, cohortId, sortBy, sortDesc]);

  function handleSort(key: SortKey) {
    if (sortBy === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortBy(key);
      setSortDesc(true);
    }
  }

  const featuredRelayer = summary.crossTokenRepeatOffenders[0];

  return (
    <div className="space-y-5">
      {/* Cohort Filter + Actions Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white border border-slate-200 p-1 text-xs font-bold shadow-xs">
          {COHORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCohortId(tab.id)}
              className={`rounded-lg px-3 py-1.5 transition ${
                cohortId === tab.id
                  ? "bg-[#181C2E] text-white"
                  : "text-slate-600 hover:text-[#181C2E]"
              }`}
            >
              {tab.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/method"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Methodology &amp; Exclusions
          </Link>
          <button
            type="button"
            onClick={() => void exportRealityIndexPng(summary, cohortId)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F5BFF] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#3E4AE8] transition"
          >
            <Download className="h-3.5 w-3.5" />
            Export Index Card PNG
          </button>
        </div>
      </section>

      {/* Hero Bento: Empirical Funnel + Repeat Offender Spotlight */}
      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="ceramic-card rounded-[22px] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#4F5BFF]">
                <Layers className="h-3 w-3" />
                Parallax Market Reality Index
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                Snapshot {summary.meta.snapshotAt.slice(0, 10)}
              </span>
            </div>

            <h2 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#181C2E] leading-tight">
              <span className="text-rose-600">{activeCohort.uncopyablePnlPct}%</span>{" "}
              of{" "}
              <span className="tabular-nums">
                {formatCompactUsd(activeCohort.headlinePnlUsd)}
              </span>{" "}
              leaderboard PnL can&apos;t be copied.
            </h2>
            <p className="text-xs text-slate-500">{activeCohort.subtitle}</p>
          </div>

          <div className="grid grid-cols-3 gap-3 border-y border-slate-100 py-3.5 tabular-nums">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Headline PnL
              </div>
              <div className="mt-0.5 text-lg font-extrabold text-[#181C2E]">
                {formatCompactUsd(activeCohort.headlinePnlUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Human-Copyable PnL
              </div>
              <div className="mt-0.5 text-lg font-extrabold text-emerald-700">
                {formatCompactUsd(activeCohort.humanCopyablePnlUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Surviving Humans
              </div>
              <div className="mt-0.5 text-lg font-extrabold text-[#181C2E]">
                {activeCohort.humanSlots}{" "}
                <span className="text-xs font-semibold text-slate-400">
                  / {activeCohort.totalSlots} slots
                </span>
              </div>
            </div>
          </div>

          {/* Proportional Funnel Bar */}
          <div className="space-y-2.5">
            <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
              {activeCohort.categoryBreakdown
                .filter((c) => c.slots > 0)
                .map((cat) => {
                  const meta = CATEGORY_UI[cat.category];
                  return (
                    <div
                      key={cat.category}
                      style={{ width: `${cat.slotPct}%` }}
                      title={`${meta?.label ?? cat.category}: ${cat.slots} slots (${cat.slotPct}%)`}
                      className={`${meta?.barColor ?? "bg-slate-400"} h-full border-r border-white/60 last:border-r-0`}
                    />
                  );
                })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-[11px] tabular-nums">
              {activeCohort.categoryBreakdown
                .filter((c) => c.slots > 0)
                .map((cat) => {
                  const meta = CATEGORY_UI[cat.category];
                  return (
                    <div
                      key={cat.category}
                      className="flex items-center justify-between gap-1.5 text-slate-600"
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${meta?.dotColor ?? "bg-slate-400"}`}
                        />
                        <span className="truncate font-semibold">
                          {meta?.label ?? cat.category}
                        </span>
                      </span>
                      <span className="font-bold text-[#181C2E] shrink-0">
                        {cat.slotPct}%
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>

        {/* High-Contrast Dark Navy Card: Cross-Token Repeat Operators */}
        <div className="navy-card rounded-[22px] p-6 text-white flex flex-col justify-between gap-4 tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
              CROSS-TOKEN REPEAT OPERATORS
            </span>
            <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
              {summary.overallAggregates.repeatOffenderWallets} /{" "}
              {summary.overallAggregates.uniqueWallets} Wallets
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-3xl font-extrabold tracking-tight text-rose-400">
                {summary.overallAggregates.repeatOffenderPnlPct}%
              </div>
              <div className="text-xs font-medium text-slate-300">
                of all 30-pool PnL (
                {formatCompactUsd(
                  summary.overallAggregates.repeatOffenderPnlUsd
                )}
                )
              </div>
            </div>
            <div>
              <div className="text-3xl font-extrabold tracking-tight text-amber-300">
                {summary.overallAggregates.repeatOffenderSlotPct}%
              </div>
              <div className="text-xs font-medium text-slate-300">
                of Top-20 slots ({summary.overallAggregates.repeatOffenderSlotCount}
                /{summary.overallAggregates.totalSlots})
              </div>
            </div>
          </div>

          {featuredRelayer ? (
            <div className="rounded-2xl bg-white/8 border border-white/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                  #1 Multi-Pool Relayer Detected
                </span>
                <span className="font-mono text-[11px] text-emerald-300">
                  {featuredRelayer.tokenCount}/30 Top Pools
                </span>
              </div>
              <div className="font-mono text-xs font-bold text-white">
                {featuredRelayer.address.slice(0, 6)}...
                {featuredRelayer.address.slice(-6)} ·{" "}
                <span className="text-slate-300 font-sans font-semibold">
                  {featuredRelayer.knownLabel ?? featuredRelayer.dominantCategory}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span>
                  {featuredRelayer.totalTradesAcrossTokens.toLocaleString("en-US")}{" "}
                  swaps · {formatCompactUsd(featuredRelayer.totalRealizedPnlUsd)}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectWallet(featuredRelayer.address)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#4F5BFF] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#3E4AE8] transition shrink-0"
                >
                  Inspect Relayer <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Indexed Pools Table */}
      <section className="ceramic-card rounded-[22px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-extrabold text-[#181C2E]">
              Solana Leaderboard Reality by Pool ({filteredTokens.length} Pools)
            </h3>
            <p className="text-xs text-slate-500">
              Click any token to inspect all Top 20 traders and filter out bots, routers, and 0-buy dumpers
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">
            Heuristic classification · Informational only
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-6 pr-3">Token / DEX</th>
                <th className="py-3 px-3">Cohort</th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("h24VolumeUsd")}
                    className="inline-flex items-center gap-1 hover:text-[#181C2E]"
                  >
                    24h Vol <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("headlinePnlUsd")}
                    className="inline-flex items-center gap-1 hover:text-[#181C2E]"
                  >
                    Headline PnL <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("humanCopyablePnlUsd")}
                    className="inline-flex items-center gap-1 hover:text-[#181C2E]"
                  >
                    Human PnL <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-center">Human / 20</th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("uncopyablePct")}
                    className="inline-flex items-center gap-1 hover:text-[#181C2E]"
                  >
                    Uncopyable <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 pl-3 pr-6 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTokens.map((row: RealityIndexTokenRow) => (
                <tr
                  key={row.tokenAddress}
                  className="hover:bg-slate-50/90 transition"
                >
                  <td className="py-3 pl-6 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[#181C2E]">
                        ${row.symbol}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                        {row.dex}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-3">{cohortBadge(row.cohort)}</td>
                  <td className="py-3 px-3 text-right text-xs font-semibold text-slate-600">
                    {formatCompactUsd(row.h24VolumeUsd)}
                  </td>
                  <td className="py-3 px-3 text-right font-extrabold text-[#181C2E]">
                    {formatCompactUsd(row.headlinePnlUsd)}
                  </td>
                  <td className="py-3 px-3 text-right text-xs font-bold text-emerald-700">
                    {formatCompactUsd(row.humanCopyablePnlUsd)}
                  </td>
                  <td className="py-3 px-3 text-center text-xs font-bold text-slate-700">
                    {row.humanCount} / {row.totalTraders}
                  </td>
                  <td className="py-3 px-3 text-right">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        row.uncopyablePct >= 90
                          ? "bg-rose-50 text-rose-700 border border-rose-200"
                          : row.uncopyablePct >= 70
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      }`}
                    >
                      {row.uncopyablePct}%
                    </span>
                  </td>
                  <td className="py-3 pl-3 pr-6 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectToken(row.tokenAddress)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#EEF0FF] px-3 py-1.5 text-xs font-bold text-[#4F5BFF] hover:bg-[#4F5BFF] hover:text-white transition"
                    >
                      Audit <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom 2-Column Forensics Grid: Repeat Offenders + Top Humans */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="ceramic-card rounded-[22px] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-600" />
              <h3 className="text-sm font-extrabold text-[#181C2E]">
                Top Cross-Token Non-Human Wallets
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">
              Bots, Relayers &amp; Dumpers
            </span>
          </div>

          <div className="space-y-2.5 text-xs tabular-nums">
            {summary.crossTokenRepeatOffenders.slice(0, 6).map((off) => {
              const url = buildSolscanAccountUrl(off.address);
              return (
                <div
                  key={off.address}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#181C2E]">
                        {off.address.slice(0, 5)}...{off.address.slice(-4)}
                      </span>
                      {url ? (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-400 hover:text-[#4F5BFF]"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        {off.tokenCount}/30 pools
                      </span>
                      {off.knownLabel ? (
                        <span className="rounded-full bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-bold text-[#4F5BFF]">
                          {off.knownLabel}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {off.tokens.slice(0, 5).map((t) => `$${t}`).join(" · ")}
                      {off.tokens.length > 5 ? ` +${off.tokens.length - 5}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="font-extrabold text-[#181C2E]">
                      {formatCompactUsd(off.totalRealizedPnlUsd)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectWallet(off.address)}
                      className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-[#181C2E] hover:border-[#4F5BFF] hover:text-[#4F5BFF]"
                    >
                      Replay
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="ceramic-card rounded-[22px] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-extrabold text-[#181C2E]">
                Surviving Human-Paced Candidates
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">
              Passed HFT, Router &amp; Unbought Filters
            </span>
          </div>

          <div className="space-y-2.5 text-xs tabular-nums">
            {summary.topHumanCandidates.slice(0, 6).map((hum) => {
              const url = buildSolscanAccountUrl(hum.address);
              return (
                <div
                  key={`${hum.address}-${hum.tokenAddress}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-[#F2FCF6] px-3.5 py-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#181C2E]">
                        {hum.address.slice(0, 5)}...{hum.address.slice(-4)}
                      </span>
                      {url ? (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-400 hover:text-[#4F5BFF]"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        ${hum.tokenSymbol}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {hum.buyCount} buys / {hum.sellCount} sells · {hum.label}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="font-extrabold text-emerald-700">
                      {formatCompactUsd(hum.realizedPnlUsd, true)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectWallet(hum.address)}
                      className="rounded-lg bg-white border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-600 hover:text-white transition"
                    >
                      Replay
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
