import { Activity, Clock, ShieldAlert, Terminal } from "lucide-react";
import { isCoinGeckoConfigured } from "@/lib/coingecko";

const PLANNED_ENDPOINTS = [
  "/onchain/pools/megafilter",
  "/onchain/networks/solana/tokens/{address}/info",
  "/onchain/networks/solana/tokens/{address}/top_holders",
  "/onchain/networks/solana/tokens/{address}/top_traders",
  "/onchain/wallets/{address}/pnl",
  "/onchain/networks/solana/wallets/{address}/trades",
  "/onchain/networks/solana/wallets/{address}/transfers",
  "/onchain/wallets/{address}/balances",
  "/onchain/networks/solana/pools/{pool}/ohlcv/minute",
];

export default function Home() {
  const apiReady = isCoinGeckoConfigured();

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#090b0f] text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-zinc-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/30 bg-emerald-500/10 font-mono text-sm font-bold text-emerald-300">
              P/
            </span>
            <div>
              <span className="font-semibold tracking-tight text-zinc-100">
                Parallax
              </span>
              <span className="ml-2 text-xs font-mono text-zinc-400">
                SOLANA COPY-TRADE REALITY CHECKER
              </span>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs ${
              apiReady
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/40 bg-amber-500/10 text-amber-300"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                apiReady ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {apiReady
              ? "CoinGecko Analyst Key Detected"
              : "Awaiting Analyst Key (Phase 0)"}
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-14">
        <section className="max-w-3xl space-y-5">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-emerald-400">
            Analytics, Data &amp; Media · Phase 0 Scaffold
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            Leaderboard PnL is not the trade you get.
          </h1>
          <p className="text-base leading-relaxed text-zinc-400 sm:text-lg">
            Parallax audits Solana top-trader wallets and pools using live
            CoinGecko onchain data, flags bots and inbound-transfer insiders,
            and simulates your real PnL after{" "}
            <span className="font-mono text-zinc-200">+10s / +30s / +60s</span>{" "}
            copy-trade latency.
          </p>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
            <Clock className="h-5 w-5 text-emerald-400" />
            <h2 className="mt-3 text-sm font-semibold text-zinc-100">
              Latency PnL Engine
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              Replays wallet entries and exits against minute-level pool OHLCV
              candles under realistic copy delay.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
            <ShieldAlert className="h-5 w-5 text-emerald-400" />
            <h2 className="mt-3 text-sm font-semibold text-zinc-100">
              Bot &amp; Insider Flags
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              Cross-checks trade cadence, inbound token transfers prior to
              sells, and token mint/freeze risk.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
            <Activity className="h-5 w-5 text-emerald-400" />
            <h2 className="mt-3 text-sm font-semibold text-zinc-100">
              API X-Ray Transparency
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              Zero fabricated metrics. Every number maps back to live CoinGecko
              onchain Solana endpoints.
            </p>
          </div>
        </section>

        <section className="mt-8 rounded-xl border border-zinc-800 bg-zinc-950 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-zinc-300">
              <Terminal className="h-4 w-4 text-emerald-400" />
              Next Step: Live Schema Probe
            </div>
            <span className="font-mono text-xs text-zinc-500">
              npm run probe
            </span>
          </div>
          <p className="mt-3 text-sm text-zinc-400">
            Once your CoinGecko Analyst API key arrives, copy{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-xs text-zinc-200">
              .env.example
            </code>{" "}
            to{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-xs text-zinc-200">
              .env.local
            </code>{" "}
            and run{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-xs text-emerald-300">
              npm run probe
            </code>{" "}
            to lock the live response schemas across all 9 Solana endpoints:
          </p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {PLANNED_ENDPOINTS.map((endpoint) => (
              <li
                key={endpoint}
                className="rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-3 py-2 font-mono text-xs text-zinc-300"
              >
                {endpoint}
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-zinc-800/80 bg-zinc-950/60">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4 text-xs text-zinc-500">
          <span>
            Data by{" "}
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-emerald-300"
            >
              CoinGecko API
            </a>
          </span>
          <span>
            Analytics computed by Parallax · Informational only, not financial
            advice.
          </span>
        </div>
      </footer>
    </div>
  );
}
