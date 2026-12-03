import Link from "next/link";
import { ArrowLeft, BookOpen, CheckCircle2, ShieldCheck } from "lucide-react";
import { formatCompactUsd } from "@/lib/forensics";
import { getRealityIndexSummary } from "@/lib/reality-index";

export default function MethodPage() {
  const summary = getRealityIndexSummary();
  const memes = summary.cohorts.memes_24;
  const all30 = summary.cohorts.all_30;

  return (
    <div className="min-h-screen bg-[#F4F5F9] text-[#181C2E]">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#F4F5F9]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-3.5">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#181C2E] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Parallax
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <BookOpen className="h-3.5 w-3.5 text-[#4F5BFF]" />
            Methodology &amp; Reproducibility
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-8 space-y-6">
        <section className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#181C2E]">
            How Parallax Measures Solana Leaderboard Reality
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Every summary figure on Parallax is computed deterministically from
            live CoinGecko Onchain API endpoints and verifiable directly against
            Solana mainnet transactions. Snapshot v{summary.meta.methodologyVersion}{" "}
            captured{" "}
            <span className="font-mono text-xs font-semibold">
              {summary.meta.snapshotAt}
            </span>{" "}
            across {summary.meta.tokensAnalyzed} qualifying Solana pools (
            {all30.totalSlots} Top-20 trader slots,{" "}
            {summary.overallAggregates.uniqueWallets} unique wallets).
          </p>
        </section>

        {/* 1. Universe & Segmentation */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-[#181C2E]">
            1. Snapshot Universe, Segmentation &amp; Exclusions
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Candidate pools are pulled reproducibly via{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
              npm run index:build
            </code>{" "}
            from CoinGecko{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
              /onchain/pools/megafilter
            </code>{" "}
            (<code className="font-mono">h6_trending</code> +{" "}
            <code className="font-mono">h24_volume_usd_desc</code>) with floor
            gates: Reserve &gt;= $50K, 24h Volume &gt;= $100K, Pool Age &gt;= 24h,
            Transactions &gt;= 500, and{" "}
            <code className="font-mono">checks=good_gt_score</code>.
          </p>

          <div className="grid gap-3 sm:grid-cols-2 text-xs tabular-nums">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="font-bold text-slate-500 uppercase text-[10px]">
                All 30 Qualifying Pools
              </div>
              <div className="mt-1 text-base font-extrabold text-[#181C2E]">
                {all30.uncopyablePnlPct}% Uncopyable PnL ({formatCompactUsd(all30.headlinePnlUsd)})
              </div>
              <div className="text-slate-600 mt-0.5">
                {all30.humanSlots}/{all30.totalSlots} human slots (
                {formatCompactUsd(all30.humanCopyablePnlUsd)})
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-[#F2FCF6] p-4">
              <div className="font-bold text-emerald-700 uppercase text-[10px]">
                24 Memecoins &amp; Ecosystem Alts (Default)
              </div>
              <div className="mt-1 text-base font-extrabold text-[#181C2E]">
                {memes.uncopyablePnlPct}% Uncopyable PnL ({formatCompactUsd(memes.headlinePnlUsd)})
              </div>
              <div className="text-slate-600 mt-0.5">
                Excludes 4 stables/BTC wrappers &amp; 2 tokenized equities so
                arbitrage pairs cannot inflate memecoin headline distortion.
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Excluded Candidates ({summary.excluded.length})
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Symbol</th>
                    <th className="py-2 px-3">Mint Address</th>
                    <th className="py-2 px-3">Exclusion Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.excluded.map((ex) => (
                    <tr key={ex.tokenAddress}>
                      <td className="py-2 px-3 font-bold">{ex.symbol}</td>
                      <td className="py-2 px-3 font-mono text-slate-500">
                        {ex.tokenAddress.slice(0, 6)}...{ex.tokenAddress.slice(-6)}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{ex.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 2. Classification Rules */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#181C2E]">
            2. Deterministic Top-Trader Classification Rules
          </h2>
          <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
            <li>
              <strong>Zero-Buy Transfer Dumper:</strong> <code className="font-mono">buyCount == 0</code> and <code className="font-mono">sellCount &gt; 0</code>. Wallet realized profits selling directly into pool liquidity without a recorded DEX buy.
            </li>
            <li>
              <strong>Router / Arb Anomaly:</strong> Both average buy and sell prices diverge &gt;50x from spot with &lt;3% spread, OR wash/arb volume &gt; $25M with &lt;1.5% spread.
            </li>
            <li>
              <strong>HFT Bot:</strong> Total token swaps &gt;= 1,500 (e.g., relayers/co-signers such as FOMO App co-signer <code className="font-mono">AgmL...zN51</code> or market-making bots).
            </li>
            <li>
              <strong>Unbought Inventory / Sold Lower:</strong> Sold &gt; 1.15x bought DEX token quantity OR average sell price &lt; average buy price while reporting positive realized PnL.
            </li>
            <li>
              <strong>High-Freq Bot:</strong> Total swaps &gt;= 1,000 or buys &gt;= 350 on one token.
            </li>
            <li>
              <strong>Human-Paced Candidate:</strong> Passes all five filters above with human swap counts and DEX-sourced inventory.
            </li>
          </ul>
        </section>

        {/* 3. Wallet Latency & Fail-Closed Design */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#181C2E]">
            3. Wallet Latency Replay &amp; Fail-Closed Coverage
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            For individual wallet audits, Parallax replays the wallet&apos;s
            recent DEX fills across{" "}
            <strong>+10s, +30s, +60s, and +3m</strong> delays using
            CoinGecko 1-minute historical pool OHLCV anchored around each
            trade&apos;s timestamp (<code className="font-mono">before_timestamp</code>{" "}
            and <code className="font-mono">include_empty_intervals=true</code>),
            requiring exact <code className="font-mono">meta.base.address</code>{" "}
            mint alignment and bounded 5x spot scale sanity. Multi-hop swap
            splits sharing a single transaction hash are grouped before burst
            detection, and prior inbound transfers exclude SOL/USDC/USDT and
            &lt;5% dust spam.
          </p>
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-[#F2FCF6] p-3.5 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
            <span>
              <strong>Fail-Closed Guarantee:</strong> If primary PnL, Trades, or
              USD fill pricing is missing or malformed (even on HTTP 200),
              Parallax withholds any score and returns{" "}
              <strong>Insufficient Data</strong> with{" "}
              <code className="font-mono">Cache-Control: no-store</code>. If
              secondary sources (Transfers, Balances, or OHLCV alignment) degrade,
              scores are capped at &lt;= 69 and green badges are withheld.
            </span>
          </div>
        </section>

        {/* 4. Honest Limitations */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#181C2E]">
            4. Known Limitations &amp; Honest Disclosures
          </h2>
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
            <li>
              • CoinGecko <code className="font-mono">/top_traders</code>{" "}
              covers tokens created after Sep 1, 2023 and excludes stablecoins
              like USDT, SOL, and pre-cutoff majors (7 excluded candidates above).
            </li>
            <li>
              • CoinGecko <code className="font-mono">/wallets/{'{address}'}/transfers</code>{" "}
              indexes recent transfers; across our top 8{" "}
              <code className="font-mono">ZERO_BUY_DUMPER</code> audit checks,
              recent transfer activity verified a 900,000 <code className="font-mono">$PYUSD</code>{" "}
              inbound match on <code className="font-mono">5UWj...WbfN</code>,
              while older launch-window allocations fell outside the recent
              window.
            </li>
            <li>
              • 1-minute OHLCV candles provide an execution drag bound rather than
              exact sub-second slot-by-slot tape reconstruction.
            </li>
            <li>
              • All scores, flags, and delay estimates are Parallax heuristics for
              informational analytics only and are not financial advice.
            </li>
          </ul>
        </section>

        {/* 5. Security */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#4F5BFF]" />
            <h2 className="text-lg font-extrabold text-[#181C2E]">
              5. Architecture &amp; Data Integrity
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            API keys remain strictly server-side (<code className="font-mono">server-only</code>),
            with CoinGecko host allowlists, redirect blocking, private RPC SSRF
            rejection, per-IP rate limits, physical retry budget metering, strict
            no-store caching on degraded paths, CSP/security headers, and an
            offline Zero-Key Demo Mode active only when no API key is present.
          </p>
        </section>
      </main>
    </div>
  );
}
