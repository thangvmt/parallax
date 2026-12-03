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
            Methodology &amp; Limitations
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-8 space-y-6">
        <section className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#181C2E]">
            How Parallax Checks Solana Tokens &amp; Copy-Trade Wallets
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Every metric on Parallax is computed deterministically from CoinGecko
            Onchain API endpoints and verified against Solana RPC{" "}
            <code className="font-mono text-xs">getAccountInfo</code> /{" "}
            <code className="font-mono text-xs">getTransaction</code>. Clean
            Watchlist and 30-Pool Scan Log values reflect Snapshot v
            {summary.meta.methodologyVersion} captured{" "}
            <span className="font-mono text-xs font-semibold">
              {summary.meta.snapshotAt}
            </span>{" "}
            ({summary.meta.tokensAnalyzed} pools, {all30.totalSlots} Top-20
            slots, {summary.overallAggregates.uniqueWallets} unique wallets).
          </p>
        </section>

        {/* 1. Token Pre-Buy Checks */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#181C2E]">
            1. Four Pre-Buy Token Checks
          </h2>
          <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
            <li>
              <strong>Recent Buys (Organic vs Maker-Bot):</strong> Fetches the
              last 300 swaps via{" "}
              <code className="font-mono">/pools/&#123;pool&#125;/trades</code>.
              Flags maker-bot micro-spam when &gt;=60% of recent buys are under
              $15 or median buy size sits below $15.
            </li>
            <li>
              <strong>Main Pool vs Copycat Clones &amp; Authorities:</strong>{" "}
              Queries <code className="font-mono">/onchain/search/pools</code>{" "}
              for matching tickers on Solana and compares active LP depth, FDV /
              Liquidity ratio, and Solana RPC mint/freeze authorities.
            </li>
            <li>
              <strong>Top 20 Traders Breakdown (3 Groups):</strong> Separates{" "}
              <em>Bots &amp; App Relayers</em> (&gt;=1,000 swaps on one token),{" "}
              <em>Non-DEX / Unbought PnL</em> (0 DEX buys, sold &gt;1.15x bought,
              or router spread artifacts), and <em>Real Humans (Upper Bound)</em>.
            </li>
            <li>
              <strong>Are Top Humans Still Holding?:</strong> Uses{" "}
              <code className="font-mono">token_balance</code> and unrealized PnL
              to separate exited winners (&lt;$100 left) from human traders still
              carrying size.
            </li>
          </ul>
        </section>

        {/* 2. Wallet Pre-Copy Checks */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#181C2E]">
            2. Four Pre-Copy Wallet Checks &amp; Relayer Unmasking
          </h2>
          <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
            <li>
              <strong>Human vs App Relayer / Bot Cap:</strong> Shared relayer
              co-signers (such as FOMO App co-signer{" "}
              <code className="font-mono">AgmL...zN51</code> across 10/30 pools)
              aggregate orders from many end-users and are hard-capped at
              &lt;=12–20/100 with a red <em>Do Not Copy</em> verdict. When
              flagged as a relayer, <strong>Unmask via Solana RPC</strong>{" "}
              inspects <code className="font-mono">getTransaction</code> to
              surface underlying co-signing <code className="font-mono">SIGNERS[1]</code>{" "}
              addresses.
            </li>
            <li>
              <strong>Repeatable Skill vs 1-Hit Wonder (ex-Top1):</strong>{" "}
              Computes realized PnL excluding the single biggest winning token. If
              &gt;=70% of positive profits come from one token or ex-Top1 PnL turns
              negative, the wallet receives a One-Hit Wonder penalty.
            </li>
            <li>
              <strong>Measured Delay Cost (OHLCV Only):</strong> Delay averages
              (+10s, +30s, +60s, +3m) are computed strictly from aligned
              CoinGecko 1-minute pool candles. Unmatched swaps display{" "}
              <em>No 1m candle</em> instead of guessed constants.
            </li>
          </ul>
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-[#F2FCF6] p-3.5 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
            <span>
              <strong>Fail-Closed Mixed Coverage Guarantee:</strong> If primary
              PnL/Trades fail, or any pool among multi-pool recent swaps lacks
              aligned OHLCV coverage, green status is withheld (&lt;=69) with{" "}
              <code className="font-mono">Cache-Control: no-store</code>.
            </span>
          </div>
        </section>

        {/* 3. Universe & Exclusions */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-[#181C2E]">
            3. 30-Pool Scan Universe &amp; Exclusions
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 text-xs tabular-nums">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="font-bold text-slate-500 uppercase text-[10px]">
                All 30 Qualifying Pools
              </div>
              <div className="mt-1 text-base font-extrabold text-[#181C2E]">
                {all30.uncopyablePnlPct}% Flagged ({formatCompactUsd(all30.headlinePnlUsd)})
              </div>
              <div className="text-slate-600 mt-0.5">
                {all30.humanSlots}/{all30.totalSlots} human-paced upper-bound slots (
                {formatCompactUsd(all30.humanCopyablePnlUsd)})
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-[#F2FCF6] p-4">
              <div className="font-bold text-emerald-700 uppercase text-[10px]">
                24 Memecoins &amp; Ecosystem Alts
              </div>
              <div className="mt-1 text-base font-extrabold text-[#181C2E]">
                {memes.threeTier.botsAndAppsPnlPct}% Bots · {memes.threeTier.noDexBuyPnlPct}% Non-DEX · {memes.threeTier.realHumansPnlPct}% Human (Upper Bound)
              </div>
              <div className="text-slate-600 mt-0.5">
                Excludes 3 stablecoins, cbBTC wrapper &amp; 2 tokenized equities.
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

        {/* 4. Honest Limitations */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#181C2E]">
            4. Known Limitations &amp; Honest Disclosures
          </h2>
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
            <li>
              • Maker-Bot checks evaluate up to the last 300 pool swaps returned
              by CoinGecko and reflect recent activity rather than full
              token lifetime.
            </li>
            <li>
              • Across our 8 probed zero-buy sellers in the snapshot, recent
              CoinGecko transfer history matched 1 inbound allocation (900,000{" "}
              <code className="font-mono">$PYUSD</code> on{" "}
              <code className="font-mono">5UWj...WbfN</code>) and returned 0
              recent matches on the other 7 older allocations.
            </li>
            <li>
              • CoinGecko <code className="font-mono">/top_traders</code>{" "}
              excludes pre-Sep 2023 tokens, native/wrapped SOL, and major stables.
            </li>
            <li>
              • Parallax heuristics filter observable onchain trap patterns and
              cannot guarantee profitability or predict future price action.
            </li>
          </ul>
        </section>

        {/* 5. Security */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#4F5BFF]" />
            <h2 className="text-lg font-extrabold text-[#181C2E]">
              5. Security &amp; Data Integrity
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            API keys remain strictly server-side (<code className="font-mono">server-only</code>),
            with CoinGecko host allowlists, redirect blocking, private RPC SSRF
            rejection, per-IP rate limits, Upstash{" "}
            <code className="font-mono">/multi-exec</code> budget metering, strict{" "}
            <code className="font-mono">no-store</code> on demo &amp; degraded
            paths, and CSP/security headers.
          </p>
        </section>
      </main>
    </div>
  );
}
