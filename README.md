# Parallax — Solana Copy-Trade Reality Checker

**Parallax** is a Solana wallet and token forensics web app built for the **Long Tail Hackathon** (**Analytics, Data & Media** track). It exposes how much of Solana "Top Traders" leaderboard PnL is uncopyable (HFT bots, multi-pool relayers, router anomalies, and zero-buy transfer dumpers) and simulates what a copy-trader's execution actually looks like after latency (`+10s`, `+30s`, `+60s`, `+3m`).

- **Live App:** https://parallax-tau-one.vercel.app
- **Methodology & Exclusions:** https://parallax-tau-one.vercel.app/method
- **MIT Licensed:** See [LICENSE](./LICENSE)

---

## Empirical Study: Parallax Solana Reality Index (30 Pools · 600 Slots)

Captured live on **December 3, 2026** via reproducible script `npm run index:build` (`src/data/reality-index-snapshot.json`) across **30 qualifying Solana pools** (**600 Top-20 trader slots**, **448 unique wallets**):

| Cohort | Pools | Slots | Uncopyable Slots | Headline PnL | Human-Copyable PnL | Uncopyable PnL Share |
|---|---:|---:|---:|---:|---:|---:|
| **All 30 Qualifying Pools** | 30 | 600 | **508 (84.7%)** | **$3,822.71M** | **$187.85M** (4.9%) | **95.1%** |
| **24 Memecoins & Alts** (excl. stables & xStocks) | 24 | 480 | **388 (80.8%)** | **$2,095.80M** | **$187.85M** (9.0%) | **91.0%** |
| **23 Memes (Excl. `$TRUMP`)** | 23 | 460 | **372 (80.9%)** | **$1,003.87M** | **$73.47M** (7.3%) | **92.7%** |
| **2 Tokenized Equities (`$SPCXx`, `$CRCLx`)** | 2 | 40 | **40 (100.0%)** | **$46.39M** | **$0.00M** (0.0%) | **100.0%** |

- **Repeat Cross-Token Non-Human Wallets:** Just **73 repeat addresses** (appearing in Top 20 across `>= 2` tokens) occupy **224 / 600 slots (37.3%)** and **$2,294.77M (60.0%)** of all headline PnL.
- **#1 Multi-Pool Operator:** `AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51` (*FOMO App Relayer Co-Signer*) appears in **10 of 30 pools** with **2.11M+ swaps**.

---

## Zero-Key Demo Mode vs. Live Mode

Parallax runs **out of the box with no API key required** for hackathon judges and local reviewers:

- **Zero-Key Demo Mode (no `.env.local` needed):** When `COINGECKO_API_KEY` is unset, `/` loads the full 30-pool Reality Index (`0ms`), `/api/trending`, `/api/audit/token` (all 30 indexed pools), and `/api/audit/wallet` (2 live-captured contrast wallets: `#6 $STONK` Human Whale `GZetT3...J2vq` and FOMO Relayer `AgmLJB...JzN51`) directly from verified snapshot files.
- **Live Mode (Fail-Closed):** Once `COINGECKO_API_KEY` is configured, all audits query CoinGecko Analyst live and **never** fall back silently to demo snapshots on upstream failure.

---

## Setup

### 1. Run Locally (Zero-Key Demo Mode)

```bash
npm install
npm test
npm run dev
```

Open `http://localhost:3000`.

### 2. Enable Live Audits Across Any Solana Token or Wallet

```bash
cp .env.example .env.local
```

Add your CoinGecko Pro/Analyst API key to `.env.local` (never commit `.env.local` or `.env`):

```env
COINGECKO_API_KEY=your_actual_key_here
```

Optional scripts:

```bash
npm run probe        # Verify live schemas for all 10 CoinGecko endpoints
npm run index:build  # Re-run the 30-pool empirical study snapshot
npm run lint && npm run build
```

---

## How CoinGecko API is used

Parallax is a public open-source hackathon web app protected by server-only key isolation (`src/lib/coingecko.ts`), strict host/redirect/RPC egress validation, `cache: "no-store"` on keyed upstream `cgFetch` calls (avoiding background Next.js stale revalidation without `AbortSignal`), Edge CDN cache headers (`s-maxage`, `stale-while-revalidate` strictly for complete schema-verified non-degraded responses; degraded and error responses return `Cache-Control: no-store`), in-flight request coalescing, hard-capped per-IP rate limiting, concurrency caps, physical per-attempt/retry metering via local or optional shared Upstash Redis REST atomic counter (`COINGECKO_BUDGET_PER_MIN`, alongside provider-level CoinGecko key caps), and request-level deadline budgets so `COINGECKO_API_KEY` never leaves the server or touches browser code.

Parallax relies on CoinGecko Solana onchain endpoints as its core analytical engine (inspectable live via the in-app **API X-Ray** drawer):
- `/onchain/pools/megafilter` — screens active Solana liquidity pools with GT Score and volume/liquidity floors.
- `/onchain/networks/solana/tokens/{address}?include=top_pools` — fetches live token price, market cap, 24h volume, and primary liquidity pool.
- `/onchain/networks/solana/tokens/{address}/info` — checks mint/freeze authority, GT Score, and holder metadata.
- `/onchain/networks/solana/tokens/{address}/top_holders` — evaluates non-LP top-holder concentration.
- `/onchain/networks/solana/tokens/{address}/top_traders` — fetches top realized-PnL traders for a Solana token.
- `/onchain/wallets/{address}/pnl` — pulls Solana realized/unrealized PnL and top-30 token stats per wallet.
- `/onchain/networks/solana/wallets/{address}/trades` — inspects execution timestamps and swap cadence to detect bots and split entries.
- `/onchain/networks/solana/wallets/{address}/transfers` — cross-checks prior inbound token transfers against sold non-benchmark tokens to flag transfer-seeded sells.
- `/onchain/wallets/{address}/balances` — audits current SPL holdings, unpriced look-alikes (`value_usd: null`), and thin-pool exposure.
- `/onchain/networks/solana/pools/{pool}/ohlcv/minute` (with `before_timestamp` and `include_empty_intervals=true`) — supplies historical 1m price candles around each wallet trade to compute copy-trade entry/exit slippage under latency.

---

## How Solana is used

- **Solana Address Validation & Account Inspection (`src/lib/solana.ts`):** Uses `@solana/web3.js` `PublicKey` validation and direct `SOLANA_RPC_URL` `getAccountInfo` (`jsonParsed`) calls to distinguish SPL token mints from system wallets and verify mint/freeze authorities directly onchain.
- **Solana Onchain Forensics:** Every token, pool, top-trader, trade, transfer, and 1m OHLCV replay operates natively on Solana (`network = solana`) addresses and SPL token mints.

---

## Roadmap (Phase 3 — Before Final Submission)

- Read-only Phantom / Solflare wallet connect for 1-click personal wallet audit & SOL HODL benchmark.
- Solana Actions / Blinks endpoint (`/api/actions/audit`) for triggering wallet checks directly from X.
- Live product screenshots and `< 3` minute walkthrough video.

---

## Data Attribution & Disclaimer

**Data by CoinGecko API.**

All copy-trade delay simulations, bot/insider flags, copyability scores, and heuristics displayed in Parallax are computed by Parallax and are **not** official CoinGecko fields. Parallax is an informational analytics tool only and does not provide financial advice or price predictions.
