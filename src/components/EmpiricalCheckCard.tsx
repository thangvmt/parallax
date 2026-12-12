import Link from "next/link";
import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import {
  type CalibrationSlice,
  getEmpiricalCalibrationSummary,
} from "@/lib/calibration-data";

interface EmpiricalCheckCardProps {
  variant?: "compact" | "full";
}

function fmtPct(ratio: number | null, digits = 1): string {
  if (ratio === null || !Number.isFinite(ratio)) return "N/A";
  return `${(ratio * 100).toFixed(digits)}%`;
}

function fmtCiPct(ci: [number, number] | null): string {
  if (!ci) return "N/A";
  return `${(ci[0] * 100).toFixed(1)}%-${(ci[1] * 100).toFixed(1)}%`;
}

function fmtBps(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "N/A";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(1)} bps`;
}

const MATRIX_ORDER = [
  "10s_25usd",
  "10s_100usd",
  "10s_1000usd",
  "30s_25usd",
  "30s_100usd",
  "30s_1000usd",
  "60s_25usd",
  "60s_100usd",
  "60s_1000usd",
];

export function EmpiricalCheckCard({
  variant = "compact",
}: EmpiricalCheckCardProps) {
  const report = getEmpiricalCalibrationSummary();
  const s25 = report.primary.horizon30s_25usd;
  const s100 = report.primary.horizon30s_100usd;
  const s1000 = report.primary.horizon30s_1000usd;
  const gate1000 = report.sizeGateConfusion.usd1000At30s;
  const planShort = report.chain.planSha256.slice(0, 8);
  const headShort = report.chain.headHash.slice(0, 8);

  if (variant === "compact") {
    const tiles: Array<{
      slice: CalibrationSlice;
      sizeLabel: string;
      note: string;
      toneCls: string;
      badgeCls: string;
    }> = [
      {
        slice: s25,
        sizeLabel: "$25 Copy Clip",
        note: `95% CI ${fmtCiPct(s25.bootstrap95Ci.coverage95Ci)} · median ${fmtBps(s25.medianRealizedDragBps)} vs ${s25.medianModeledDragBps} bps model`,
        toneCls: "border-emerald-200 bg-emerald-50/40",
        badgeCls: "text-emerald-700",
      },
      {
        slice: s100,
        sizeLabel: "$100 Copy Clip",
        note: `95% CI ${fmtCiPct(s100.bootstrap95Ci.coverage95Ci)} · MAE ${s100.maeBps?.toFixed(1) ?? "N/A"} bps (${s100.underestimateCount} tail > model)`,
        toneCls: "border-emerald-200 bg-emerald-50/30",
        badgeCls: "text-emerald-700",
      },
      {
        slice: s1000,
        sizeLabel: "$1,000 Whale Clip",
        note: `Drops to ${fmtPct(s1000.conservativeCoverage)} · P90 tail ${fmtBps(s1000.underestimateP90Bps)} worse than 1m OHLCV`,
        toneCls: "border-rose-200 bg-rose-50/40",
        badgeCls: "text-rose-700",
      },
    ];

    return (
      <section className="rounded-2xl border border-[#D5D9E6] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#D5D9E6] bg-[#EEF0FF]/60 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#4F5BFF]">
              <CheckCircle2 className="h-3 w-3" />
              <span>
                {report.label} ·{" "}
                {report.qualification === "full" ? "Full Run" : "Pilot"}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-[#111526]">
                {report.collection.swapEvents} Live Swaps ·{" "}
                {report.collection.activePoolCount}/
                {report.collection.manifestPoolCount} Pools ·{" "}
                {report.collection.activeDexCount} DEXes
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-[#111526]">
              Tested live against Jupiter Swap v1 quotes across 15 pools &amp; 4 DEXes
            </h2>
            <p className="text-xs text-[#474F66] leading-relaxed max-w-3xl">
              Pre-registered Solana Mainnet audit comparing our 1m OHLCV delay model against real timed Jupiter v1 quotes (+10s / +30s / +60s). Retail sizes hold up cleanly; $1,000 clips break linear candles exactly as our 10% Pool-Flow Guard warns.
            </p>
          </div>

          <Link
            href="/method#empirical-check"
            className="inline-flex items-center gap-1 rounded-lg border border-[#D5D9E6] bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
          >
            <span>Full matrix &amp; proof</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {tiles.map((t) => (
            <div
              key={t.sizeLabel}
              className={`rounded-xl border p-4 space-y-1.5 ${t.toneCls}`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
                <span>{t.sizeLabel} (+30s)</span>
                <span className="font-mono text-slate-500">
                  n={t.slice.pairedCount}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className={`font-mono text-2xl font-extrabold ${t.badgeCls}`}>
                  {fmtPct(t.slice.conservativeCoverage)}
                </span>
                <span className="text-xs font-semibold text-[#111526]">
                  within model
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-snug">
                {t.note}
              </p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E7F0] bg-[#F8F9FB] px-3.5 py-2.5 text-[11px] text-slate-600">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#4F5BFF]" />
            <span>
              <strong className="text-[#111526]">
                10% Pool-Flow Guard ($1,000 at +30s):
              </strong>{" "}
              <strong className="font-mono text-emerald-700">
                {fmtPct(gate1000.recall)} recall
              </strong>{" "}
              ({gate1000.tp} of {gate1000.tp + gate1000.fn} high-drag / no-route caught, FN={gate1000.fn}).{" "}
              <span className="text-slate-500">
                Precision {fmtPct(gate1000.precision)} (FP={gate1000.fp} when Jupiter routes via external pools; use Mainnet RPC Simulate in Wallet Audit to test $1,000).
              </span>
            </span>
          </div>
          <div className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
            <Lock className="h-3 w-3 text-[#4F5BFF]" />
            <span>
              SHA-256 {planShort} -&gt; {headShort} · {report.chain.verifiedRecords} records · 0 ws_gap
            </span>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="empirical-check"
      className="scroll-mt-20 ceramic-card rounded-[22px] p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#D5D9E6] bg-[#EEF0FF]/60 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#4F5BFF]">
            <CheckCircle2 className="h-3 w-3" />
            <span>
              {report.label} ·{" "}
              {report.qualification === "full" ? "Full Run Qualified" : "Pilot"}
            </span>
          </div>
          <h2 className="text-lg font-extrabold text-[#111526]">
            3b. Pre-Registered Empirical Mainnet Check (120 Live Swaps vs Jupiter Swap v1)
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
            Locked manifest across{" "}
            <strong className="text-[#111526]">
              {report.collection.activePoolCount}/{report.collection.manifestPoolCount} pools
            </strong>{" "}
            and{" "}
            <strong className="text-[#111526]">
              {report.collection.activeDexCount} DEXes
            </strong>{" "}
            (0 dead pools, 0 ws_gap, 0 LLM tokens). Timed Jupiter v1 quotes ran live without retries; CoinGecko 1m OHLCV candles were pulled post-hoc (15 calls total) and replayed via exported{" "}
            <code className="font-mono">computeDelayedTradeOutcome</code>.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-[10px] font-mono text-slate-600 space-y-0.5">
          <div>
            planSha256: <strong className="text-[#111526]">{planShort}...</strong>
          </div>
          <div>
            headHash: <strong className="text-[#111526]">{headShort}...</strong> ({report.chain.verifiedRecords} rows)
          </div>
          <div>Verify: npm run verify:calibration -- --check</div>
        </div>
      </div>

      {/* Complete 9-slice matrix */}
      <div className="overflow-x-auto rounded-xl border border-[#E4E7F0]">
        <table className="w-full text-left text-[11px]">
          <thead className="bg-[#F8F9FB] text-slate-500 font-semibold border-b border-[#E4E7F0]">
            <tr>
              <th className="py-2 px-3">Horizon / Size</th>
              <th className="py-2 px-3">Paired (n)</th>
              <th className="py-2 px-3">NoRoute / Late / Missing1m</th>
              <th className="py-2 px-3">Coverage P(R &lt;= M)</th>
              <th className="py-2 px-3">Bootstrap 95% CI</th>
              <th className="py-2 px-3">Tail R &gt; M (P90)</th>
              <th className="py-2 px-3">MAE</th>
              <th className="py-2 px-3">Med R vs M</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {MATRIX_ORDER.map((key) => {
              const s = report.matrix[key];
              if (!s) return null;
              const isHighlight = s.horizonSec === 30;
              return (
                <tr
                  key={key}
                  className={isHighlight ? "bg-[#EEF0FF]/25 font-medium" : ""}
                >
                  <td className="py-2 px-3 font-mono font-bold text-[#111526]">
                    +{s.horizonSec}s · ${s.sizeUsd.toLocaleString("en-US")}
                  </td>
                  <td className="py-2 px-3 font-mono">{s.pairedCount}</td>
                  <td className="py-2 px-3 font-mono text-slate-500">
                    {s.noRouteCount} / {s.lateCount} / {s.missingOhlcvCount}
                  </td>
                  <td
                    className={`py-2 px-3 font-mono font-bold ${
                      (s.conservativeCoverage ?? 0) >= 0.85
                        ? "text-emerald-700"
                        : "text-rose-700"
                    }`}
                  >
                    {fmtPct(s.conservativeCoverage)}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-600">
                    {fmtCiPct(s.bootstrap95Ci.coverage95Ci)}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-700">
                    {s.underestimateCount} ({fmtBps(s.underestimateP90Bps)})
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-700">
                    {s.maeBps !== null ? `${s.maeBps.toFixed(1)} bps` : "N/A"}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-600">
                    {s.medianRealizedDragBps ?? "N/A"} vs{" "}
                    {s.medianModeledDragBps ?? "N/A"} bps
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 10% Pool-Flow Guard Confusion Matrix + Exclusions */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E4E7F0] bg-[#F8F9FB] p-4 space-y-2">
          <p className="text-xs font-bold text-[#111526]">
            10% Pool-Flow Guard vs Realized +30s Failure (no_route or &gt;150 bps)
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-1.5 pr-2">Clip Cohort</th>
                  <th className="py-1.5 pr-2">TP / FP / TN / FN</th>
                  <th className="py-1.5 pr-2">Recall</th>
                  <th className="py-1.5 pr-2">Precision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 font-mono">
                {[
                  { label: "$1,000 (+30s)", row: report.sizeGateConfusion.usd1000At30s },
                  { label: "$25 (+30s)", row: report.sizeGateConfusion.usd25At30s },
                  { label: "Combined", row: report.sizeGateConfusion.combined25And1000At30s },
                ].map((item) => (
                  <tr key={item.label}>
                    <td className="py-1.5 pr-2 font-sans font-semibold text-[#111526]">
                      {item.label}
                    </td>
                    <td className="py-1.5 pr-2">
                      {item.row.tp} / {item.row.fp} / {item.row.tn} / {item.row.fn}
                    </td>
                    <td className="py-1.5 pr-2 font-bold text-emerald-700">
                      {fmtPct(item.row.recall)}
                    </td>
                    <td className="py-1.5 pr-2 text-slate-600">
                      {fmtPct(item.row.precision)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Honest interpretation: the 10% single-pool 1m flow rule acts as a{" "}
            <strong>high-recall safety guardrail</strong> ({fmtPct(gate1000.recall)} recall on $1,000 orders; FN={gate1000.fn}), while aggregator splits create conservative false positives (FP={gate1000.fp}) that users can inspect via live Mainnet RPC simulation.
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E7F0] bg-[#F8F9FB] p-4 space-y-2 text-xs text-slate-600">
          <p className="font-bold text-[#111526]">
            Pre-Registered Exclusions &amp; Data Integrity ({report.collection.exclusionCount} Filtered Out)
          </p>
          <ul className="space-y-1 text-[11px] leading-relaxed">
            <li>
              • <code className="font-mono font-semibold">zero_delta</code>:{" "}
              {report.collection.exclusionsByReason.zero_delta ?? 0} txs (internal pool/aggregator routing without net trader swap delta)
            </li>
            <li>
              • <code className="font-mono font-semibold">wallet_not_fee_payer</code>:{" "}
              {report.collection.exclusionsByReason.wallet_not_fee_payer ?? 0} txs (watched signer absent as tx fee payer)
            </li>
            <li>
              • <code className="font-mono font-semibold">multi_token_swap</code>:{" "}
              {report.collection.exclusionsByReason.multi_token_swap ?? 0} txs (multi-mint hops beyond clean 2-leg quote benchmark)
            </li>
            <li>
              • <code className="font-mono font-semibold">known_operator</code>:{" "}
              {report.collection.exclusionsByReason.known_operator ?? 0} txs (filtered relayer/bot operators)
            </li>
            <li>
              • Empty 1m CoinGecko intervals on quiet minutes account for all{" "}
              <code className="font-mono">{s100.missingOhlcvCount}</code> (+30s) and{" "}
              <code className="font-mono">{report.matrix["60s_100usd"]?.missingOhlcvCount ?? 0}</code> (+60s) unmodeled slots (fail-closed, never backfilled).
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
