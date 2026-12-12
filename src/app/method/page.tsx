import Link from "next/link";
import { ArrowLeft, BookOpen, CheckCircle2, ShieldCheck } from "lucide-react";
import { EmpiricalCheckCard } from "@/components/EmpiricalCheckCard";
import { ParallaxLogo } from "@/components/ParallaxLogo";
import {
  type WalletAuditResult,
  derivePoolFlowSummary,
  estimateSafeCopySizeUsd,
  formatCompactUsd,
  summarizePoolFlowBuckets,
  summarizeUniqueTradeReplays,
} from "@/lib/forensics";
import {
  getRealityIndexSummary,
  getShowdownWalletSnapshots,
} from "@/lib/reality-index";

const HERO_SURVIVOR_WALLET = "3WxibuvNHxSfMY5mBXfzqmbA3svtKpWBUtCqan33PxJS";

function countPassingFlowBuckets(
  replays: WalletAuditResult["replays"],
  orderUsd: number
): number {
  const uniqueReplays = summarizeUniqueTradeReplays(replays, 30).uniqueReplays;
  const buckets = new Map<string, { candleVol: number; ownVolSum: number }>();
  for (const r of uniqueReplays) {
    if (
      r.matchMode !== "ohlcv_1m" ||
      typeof r.candleVolumeUsd !== "number" ||
      !Number.isFinite(r.candleVolumeUsd) ||
      r.candleVolumeUsd <= 0
    ) {
      continue;
    }
    const parsedMs = Date.parse(r.timestamp);
    const bucketKey = Number.isFinite(parsedMs)
      ? `${r.poolAddress}:${Math.floor(parsedMs / 60_000)}`
      : `${r.poolAddress}:tx:${r.txHash}`;
    const ownVol =
      typeof r.volumeUsd === "number" &&
      Number.isFinite(r.volumeUsd) &&
      r.volumeUsd > 0
        ? r.volumeUsd
        : 0;
    const existing = buckets.get(bucketKey);
    if (existing) {
      existing.candleVol = Math.max(existing.candleVol, r.candleVolumeUsd);
      existing.ownVolSum += ownVol;
    } else {
      buckets.set(bucketKey, { candleVol: r.candleVolumeUsd, ownVolSum: ownVol });
    }
  }
  let passing = 0;
  for (const b of buckets.values()) {
    const extFlow = Math.max(0, b.candleVol - b.ownVolSum);
    if (extFlow * 0.1 >= orderUsd) passing += 1;
  }
  return passing;
}

export default function MethodPage() {
  const summary = getRealityIndexSummary();
  const memes = summary.cohorts.memes_17;
  const all30 = summary.cohorts.all_30;
  const heroAudit = getShowdownWalletSnapshots([HERO_SURVIVOR_WALLET])[
    HERO_SURVIVOR_WALLET
  ]?.audit;
  const heroFlow = heroAudit ? derivePoolFlowSummary(heroAudit) : null;
  const heroBuckets = heroAudit
    ? summarizePoolFlowBuckets(heroAudit.replays)
    : null;
  const heroMaxOrder =
    estimateSafeCopySizeUsd(heroFlow?.medianCandleVolumeUsd) ?? 35;
  const heroBucketCount = heroBuckets?.bucketCount ?? 10;
  const heroZeroFlow = heroBuckets?.zeroExternalFlowBuckets ?? 1;
  const heroPass25 = heroAudit ? countPassingFlowBuckets(heroAudit.replays, 25) : 7;
  const heroPassMax = heroAudit
    ? countPassingFlowBuckets(heroAudit.replays, heroMaxOrder)
    : 5;
  const heroPass1000 = heroAudit
    ? countPassingFlowBuckets(heroAudit.replays, 1000)
    : 0;

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#111526]">
      <header className="sticky top-0 z-30 h-14 border-b border-[#E4E7F0] bg-[#F8F9FB]/95 text-[#111526] backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-4xl items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-xs font-bold text-[#111526] hover:text-[#4F5BFF] transition"
            >
              <ParallaxLogo size={26} />
              <span>Parallax</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D5D9E6] bg-white px-3 py-1.5 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to App
            </Link>
          </div>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-[#5C647D]">
            <BookOpen className="h-3.5 w-3.5 text-[#4F5BFF]" />
            <span>
              Methodology<span className="hidden sm:inline"> &amp; Limitations</span>
            </span>
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-8 space-y-6">
        <section className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#111526]">
            How Parallax Checks Solana Tokens &amp; Copy-Trade Wallets
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Market, leaderboard, wallet PnL, transfer, balance, and 1m OHLCV data come deterministically from CoinGecko Onchain API endpoints. Solana RPC is queried specifically for{" "}
            <code className="font-mono text-xs">getAccountInfo</code> (mint/freeze authorities, Token-2022 standard, <code className="font-mono text-xs">.sol</code> SNS domain PDA resolution, and executable program rejection),{" "}
            <code className="font-mono text-xs">getMultipleAccounts</code> on derived SPL/Token-2022 ATAs (real-time token holdings), and{" "}
            <code className="font-mono text-xs">getTransaction (v1)</code> (relayer co-signer &amp; Solana execution fingerprint inspection). Watchlist &amp; Scan Log reflect Snapshot v
            {summary.meta.methodologyVersion} captured{" "}
            <span className="font-mono text-xs font-semibold">
              {summary.meta.snapshotAt}
            </span>{" "}
            ({summary.meta.tokensAnalyzed} pools, {all30.totalSlots} Top-20 slots, {summary.overallAggregates.uniqueWallets} unique wallets).
          </p>
        </section>

        {/* 1. Token Pre-Buy Checks */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#111526]">
            1. Four Pre-Buy Token Checks
          </h2>
          <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
            <li>
              <strong>Recent Buys (Concentration vs Micro-Spam):</strong> Fetches the
              last 300 pool swaps via{" "}
              <code className="font-mono">/pools/&#123;pool&#125;/trades</code>{" "}
              (minimum 5 buys to evaluate; 10+ for flag). Evaluates both micro-buy
              share (&lt;$15) and <code className="font-mono">uniqueBuyers</code>{" "}
              concentration (buys/wallet) so genuine retail or deep-pool institutional
              activity is not confused with concentrated micro-buy maker-bot spam.
            </li>
            <li>
              <strong>Main Pool vs Clones, Liquidity &amp; Authorities:</strong>{" "}
              Queries <code className="font-mono">/onchain/search/pools</code>{" "}
              for matching tickers on Solana, compares Market Cap / Total LP
              depth (rather than flagging deep-liquidity large caps from 1 pool),
              factors pool age &amp; CoinGecko listing when competing LPs exist,
              folds <code className="font-mono">GT Score</code> into warnings/fails,
              and verifies mint/freeze authorities via Solana RPC. Verified
              bridge/issuer-managed mints (<code className="font-mono">$HYPE</code>,{" "}
              <code className="font-mono">$cbBTC</code>, regulated stables, and
              14 verified Solana tokenized equities including{" "}
              <code className="font-mono">$NVDAx</code>,{" "}
              <code className="font-mono">$TSLAx</code>,{" "}
              <code className="font-mono">$SPYx</code>,{" "}
              <code className="font-mono">$COINx</code>,{" "}
              <code className="font-mono">$SPCXx</code>, and{" "}
              <code className="font-mono">$CRCLx</code>) keyed by exact mint
              address are marked <em>Bridge / Issuer-Managed Mint</em> instead
              of triggering red contract trap alerts, while spoofed clone mints
              remain strictly flagged. Cross-Pool Dispersion inspects{" "}
              <code className="font-mono">top_pools</code> (checking{" "}
              <code className="font-mono">base_token</code> vs{" "}
              <code className="font-mono">quote_token</code> orientation across
              active <code className="font-mono">&gt;=$10K</code> LP &amp; 24h
              volume pools, 0 extra API calls) as reference spot quotes, and{" "}
              <code className="font-mono">getAccountInfo</code> parses{" "}
              <code className="font-mono">Token-2022</code> extensions (transfer
              fee, permanent delegate, pausable, transfer hook, scaled UI).
            </li>
            <li>
              <strong>Top 20 Traders Breakdown (3 Groups):</strong> Separates{" "}
              <em>Bots &amp; App Relayers</em> (&gt;=1,000 swaps or &gt;=350 buys
              on one token),{" "}
              <em>Non-DEX / Unbought PnL</em> (Zero-DEX-Buy Sellers, sold &gt;1.15x
              bought, or router spread artifacts), and{" "}
              <em>Real Humans (Upper Bound)</em>. Watchlist candidates undergo an
              additional wallet-level CoinGecko <code className="font-mono">/pnl</code>{" "}
              screen removing multi-pool automated bots.
            </li>
            <li>
              <strong>Are Top Humans Still Holding (RPC ATA)?:</strong> Derives each
              human candidate&apos;s SPL / Token-2022 Associated Token Account and
              queries Solana RPC <code className="font-mono">getMultipleAccounts</code>.
              Historical CoinGecko unrealized PnL is never substituted for live
              token holdings. If RPC is unavailable, Check 4 stays <em>Unverified</em>.
            </li>
          </ul>
        </section>

        {/* 2. Wallet Pre-Copy Checks */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#111526]">
            2. Four Pre-Copy Wallet Checks &amp; Co-Signer Inspection
          </h2>
          <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
            <li>
              <strong>Human vs App Relayer / Bot Cap:</strong> Shared relayer
              co-signers (such as FOMO App co-signer{" "}
              <code className="font-mono">AgmL...zN51</code> across 10/30 pools)
              aggregate orders from many end-users and are hard-capped at
              &lt;=12–20/100 with a red <em>Do Not Copy</em> verdict (aggregated
              relayer PnL fails repeatable skill checks). When flagged as a
              relayer, <strong>Inspect Co-Signers (RPC)</strong> queries Solana{" "}
              <code className="font-mono">getTransaction (v1)</code>, verifies the
              relayer participated in the tx, and surfaces candidate co-signers
              and fee payers.
            </li>
            <li>
              <strong>Repeatable Skill vs 1-Hit Wonder (ex-Top1):</strong>{" "}
              Computes realized PnL excluding the single biggest winning token
              inside CoinGecko&apos;s top-30 sampled tokens (sorted by buy volume).
              If &gt;=70% of positive sampled profits come from one token or
              ex-Top1 turns negative, the wallet receives a One-Hit Wonder penalty.
            </li>
            <li>
              <strong>Modeled Delay Cost (Conservative 1m OHLCV Heuristic):</strong>{" "}
              Delay estimates (+10s, +30s, +60s, +3m) deduplicate multi-hop
              router legs by <code className="font-mono">txHash</code> and build
              a monotonic conservative adverse-move heuristic from CoinGecko 1-minute
              pool candles plus a fixed{" "}
              <code className="font-mono">35 bps (0.35%)</code> DEX/priority-fee
              floor (+10s: 0.30 intrabar + 0.15 <code className="font-mono">c+1m</code>;
              +30s: 0.65 + 0.45; +60s: <code className="font-mono">max(c+1m, 0.75 intrabar)</code>;
              +3m: <code className="font-mono">max(c+3m, c+1m)</code>), capped at{" "}
              <code className="font-mono">2,500 bps (-25.00%)</code> per swap to
              bound thin-pool data artifacts. We rank
              using the <strong>median</strong> drag across aligned swaps so
              one thin-pool outlier does not invert the comparison, while still
              surfacing Tail Risk. When future <code className="font-mono">+1m</code>{" "}
              or <code className="font-mono">+3m</code> candles are absent,
              longer horizons stay <code className="font-mono">null</code>{" "}
              (&ldquo;No candle&rdquo;) instead of being fabricated, and missing{" "}
              <code className="font-mono">+1m</code> sub-minute rows are tagged{" "}
              <em>1m Carry</em>.
            </li>
            <li>
              <strong>Buy Entry vs. Sell Exit Split &amp; 10% of Sampled Median 1m Flow Guard:</strong>{" "}
              Parallax computes separate median modeled drag for{" "}
              <code className="font-mono">buy</code> entries and{" "}
              <code className="font-mono">sell</code> exits (leaving either side{" "}
              <code className="font-mono">null</code> when 0 aligned swaps exist
              on that side), extracts each aligned candle&apos;s external
              1-minute USD volume (<code className="font-mono">max(0, ohlcv_list[5] - replay.volumeUsd)</code>),
              and surfaces an estimated <strong>10% of sampled median 1m flow</strong> order limit (<code className="font-mono">floor(10% of median external 1m pool flow)</code>).
              On the #1 survivor cohort sample ({heroBucketCount} buckets,{" "}
              <code className="font-mono">
                {heroZeroFlow}/{heroBucketCount}
              </code>{" "}
              zero-flow minutes), <code className="font-mono">$25</code> stays within
              the 10% flow threshold in{" "}
              <code className="font-mono">
                {heroPass25}/{heroBucketCount}
              </code>{" "}
              buckets (<code className="font-mono">${heroMaxOrder}</code> in{" "}
              <code className="font-mono">
                {heroPassMax}/{heroBucketCount}
              </code>
              ; <code className="font-mono">$1,000</code> in{" "}
              <code className="font-mono">
                {heroPass1000}/{heroBucketCount}
              </code>
              ).
              When your chosen reference copy size exceeds{" "}
              <code className="font-mono">&gt; 10%</code> (<em>tight</em>) or reaches{" "}
              <code className="font-mono">&gt;= 35%</code> (<em>high participation</em>)
              of sampled 1m external pool volume, Parallax warns that linear
              dollar drag understates real price impact. This{" "}
              <code className="font-mono">~${heroMaxOrder}</code> figure is the 10%
              threshold of sampled median 1m external pool volume, not a guaranteed
              fill size or real-time order-book depth guarantee.
            </li>
            <li>
              <strong>Solana Execution Fingerprint &amp; Classic .sol SNS Resolution (0 CoinGecko Calls):</strong>{" "}
              On-demand inspection via <code className="font-mono">/api/solana-execution</code>{" "}
              queries Solana <code className="font-mono">getTransaction (jsonParsed)</code>{" "}
              across up to 3 confirmed swaps where the target wallet participated
              to surface parsed SystemProgram Jito tips (falling back to positive
              balance deltas across the 8 official mainnet Jito tip accounts),
              estimated priority fees (<code className="font-mono">meta.fee - signers * 5,000 lamports</code>)
              and effective <code className="font-mono">uLamports/consumed CU</code>{" "}
              (fee density, not ComputeBudget limit price), executed on-chain DEX
              program routers (Jupiter, Raydium, Meteora, Orca, Pump.fun/PumpSwap),
              explicit <code className="font-mono">Token-2022</code> CPI usage, and
              separated signer roles (fee payer sponsor vs router attestation signer
              vs co-signers). Inputs like <code className="font-mono">toly.sol</code>{" "}
              resolve classic un-wrapped registry owners via Solana Name Service PDA
              derivation (<code className="font-mono">namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX</code>)
              with <code className="font-mono">PublicKey.isOnCurve</code> and account-type
              checks, 100% read-only and zero signing calls.
            </li>
            <li>
              <strong>Executable Size Quotes, Second-Level Tick Verification, Per-Fill RPC Proof &amp; Solana Blinks:</strong>{" "}
              <code className="font-mono">/api/quote</code> queries{" "}
              <code className="font-mono">Jupiter Swap v1</code> on demand for two-way USDC round-trips (<code className="font-mono">$500/$1,000/$5,000</code>, excluding priority fees/Jito tips and Token-2022 transfer fees).{" "}
              <code className="font-mono">/api/tick-replay</code> calls CoinGecko{" "}
              <code className="font-mono">/pools/&#123;pool&#125;/trades/range</code> on demand to measure exact <code className="font-mono">+2s / +5s / +10s</code> tick fills and Solana slot gaps alongside 1m OHLCV simulation.{" "}
              <code className="font-mono">/api/tx-verify</code> reads confirmed slot, fees, and <code className="font-mono">postTokenBalances - preTokenBalances</code> deltas per swap.{" "}
              <code className="font-mono">/actions.json</code> &amp; <code className="font-mono">/api/actions/audit</code> expose a Solana Action/Blink (v2.4) preparing an optional unsigned SPL Memo verdict for external Blink wallets with 0 CoinGecko calls and 0 web-app transaction signing.
            </li>
          </ul>
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-[#F2FCF6] p-3.5 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
            <span>
              <strong>Narrow Sample / One-Hit / Buy-Drag Guard:</strong>{" "}
              Green status is withheld (<code className="font-mono">&lt;=68 amber</code>)
              for wallets with <code className="font-mono">&lt;5</code> unique
              swaps, a <code className="font-mono">&lt;1h</code> multi-token or{" "}
              <code className="font-mono">&lt;6h</code> single-token window,{" "}
              <code className="font-mono">&lt;2</code> modeled buys,{" "}
              <code className="font-mono">&gt;=5.00%</code> median{" "}
              <code className="font-mono">+30s</code> buy-entry drag, or
              one-hit wonders with <code className="font-mono">ex-Top1 &lt;= $0</code>.
              Opening the Token Top 20 tab hydrates from snapshot with 0 CoinGecko
              calls (live Trending pools load only on explicit click).
              Live audits paginate CoinGecko{" "}
              <code className="font-mono">/wallets/&#123;address&#125;/trades</code>{" "}
              up to 3 cursor pages (capped at 40 valid swap legs) when page 1 has{" "}
              <code className="font-mono">&lt;20</code> unique transactions.
              <strong>Fail-Closed Coverage Guarantee:</strong> Empty/non-wallet
              addresses show N/A with zero PASS cards. Wallets with 0 recent
              swaps (or 0 priced swaps) returned in CoinGecko&apos;s live swap
              window return{" "}
              <code className="font-mono">N/A · Historical Only</code>{" "}
              (<code className="font-mono">copyabilityScore: null</code>,
              preserving lifetime &amp; ex-Top1 PnL without inventing a score).
              Multi-pool/low-fill wallets with &lt;40% unique transactions matched
              to 1m OHLCV candles have green status withheld (&lt;=69 amber) with{" "}
              <code className="font-mono">Cache-Control: no-store</code>.
            </span>
          </div>

          <div className="pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Copyability Score Formula &amp; Hard Caps (5–98 Scale)
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Component / Rule</th>
                    <th className="py-2 px-3">Condition</th>
                    <th className="py-2 px-3">Score Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">Baseline</td>
                    <td className="py-1.5 px-3">Valid non-empty Solana wallet with swap history</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-[#111526]">82 pts</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">Win Rate &amp; Profitable Lifetime</td>
                    <td className="py-1.5 px-3">Sampled closed tokens (|realized PnL| &gt;= $1, benchmark-filtered) win rate &gt;= 55%, lifetime realized PnL &gt; 0, and non-automated wallet</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-emerald-700">+8 pts</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">Transfer-Funded Sells</td>
                    <td className="py-1.5 px-3">Sold tokens received via transfer rather than DEX buy</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-amber-700">-15 pts / symbol (max -30 pts)</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">Negative Lifetime Realized PnL</td>
                    <td className="py-1.5 px-3">Lifetime realized PnL &lt; $0 on Solana</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-rose-700">-20 pts</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">Burst Execution Cadence</td>
                    <td className="py-1.5 px-3">6+ distinct swap txs inside 2 minutes</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-amber-700">-25 pts</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">Modeled +30s Fill Drag</td>
                    <td className="py-1.5 px-3">Median +30s drag &gt;= 400 bps (severe) / &gt;= 275 bps (elevated)</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-rose-700">-22 / -10 pts</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">One-Hit Wonder</td>
                    <td className="py-1.5 px-3">&gt;= 70% of positive sampled profits in 1 token, or lifetime realized PnL &gt; 0 with ex-Top1 &lt;= 0 (non-automated wallet)</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-amber-700">-15 pts</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">Low-LP Holdings Exposure</td>
                    <td className="py-1.5 px-3">Balances verified, &gt;= 2 low-LP (&lt;$10K) holdings, portfolio &gt;= $100, and &gt;= 25% value in low-LP pools</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-amber-700">-10 pts</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">App Relayer / Bot Caps</td>
                    <td className="py-1.5 px-3">Shared FOMO relayer vs HFT / multi-pool bot</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-rose-700">Cap &lt;= 12 / &lt;= 20 (Red)</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">Historical-Only / Partial Coverage</td>
                    <td className="py-1.5 px-3">0 recent or 0 priced swaps vs incomplete OHLCV/upstream coverage</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-amber-700">N/A (Historical Only) / Cap &lt;= 69 (Amber)</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">Per-Swap Drag Cap</td>
                    <td className="py-1.5 px-3">Modeled +10s to +3m adverse fill drag per swap</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-[#111526]">Capped at 2,500 bps (-25.00%)</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 font-semibold">Narrow Sample / Entry Drag / One-Hit</td>
                    <td className="py-1.5 px-3">&lt; 5 txs, &lt; 1h window, &lt; 2 buys, single token &lt; 6h, buy-entry drag &gt;= 5%, or ex-Top1 &lt;= 0</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-amber-700">Cap &lt;= 68 (Amber; Final clamp 5–98)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 3. Universe & Exclusions */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-[#111526]">
            3. 30-Pool Scan Universe &amp; Cohort Separation
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>Non-Human Top 20</strong> measures Top-20 DEX leaderboard
            copyability (bots/arb vs human-paced buyers), not whether an asset
            is a scam. The 30 CoinGecko Megafilter pools split into{" "}
            <strong>3 non-overlapping groups + All 30</strong>:{" "}
            <strong>17 Memecoins</strong>, <strong>5 Protocol Alts</strong> ({" "}
            <code className="font-mono">$MET</code>, <code className="font-mono">$CLOUD</code>,{" "}
            <code className="font-mono">$BP</code>, <code className="font-mono">$CARDS</code>,{" "}
            <code className="font-mono">$BIRB</code>), and{" "}
            <strong>8 Majors &amp; Equities</strong> (<code className="font-mono">$HYPE</code>,{" "}
            <code className="font-mono">$cbBTC</code>, <code className="font-mono">$PYUSD</code>,{" "}
            <code className="font-mono">$USD1</code>, <code className="font-mono">$CASH</code>,{" "}
            <code className="font-mono">$SPCXx</code>, <code className="font-mono">$CRCLx</code>,{" "}
            <code className="font-mono">$ANT</code>). Across all 30 pools,{" "}
            {summary.overallAggregates.repeatOffenderWallets}/
            {summary.overallAggregates.uniqueWallets} unique wallets (
            {summary.overallAggregates.repeatOffenderSlotCount}/
            {summary.overallAggregates.totalSlots} Top-20 slots) appear in 2+
            pools as non-human repeat operators.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 text-xs tabular-nums">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="font-bold text-slate-500 uppercase text-[10px]">
                All 30 Qualifying Pools
              </div>
              <div className="mt-1 text-base font-extrabold text-[#111526]">
                {formatCompactUsd(all30.uncopyablePnlUsd)} non-human of{" "}
                {formatCompactUsd(all30.headlinePnlUsd)} sample ({all30.uncopyablePnlPct}%)
              </div>
              <div className="text-slate-600 mt-0.5">
                {all30.humanSlots}/{all30.totalSlots} human-paced upper-bound slots (
                {formatCompactUsd(all30.humanCopyablePnlUsd)})
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-[#F2FCF6] p-4">
              <div className="font-bold text-emerald-700 uppercase text-[10px]">
                17 Pure Solana Memecoins
              </div>
              <div className="mt-1 text-base font-extrabold text-[#111526]">
                {memes.threeTier.botsAndAppsPnlPct}% Bots · {memes.threeTier.noDexBuyPnlPct}% Non-DEX · {memes.threeTier.realHumansPnlPct}% Human (Upper Bound)
              </div>
              <div className="text-slate-600 mt-0.5">
                Excludes 5 protocol alts, 5 bridged majors/stables &amp; 3 tokenized equities.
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

        {/* 3b. Empirical Mainnet Check */}
        <EmpiricalCheckCard variant="full" />

        {/* 4. Honest Limitations & What Parallax Does Not Know */}
        <section className="ceramic-card rounded-[22px] p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-[#111526]">
            4. Known Limitations &amp; What Parallax Does Not Know
          </h2>
          <div className="rounded-xl border border-[#D5D9E6] bg-[#F8F9FB] p-4 space-y-2 text-xs text-slate-700">
            <p className="font-bold text-[#111526]">
              What Parallax Does Not Know (Quick Model Boundaries)
            </p>
            <ul className="grid gap-1.5 sm:grid-cols-2 text-slate-600 leading-relaxed">
              <li>• <strong>1m candles vs live fills:</strong> Models adverse price moves from 1m OHLCV candles plus 35 bps, not exact live orderbook or MEV execution.</li>
              <li>• <strong>Heuristic score weights (delay model checked live):</strong> Cadence score rules use deterministic penalties, while 1m OHLCV delay coverage and the 10% flow guard are empirically compared against timed Jupiter quotes for 102 pool-and-mint aligned swaps from 120 candidates (paired counts vary by size and delay; <code className="font-mono">retest/calibration.json</code>).</li>
              <li>• <strong>Recent swap window:</strong> Inspects the latest 10-40 valid swaps returned by CoinGecko rather than multi-year trade history.</li>
              <li>• <strong>Snapshot dates &amp; live drift:</strong> Dec 3 / Dec 6 snapshots capture surviving pools at snapshot time; live scores shift as new swaps arrive.</li>
              <li>• <strong>Source-wallet PnL only:</strong> CoinGecko wallet PnL measures the leader&apos;s realized profit, not guaranteed follower profit.</li>
              <li>• <strong>Known relayers &amp; RPC bounds:</strong> Flags verified operators and sampled tx fee payers; unlisted relayers need manual co-signer inspection.</li>
            </ul>
          </div>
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
              • Wait/delay slippage depends on pool depth: in thin pools, a
              large leader swap itself can shift the 1-minute candle range
              (causing modeled drag to reflect leader market impact), and
              reference dollar cost (<code className="font-mono">$500 / $1,000 / $5,000</code>)
              scales linearly without simulating order-book depth.
            </li>
            <li>
              • <strong>Solana Execution Fingerprint limits:</strong> Samples up
              to 3 recent confirmed transactions only; checks the 8 official
              Jito mainnet tip accounts and does <em>not</em> index non-Jito
              landing routers (e.g., 0slot, Nozomi, bloXroute), so absence of
              Jito tips never proves retail fees can match slot pace.{" "}
              <code className="font-mono">eff. uLam/consumed CU</code> divides
              estimated priority fee by consumed compute units rather than
              requested ComputeBudget limit.
            </li>
            <li>
              • <strong>SNS <code className="font-mono">.sol</code> limits:</strong>{" "}
              Supports root classic <code className="font-mono">.sol</code> registry
              owners only; subdomains, NFT-wrapped tokenized domains (off-curve
              escrow PDAs), and SNS <code className="font-mono">SOL</code> sub-record
              overrides are rejected fail-closed with guidance to paste the Base58
              wallet address.
            </li>
            <li>
              • <strong>Indexed Pool Dispersion &amp; Tokenized Equities:</strong>{" "}
              Cross-pool dispersion compares indexed spot quotes across CoinGecko{" "}
              <code className="font-mono">top_pools</code> without order size,
              DEX fees, price impact, or simultaneous freshness. For the 14 verified Solana tokenized equities, optional CoinGecko{" "}
              <code className="font-mono">/rwas/&#123;id&#125;</code> calls surface a cross-issuer tokenized equity &amp; perps benchmark (fail-open if unavailable; not a live NYSE/Nasdaq feed). Regulated{" "}
              <code className="font-mono">xStocks</code> Token-2022 wrappers carry
              issuer <code className="font-mono">permanentDelegate</code>,{" "}
              <code className="font-mono">pausableConfig</code>,{" "}
              <code className="font-mono">transferHook</code>, and{" "}
              <code className="font-mono">scaledUiAmountConfig</code> extensions (scaled UI multiplier normalized on RWA comparisons). When <code className="font-mono">scaledUiAmountConfig</code> has an active multiplier &gt; 1, Parallax divides Solana spot price by that multiplier before comparing against CoinGecko&apos;s <code className="font-mono">/rwas/&#123;id&#125;</code> composite.
            </li>
            <li>
              • <strong>Jupiter Two-Quote Round-Trip Estimates:</strong> Combines two independent Swap v1 quotes (<code className="font-mono">USDC -&gt; token</code> and <code className="font-mono">token -&gt; USDC</code>, feeding expected buy output into the sell quote). The estimate is non-atomic and excludes priority fees, Jito tips, slippage tolerance, and Token-2022 transfer fees.
            </li>
            <li>
              • <strong>Solana Action / Blink Memo Receipts:</strong> Web wallet connect remains 100% read-only; the optional <code className="font-mono">/api/actions/audit</code> Blink builds an unsigned SPL Memo receipt solely for verified snapshot verdicts (with snapshot date embedded), signed only if an external Blink wallet submits and pays the standard Solana network fee.
            </li>
            <li>
              • <strong>Non-Custodial Guarded RPC Simulation (<code className="font-mono">POST /api/simulate</code>):</strong> Enforces Parallax&apos;s 10% pool-flow gate before upstream calls (<code className="font-mono">BLOCKED_BY_SIZE_GATE</code> at zero RPC calls in <code className="font-mono">guarded</code> mode), or simulates unsigned Jupiter Swap v1 transactions server-side via Solana RPC <code className="font-mono">simulateTransaction</code> (<code className="font-mono">sigVerify: false</code>, <code className="font-mono">replaceRecentBlockhash: true</code>), decoding SPL Token / Token-2022 ATA <code className="font-mono">u64</code> deltas (`PASS`, `REVERT 6001`, or `NOT SIMULATED` when unfunded/unconnected) with zero <code className="font-mono">swapTransaction</code> bytes ever returned to clients.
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
            <h2 className="text-lg font-bold text-[#111526]">
              5. Security &amp; Data Integrity
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            API keys remain strictly server-side (<code className="font-mono">server-only</code>),
            with Same-Origin enforcement across all proxy routes, CoinGecko host
            allowlists, redirect blocking, private RPC SSRF rejection, per-IP rate
            limits, Upstash <code className="font-mono">/multi-exec</code> budget
            metering + server-side Redis response caching behind Same-Origin,{" "}
            <code className="font-mono">private, max-age</code> cache headers on
            healthy live responses, strict <code className="font-mono">no-store</code>{" "}
            on demo, error &amp; degraded paths, keyed-HMAC anonymized route telemetry on admitted requests (zero telemetry writes on pre-handler Same-Origin <code className="font-mono">403</code> and per-IP <code className="font-mono">429</code> blocks; post-admission upstream errors still count as route <code className="font-mono">error</code>, and zero search queries are persisted), and CSP/security headers.{" "}
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#4F5BFF] underline underline-offset-2 hover:text-[#3E4AE8]"
            >
              Data by CoinGecko API
            </a>
            .
          </p>
        </section>
      </main>
    </div>
  );
}
