"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Clock,
  Gauge,
  Radar,
  ShieldCheck,
} from "lucide-react";
import { EmpiricalCheckCard } from "./EmpiricalCheckCard";

interface OverviewCommercialSectionsProps {
  memesCount: number;
  memesUncopyablePnlPct: number;
  totalSlotsAnalyzed: number;
  watchlistScreenedCount: number;
  watchlistExportCount: number;
  onOpenTrace: () => void;
}

interface QaItem {
  id: string;
  question: string;
  answer: string;
}

export function OverviewCommercialSections({
  memesCount,
  memesUncopyablePnlPct,
  totalSlotsAnalyzed,
  watchlistScreenedCount,
  watchlistExportCount,
  onOpenTrace,
}: OverviewCommercialSectionsProps) {
  const [openId, setOpenId] = useState<string>("893");

  const qaItems: QaItem[] = [
    {
      id: "893",
      question: `Why did ${memesUncopyablePnlPct.toFixed(1)}% of top-20 memecoin profit fail copy checks?`,
      answer: `In our Dec 3 sample of ${memesCount} Solana memecoins (340 top-20 slots across ${totalSlotsAnalyzed} total slots in 30 pools), wallets flagged by our copyability screen (shared app relayers, HFT/maker bots, transfer-funded or zero-buy sellers) accounted for ${memesUncopyablePnlPct.toFixed(1)}% of reported Top-20 realized PnL. We tested copy delay separately on individual wallet audits and our timed Jupiter quote check.`,
    },
    {
      id: "size-gate",
      question: "Why can a 90/100 wallet still FAIL a $1,000 copy order?",
      answer:
        "Cadence Score measures timing repeatability, not pool depth. Even our top Dec 6 snapshot survivor (90/100, -0.69% median +30s drag) trades pools with $352.56 median sampled external 1-minute flow. A $1,000 copy order is 283.6% of typical 1-minute volume (0 of 10 sampled minutes fit within our 10% cap), whereas $25 stays at 7.1% (7 of 10 fit).",
    },
    {
      id: "snapshot-vs-live",
      question:
        "Why can a Dec 6 snapshot score (90/100) differ from a live audit today?",
      answer:
        "Overview showcases the frozen Dec 3 / Dec 6 snapshot cohort for instant 0-API-call inspection. When you audit that same wallet live today, Parallax replays its newest CoinGecko swaps against live 1m pool candles. For example, 3Wxib dropped from 90/100 (Dec 6 snapshot) to amber 68/100 High Entry Drag (live, Dec 12) when newer buys suffered >5% median +30s drag.",
    },
    {
      id: "relayers",
      question: "How does Parallax catch shared app relayers like AgmLJB?",
      answer:
        "App wallets such as AgmLJB act as co-signers across many users (2.11M+ swaps in 10 of our 30 studied pools; 7.26M lifetime). Parallax cross-checks known operators and lets you run Inspect Co-Signers via live Solana RPC getTransaction (v1) to separate the transaction fee payer from the actual human trader.",
    },
    {
      id: "read-only",
      question: "Does connecting a wallet sign transactions or cost SOL?",
      answer:
        "No. Read-only. Nothing is signed. Wallet Standard connect (Phantom, Solflare, Backpack) or pasting an address reads your public Solana address solely to audit recent swaps or compare against whales. Zero approvals, zero message signing, and zero fees.",
    },
    {
      id: "endpoints",
      question: "Which CoinGecko API and Solana RPC checks power this?",
      answer:
        "Parallax combines CoinGecko Onchain DEX endpoints (/wallets/{addr}/pnl, /trades, /transfers, /balances, /pools/{pool}/ohlcv/minute, /pools/{pool}/trades/range, /tokens/{addr}, /rwas/{id}) with live Solana RPC (getAccountInfo, getTransaction v1, SNS .sol PDA resolution) and Jupiter Swap v1 two-quote estimates. Open API Trace anytime to inspect every upstream call.",
    },
    {
      id: "watchlist-filter",
      question: `Why does Watchlist show ${watchlistScreenedCount} screened vs ${watchlistExportCount} filtered export candidates?`,
      answer: `Out of ${watchlistScreenedCount} RPC-verified Watchlist candidates surviving the initial meme/protocol screen, Parallax hides extreme >=10x sell-heavy rows and known <70/100 caution wallets by default, leaving ${watchlistExportCount} candidates matching active filters (Run Pre-Copy Check before copying; GMGN/Axiom JSON exports top 50).`,
    },
    {
      id: "empirical-check",
      question: "How did you test the 1m OHLCV model against real Jupiter quotes?",
      answer:
        "We ran an empirical check across 102 pool-and-mint aligned Solana Mainnet swaps (from 120 candidates captured in one 6.4h session on Dec 12 across 15 pools and 4 DEXes; SHA-256 hash-chained log; 0 LLM tokens). At +30s, 92.0% of $25 quotes (n=100) and 88.0% of $100 quotes (n=100) stayed within modeled drag, while $1,000 clips dropped to 62.4% (n=93, P90 tail +573.8 bps). On a retrospective single-minute flow proxy, $1,000 exceeded 10% flow in 91 of 93 swaps (35/36 failures caught, 38.5% precision; blunt size cap rather than fill predictor), and Wallet Audit adds read-only POST /api/simulate (sigVerify: false) to test live RPC behavior without returning swapTransaction bytes.",
    },
  ];

  const doesNotKnowItems: Array<{ title: string; detail: string }> = [
    {
      title: "1-minute candles, not exact live fills",
      detail:
        "Delay drag models adverse price moves from CoinGecko 1m OHLCV candles plus a 35 bps fee floor, not live orderbook depth or Jito tips.",
    },
    {
      title: "Heuristic score weights (delay model checked live)",
      detail:
        "The 5-98 Copyability Score applies transparent deterministic penalties and caps; separately, the 1m OHLCV delay model and 10% flow guard were compared against timed Jupiter v1 quotes for 102 pool-and-mint aligned swaps from 120 candidates (paired counts vary by size and delay; retest/calibration.json).",
    },
    {
      title: "Recent swap window (10-40 legs)",
      detail:
        "Live cadence checks score the newest valid swaps returned by CoinGecko (up to 40 legs across 3 cursor pages), not multi-year history.",
    },
    {
      title: "Snapshot dates & surviving pools",
      detail:
        "Dec 3 / Dec 6 benchmark figures capture surviving Solana pools at snapshot time; live liquidity and wallet behavior drift continuously.",
    },
    {
      title: "Source-wallet PnL from CoinGecko",
      detail:
        "Headline profit reflects CoinGecko's top-30 token stats for the leader wallet, not guaranteed profit for a follower arriving later.",
    },
    {
      title: "Known relayers & partial RPC coverage",
      detail:
        "Known operators are flagged automatically; brand-new unlabeled relayers require Inspect Co-Signers (RPC) verification.",
    },
    {
      title: "Not a backtester or investment advice",
      detail:
        "Parallax is a pre-copy risk filter. Historical sample: actual execution fills depend on live liquidity, routing, and fees.",
    },
  ];

  return (
    <div className="space-y-8 pt-2">
      {/* How Parallax Works (3-step editorial band) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight text-[#111526]">
            How Parallax Filters Before You Copy
          </h2>
          <p className="text-xs text-[#5C647D]">
            Three deterministic checks run in parallel on CoinGecko data and Solana RPC.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E7F0] bg-white grid divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7F0] lg:grid-cols-3">
          <div className="p-5 sm:p-6 space-y-2">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF0FF] text-[#4F5BFF]">
              <Clock className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-bold text-[#111526]">
              Replay real copy delay
            </h3>
            <p className="text-xs text-[#474F66] leading-relaxed">
              Leaderboards report source-wallet PnL; a follower enters later and gets a different fill. Parallax replays each unique swap against CoinGecko 1m pool candles at +10s, +30s, +60s, and +3m so fast bots and entry spikes fail before you risk capital.
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-2">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF0FF] text-[#4F5BFF]">
              <Gauge className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-bold text-[#111526]">
              Stress-test order size ($1,000 vs $25)
            </h3>
            <p className="text-xs text-[#474F66] leading-relaxed">
              A clean trader in a thin pool breaks at retail clip sizes. Parallax measures ex-wallet 1-minute volume and caps recommended order size at 10% of typical 1m pool flow.
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-2">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF0FF] text-[#4F5BFF]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-bold text-[#111526]">
              Unmask relayers and transfers
            </h3>
            <p className="text-xs text-[#474F66] leading-relaxed">
              Catches shared app co-signers (AgmLJB), non-DEX inbound token dumpers, and Token-2022 issuer flags (xStocks) using live Solana RPC without ever requesting wallet signatures.
            </p>
          </div>
        </div>
      </section>

      <EmpiricalCheckCard variant="compact" />

      {/* Full-width Model Boundaries grid */}
      <section className="rounded-2xl border border-[#D5D9E6] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#4F5BFF] mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-lg font-bold tracking-tight text-[#111526]">
                What Parallax Does Not Know
              </h2>
              <p className="text-xs text-[#5C647D]">
                Transparent model limits so you know exactly what each score proves and what it omits.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/method"
              className="inline-flex items-center gap-1 rounded-lg border border-[#D5D9E6] bg-[#F8F9FB] px-3 py-1.5 font-semibold text-[#4F5BFF] hover:border-[#4F5BFF] transition"
            >
              Read full Methodology
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={onOpenTrace}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5D9E6] bg-[#F8F9FB] px-3 py-1.5 font-semibold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
            >
              <Radar className="h-3.5 w-3.5 text-[#4F5BFF]" />
              Open API Trace
            </button>
          </div>
        </div>

        <ul className="grid gap-3 md:grid-cols-2 text-xs leading-relaxed">
          {doesNotKnowItems.map((limit, idx) => (
            <li
              key={limit.title}
              className={`rounded-xl border border-[#E4E7F0] bg-[#F8F9FB] p-3.5 space-y-1 ${
                idx === doesNotKnowItems.length - 1 &&
                doesNotKnowItems.length % 2 === 1
                  ? "md:col-span-2"
                  : ""
              }`}
            >
              <div className="font-semibold text-[#111526]">
                {limit.title}
              </div>
              <p className="text-[#474F66]">{limit.detail}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Full-width Q&A Accordion */}
      <section id="qa" className="scroll-mt-20 space-y-3">
        <div className="space-y-1">
          <h2 className="text-lg font-bold tracking-tight text-[#111526]">
            Questions &amp; Answers
          </h2>
          <p className="text-xs text-[#5C647D]">
            Plain-English answers on scoring, order sizing, live drift, and data verification.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E7F0] bg-white divide-y divide-[#E4E7F0] overflow-hidden">
          {qaItems.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `qa-panel-${item.id}`;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() =>
                    setOpenId((prev) => (prev === item.id ? "" : item.id))
                  }
                  className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-[#F8F9FB] transition"
                >
                  <span className="text-sm font-semibold text-[#111526]">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#5C647D] transition-transform ${
                      isOpen ? "rotate-180 text-[#4F5BFF]" : ""
                    }`}
                  />
                </button>
                {isOpen ? (
                  <div
                    id={panelId}
                    className="px-5 pb-4 text-xs text-[#474F66] leading-relaxed"
                  >
                    {item.answer}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
