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
  formatTicker,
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
  demoMode: boolean;
  demoWalletAddresses: Set<string>;
  onSelectToken: (tokenAddress: string) => void;
  onSelectWallet: (walletAddress: string) => void;
}

type SortKey =
  | "uncopyablePct"
  | "headlinePnlUsd"
  | "humanCopyablePnlUsd"
  | "h24VolumeUsd";

const COHORT_TABS: Array<{ id: CohortId; shortLabel: string }> = [
  { id: "memes_17", shortLabel: "17 Memecoins" },
  { id: "protocol_5", shortLabel: "5 Protocol Alts" },
  { id: "majors_equities_8", shortLabel: "8 Majors & Equities" },
  { id: "all_30", shortLabel: "All 30 Pools" },
];

function cohortBadge(cohort: TokenCohortTag) {
  switch (cohort) {
    case "tokenized_equity":
      return (
        <span className="rounded-full bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-bold text-[#4F5BFF]">
          Tokenized Equity
        </span>
      );
    case "major_stable":
      return (
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
          Major / Stable
        </span>
      );
    case "protocol_alt":
      return (
        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
          Protocol Alt
        </span>
      );
    default:
      return (
        <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700">
          Memecoin
        </span>
      );
  }
}

export function RealityIndexView({
  summary,
  demoMode,
  demoWalletAddresses,
  onSelectToken,
  onSelectWallet,
}: RealityIndexViewProps) {
  const [cohortId, setCohortId] = useState<CohortId>("memes_17");
  const [sortBy, setSortBy] = useState<SortKey>("headlinePnlUsd");
  const [sortDesc, setSortDesc] = useState<boolean>(true);

  const activeCohort = summary.cohorts[cohortId];
  const tier = activeCohort.threeTier;

  const trumpSharePct = useMemo(() => {
    const trumpRow = summary.tokens.find((t) => t.symbol === "TRUMP");
    if (!trumpRow || activeCohort.humanCopyablePnlUsd <= 0) return null;
    return Math.round(
      (trumpRow.humanCopyablePnlUsd / activeCohort.humanCopyablePnlUsd) * 1000
    ) / 10;
  }, [summary.tokens, activeCohort.humanCopyablePnlUsd]);

  const filteredTokens = useMemo(() => {
    const base = summary.tokens.filter((t) => {
      if (cohortId === "all_30") return true;
      if (cohortId === "memes_17") return t.cohort === "memecoin";
      if (cohortId === "protocol_5") return t.cohort === "protocol_alt";
      return t.cohort === "major_stable" || t.cohort === "tokenized_equity";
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

  const threeGroups = [
    {
      name: "Bots & App Relayers",
      sub: ">=1,000 swaps or >=350 buys on one token, or known relayer/bot",
      slots: tier.botsAndAppsSlots,
      slotPct: tier.botsAndAppsSlotPct,
      pnl: tier.botsAndAppsPnlUsd,
      pnlPct: tier.botsAndAppsPnlPct,
      barColor: "bg-rose-500",
      dotColor: "bg-rose-500",
    },
    {
      name: "Non-DEX / Unbought PnL",
      sub: "Zero-buy dumpers, sold >1.15x bought, or router anomalies",
      slots: tier.noDexBuySlots,
      slotPct: tier.noDexBuySlotPct,
      pnl: tier.noDexBuyPnlUsd,
      pnlPct: tier.noDexBuyPnlPct,
      barColor: "bg-amber-500",
      dotColor: "bg-amber-500",
    },
    {
      name: "Human-Paced (Cap)",
      sub: "Human-paced DEX buyers",
      slots: tier.realHumansSlots,
      slotPct: tier.realHumansSlotPct,
      pnl: tier.realHumansPnlUsd,
      pnlPct: tier.realHumansPnlPct,
      barColor: "bg-emerald-500",
      dotColor: "bg-emerald-500",
    },
  ];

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
            onClick={() =>
              void exportRealityIndexPng(
                summary,
                cohortId,
                demoMode ? "demo" : "live"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F5BFF] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#3E4AE8] transition"
          >
            <Download className="h-3.5 w-3.5" />
            Export Log PNG
          </button>
        </div>
      </section>

      {/* Hero Bento: 3-Group Breakdown + Repeat Operators */}
      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="ceramic-card rounded-[22px] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#4F5BFF]">
                <Layers className="h-3 w-3" />
                {cohortId === "all_30"
                  ? "All 30 Pools · Snapshot"
                  : `${activeCohort.tokenCount}-Pool View · 30-Pool Snapshot`}
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                Snapshot {summary.meta.snapshotAt.slice(0, 10)} · Heuristic filter log
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#181C2E] leading-tight">
              <span className="text-rose-600">{tier.botsAndAppsPnlPct}% Bots</span>{" "}
              ·{" "}
              <span className="text-amber-600">
                {tier.noDexBuyPnlPct}% Non-DEX PnL
              </span>{" "}
              ·{" "}
              <span className="text-emerald-700">
                {tier.realHumansPnlPct}% Human-Paced (Upper Bound)
              </span>
            </h2>
            <p className="text-xs text-slate-500">
              {activeCohort.subtitle}.{" "}
              {cohortId === "memes_17" && trumpSharePct !== null
                ? `Note: 4 $TRUMP wallets alone make up $114.4M (${trumpSharePct}%) of the human-paced upper bound.`
                : null}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 border-y border-slate-100 py-3.5 tabular-nums">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Sample Headline PnL
              </div>
              <div className="mt-0.5 text-lg font-extrabold text-[#181C2E]">
                {formatCompactUsd(activeCohort.headlinePnlUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Non-Human Top-20 PnL
              </div>
              <div className="mt-0.5 text-lg font-extrabold text-rose-600">
                {formatCompactUsd(activeCohort.uncopyablePnlUsd)}{" "}
                <span className="text-xs font-semibold text-slate-400">
                  ({activeCohort.uncopyableSlotPct}% slots)
                </span>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Human Upper Bound
              </div>
              <div className="mt-0.5 text-lg font-extrabold text-emerald-700">
                {formatCompactUsd(activeCohort.humanCopyablePnlUsd)}{" "}
                <span className="text-xs font-semibold text-slate-400">
                  ({activeCohort.humanSlots}/{activeCohort.totalSlots})
                </span>
              </div>
            </div>
          </div>

          {/* 3-Group Proportional Bar */}
          <div className="space-y-3">
            <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
              {threeGroups
                .filter((g) => g.slots > 0)
                .map((grp) => (
                  <div
                    key={grp.name}
                    style={{ width: `${grp.slotPct}%` }}
                    title={`${grp.name}: ${grp.slots} slots (${grp.slotPct}%) · ${formatCompactUsd(grp.pnl)} (${grp.pnlPct}% PnL)`}
                    className={`${grp.barColor} h-full border-r border-white/60 last:border-r-0`}
                  />
                ))}
            </div>

            <div className="grid gap-2 sm:grid-cols-3 text-xs tabular-nums">
              {threeGroups.map((grp) => (
                <div
                  key={grp.name}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5"
                >
                  <div className="flex items-center gap-1.5 font-bold text-[#181C2E]">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${grp.dotColor}`} />
                    <span className="truncate">{grp.name}</span>
                  </div>
                  <div className="mt-1 font-extrabold text-[#181C2E]">
                    {grp.slots} slots ({grp.slotPct}%) · {grp.pnlPct}% PnL
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{grp.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Cross-Token Repeat Operators Card */}
        <div className="navy-card rounded-[22px] p-6 text-white flex flex-col justify-between gap-4 tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
              REPEAT OPERATORS (ALL 30 POOLS)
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
                of 30-pool sample PnL (
                {formatCompactUsd(summary.overallAggregates.repeatOffenderPnlUsd)})
              </div>
            </div>
            <div>
              <div className="text-3xl font-extrabold tracking-tight text-amber-300">
                {summary.overallAggregates.repeatOffenderSlotPct}%
              </div>
              <div className="text-xs font-medium text-slate-300">
                of Top-20 slots ({summary.overallAggregates.repeatOffenderSlotCount}/
                {summary.overallAggregates.totalSlots})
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
                  Check &amp; Unmask <ArrowRight className="h-3 w-3" />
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
              Pool Scan Breakdown ({filteredTokens.length} Pools)
            </h3>
            <p className="text-xs text-slate-500">
              Measures Top-20 DEX leaderboard copyability (bots/arb vs human-paced buyers) — not a token scam score. Click any token to inspect.
            </p>
            <p className="mt-1 text-[11px] font-semibold text-[#4F5BFF] sm:hidden">
              Swipe horizontally to view Human / 20, Non-Human Top 20 &amp; Check &rarr;
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">
            Heuristic copyability filter · Informational only
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left border-collapse tabular-nums">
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
                    Human Upper Bound <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-center">Human / 20</th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort("uncopyablePct")}
                    className="inline-flex items-center gap-1 hover:text-[#181C2E]"
                  >
                    Non-Human Top 20 <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 pl-3 pr-6 text-right">Check Coin</th>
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
                        {formatTicker(row.symbol)}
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
                    {row.cohort !== "memecoin" ? (
                      <span className="inline-flex rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                        {row.uncopyablePct}% · Non-Human
                      </span>
                    ) : (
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
                    )}
                  </td>
                  <td className="py-3 pl-3 pr-6 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectToken(row.tokenAddress)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#EEF0FF] px-3 py-1.5 text-xs font-bold text-[#4F5BFF] hover:bg-[#4F5BFF] hover:text-white transition"
                    >
                      Check <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Repeat Offenders + Probed Transfer Zero-Buy Note */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="ceramic-card rounded-[22px] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-600" />
              <h3 className="text-sm font-extrabold text-[#181C2E]">
                Top Multi-Pool Non-Human Wallets
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">
              Bots, Relayers &amp; Dumpers
            </span>
          </div>

          <div className="space-y-2.5 text-xs tabular-nums">
            {summary.crossTokenRepeatOffenders.slice(0, 6).map((off) => {
              const url = buildSolscanAccountUrl(off.address);
              const canReplay = !demoMode || demoWalletAddresses.has(off.address);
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
                      {off.tokens.slice(0, 5).map((t) => formatTicker(t)).join(" · ")}
                      {off.tokens.length > 5 ? ` +${off.tokens.length - 5}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="font-extrabold text-[#181C2E]">
                      {formatCompactUsd(off.totalRealizedPnlUsd)}
                    </span>
                    {canReplay ? (
                      <button
                        type="button"
                        onClick={() => onSelectWallet(off.address)}
                        className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-[#181C2E] hover:border-[#4F5BFF] hover:text-[#4F5BFF]"
                      >
                        Check
                      </button>
                    ) : (
                      <span className="text-[10px] font-semibold text-slate-400">
                        Live API only
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="ceramic-card rounded-[22px] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-extrabold text-[#181C2E]">
                Transfer-Probed Zero-Buy Sellers (1/8 Recent Match)
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">
              API probe status vs recent transfer window
            </span>
          </div>

          <div className="space-y-2.5 text-xs tabular-nums">
            {summary.verifiedTransferDumpers.slice(0, 6).map((td) => {
              const url = buildSolscanAccountUrl(td.address);
              return (
                <div
                  key={`${td.address}-${td.tokenAddress}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#181C2E]">
                        {td.address.slice(0, 5)}...{td.address.slice(-4)}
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
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        {formatTicker(td.tokenSymbol)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      0 buys / {td.sellCount} sells ·{" "}
                      {td.matchedInboundTransferCount > 0
                        ? `Matched ${td.matchedInboundTransferCount} recent inbound transfer(s)`
                        : "0 recent inbound matches in transfer window"}
                    </div>
                  </div>
                  <span className="font-extrabold text-rose-700">
                    {formatCompactUsd(td.realizedPnlUsd, true)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
