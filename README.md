<p align="left">
  <img src="./public/parallax-logo.png" alt="Parallax Logo" width="56" height="56" />
</p>

# Parallax — Solana Pre-Trade & Pre-Copy Risk Desk

**Parallax** is a non-custodial pre-trade and pre-copy risk desk for Solana crypto tokens and tokenized US equities (`xStocks`). Built 100% from scratch for the **CoinGecko x Superteam "Long Tail" Solana Hackathon** (`Dec 1–15, 2026`, **Trading & Financial Markets** track), it answers one question in 5 seconds: **how much Solana Top-20 PnL survives basic copyability?**

> **Headline Finding (17 Pure Solana Memecoins · 340 Top-20 Slots):** **89.3%** of Top-20 PnL in the Dec 3 sample (**73.2%** of trader slots · median pool **75%** · **88.8%** excluding `$TRUMP`) fell outside Parallax's human-copyable heuristic (for example automated bot cadence, shared app relayers, unbought DEX sell-vs-buy gaps, or price/frequency anomalies) — tightening to **89.7%** by profit (**79.7%** of slots · **90%** excluding `$TRUMP`) when re-classified with the current multi-token bot registry (`0` unexplained drift across `600` slots). Even the **#1 human survivor (`90/100`)** hits **283.6%** of sampled 1m pool flow at **$1,000** (ceiling **~$35/order** at 10% flow; drops to **7.1%** at **$25**).

### 3-Wallet Snapshot Showdown (`0` CoinGecko Calls on Overview)

| Role | Address | Score & Verdict | +30s Median Drag | 10%-Flow Order Reality & Key Flags |
|---|---|---|---|---|
| **#1 Survivor** | `3WxibuvN...PxJS` | **90/100** · `Copyable Cadence` | **-0.69%** (`10/10 exact`) | **Max ~$35/order** (`$1,000 = 283.6%` exceeds · `$25 = 7.1%` ok; `1/10` buckets `$0` ext flow) |
| **#2 Caution** | `GZetT3...J2vq` | **45/100** · `Transfer-Funded Sells` | **-0.48%** (`4/8 exact`) | Sold tokens that arrived by transfer, not DEX buys (`ZEC`, `TTWO`, `ANT`); 74% of profit from one token |
| **#3 Trap** | `AgmLJB...zN51` | **12/100** · `Do Not Copy · App Relayer` | **-1.57%** (`0/8 exact`) | Shared FOMO app relayer across `10/30` pools (`2.11M+` swaps) |

### Can You Trust These Numbers? (`0`-Key Deterministic Retest)

Run the offline verifier directly against the pinned raw snapshots (`0` CoinGecko calls, `0` unexplained drift):

```bash
npm run verify:retest
```

- **Full Audit Ledger:** [retest/RESULTS.md](./retest/RESULTS.md) · **Machine-Readable Proof:** [retest/results.json](./retest/results.json) (SHA-256 input hashes, `600`-slot `classifyTopTrader` reconciliation, `10`-bucket `poolFlow1m` recomputation, fail-closed metadata checks, and synthetic `$NVDAx` Token-2022 `scaledUiAmount` code-path fixture — hand-written test inputs, not market data).

### Core Modules

- **Copy-Trade Decision Engine (`Compare` & `Wallet Audit`):** Compares 2–3 wallets head-to-head across `+10s`, `+30s`, `+60s`, and `+3m` 1m OHLCV delay curves, runs on-demand **second-level `+2s / +5s / +10s` tick tape verification** (`/pools/{pool}/trades/range` with Solana slot gap), checks `1m` ex-wallet pool flow participation (`$25 / $500 / $1,000 / $5,000`) with **Max Order (`<=10%` of 1m pool flow)** + expandable **Source & Math** bucket provenance, separates Buy Entry vs. Sell Exit drag, disqualifies shared app relayers and HFT/maker bots, exports PNG/CSV/JSON, and verifies individual swaps on Solana RPC on demand.
- **Executable Pre-Trade Desk (`Token & xStocks Audit`):** Audits memecoins and **14 verified Solana tokenized US equities** (`$NVDAx`, `$TSLAx`, `$SPYx`, `$AAPLx`, `$COINx`, `$METAx`, `$AMZNx`, `$GOOGLx`, `$MSFTx`, `$MSTRx`, `$QQQx`, `$SPCXx`, `$CRCLx`, `$ANT`) with anti-clone mint checks, `Token-2022` extension inspection, cross-pool price dispersion, optional **CoinGecko `/rwas/{id}` Global RWA Benchmark & Perps comparison**, and on-demand **Jupiter Swap v1 two-quote round-trip estimates** (`$500 / $1,000 / $5,000` USDC cost in bps & `$`).
- **Zero Web Signing & Shareable Solana Blinks:** Connects read-only to Phantom, Solflare, or Backpack (`0` web transaction signing), generates dynamic per-wallet share cards (`/w/<address>` + `/api/og`), and exposes an optional Solana Action / Blink (`/actions.json`, `/api/actions/audit`) where an external Blink wallet may optionally sign a public SPL Memo receipt (network fee only) strictly for verified snapshot verdicts.

- **Live Production App:** https://parallax.tatthang.io
- **Methodology & Exclusions (Footer & Inline Links):** https://parallax.tatthang.io/method
- **MIT Licensed:** See [LICENSE](./LICENSE)

---

## Screenshots

| Clean Overview Landing (`0` CoinGecko Calls on Load) | Head-to-Head Compare (`Max Order 10% Flow` & Upward Curve) |
|---|---|
| ![Parallax Overview Landing](./docs/screenshots/overview-landing.png) | ![Compare Showdown and Delay Curve](./docs/screenshots/compare-showdown.png) |

| Deep Wallet Audit (RPC Fingerprint, Max Order 10% Flow & CSV/JSON) | Token & xStocks Desk (Global RWA Benchmark & Jupiter v1 Quote) |
|---|---|
| ![Wallet Audit Verdict and Execution Fingerprint](./docs/screenshots/wallet-audit.png) | ![NVDAx Token Audit with CoinGecko RWA Benchmark](./docs/screenshots/xstocks-rwa.png) |

---

## What Parallax Solves

1. **Copy-Delay Decay Modeling (`Compare` & `Wallet Audit`):** Headline leaderboard PnL assumes instant block-0 execution. Parallax replays each wallet's unique swap transactions against CoinGecko `1m` OHLCV pool candles (with worst-case intra-candle modeling + 35 bps fee floor) across `+10s`, `+30s`, `+60s`, and `+3m`, ranking multiple candidate wallets dynamically by delay-adjusted survival.
2. **Relayer & Bot Filtering (`App Relayer Unmasking`):** Automatically detects shared app co-signers (such as `AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51`, `2.11M+` swaps across `10/30` pools) and multi-pool HFT/maker bots, with one-click Solana RPC `getTransaction (v1)` inspection to reveal underlying co-signers.
3. **Fail-Closed Edge Guards:** Caps narrow single-token (`< 6h`) and low-sample (`< 5` swaps) wallets at amber `<= 68`, excludes synthetic/anomalous fills before trade slicing, verifies off-DEX inbound transfer dumping, and withholds green verdicts whenever upstream coverage is partial.
4. **Read-Only Personal Self-Check:** Connect Phantom, Solflare, or Backpack via Solana Wallet Standard (with dedicated provider fallback) or paste any public Solana Base58 address to inspect your own copyability score or benchmark `Compare Me vs Whale` with **zero transaction signing or message approvals**.
5. **On-Chain Equities (`xStocks`), `Token-2022` Extensions & Jupiter v1 Two-Quote Round-Trip Estimates:** Audits 14 verified Solana tokenized stocks (`$NVDAx`, `$TSLAx`, `$SPYx`, `$AAPLx`, `$COINx`, `$METAx`, `$AMZNx`, `$GOOGLx`, `$MSFTx`, `$MSTRx`, `$QQQx`, `$SPCXx`, `$CRCLx`, `$ANT`) with issuer-managed authority recognition, `Token-2022` extension inspection (`transferFeeConfig`, `permanentDelegate`, `pausableConfig`, `transferHook`, `scaledUiAmountConfig`), cross-pool price dispersion (`top_pools`), and on-demand **Jupiter Swap v1 two-quote round-trip estimates** (`$500 / $1,000 / $5,000` buy/sell routes, Jupiter-reported price impact, and estimated cost in bps & `$`).
6. **Second-Level Tick Replay, Solana Execution Fingerprint, Per-Fill RPC Proof & Classic `.sol` SNS Lookup:** On-demand `/api/tick-replay` queries CoinGecko `/pools/{pool}/trades/range` (`per_page=300` + cursor pagination) for `+2s / +5s / +10s` fill drag & Solana slot gaps; `/api/tx-verify` verifies confirmed slot, fees, and exact BigInt `postTokenBalances - preTokenBalances` deltas per swap on demand; `/api/solana-execution` & `/api/unmask` inspect Jito tips, priority fees, DEX program routers, and signer roles (`0` extra CoinGecko calls); `/w/<address>` + `/api/og` + Solana Action `/api/actions/audit` power shareable cards and verified-snapshot SPL Memo Blinks while keeping the web app 100% read-only (`0` web signing; external Blink wallets pay standard network fee if they sign a Memo receipt).

---

## What Was Built from December 1, 2026 Onwards

Parallax is a **100% greenfield build created during the December 1–15, 2026 hackathon window**:

- **Empirical Forensics Study (`src/data/reality-index-snapshot.json`):** Built `scripts/build_reality_index.mjs` and audited 30 qualifying Solana liquidity pools (`600` Top-20 slots, `448` unique wallets) plus on-chain ATA holding verification (`snapshot-wallet-verifications.json`).
- **Deterministic Scoring & Latency Engine (`src/lib/forensics.ts`):** Implemented CoinGecko 1m OHLCV swap-window replay (`limit=1000`, multi-hop transaction deduplication), worst-case slippage drag curves (`+10s`/`+30s`/`+60s`/`+3m`), transfer-dumper cross-checks, clone-token warnings, and head-to-head wallet ranking.
- **Full-Stack Next.js App (`src/components/*`, `src/app/api/*`):** Shipped Clean `Overview` landing, Head-to-Head Compare, Deep Wallet Audit + PNG/CSV/JSON exporters, Token Top-20 Risk Inspector + Global RWA Benchmark, Pre-Screened Watchlist (`Still Holding` first, `Ex-$TRUMP Outliers` default), `30-Pool Scan Log`, Methodology page (`/method`), and an in-app `API Trace` drawer showing live endpoints and latencies.
- **Read-Only Wallet Connect (`src/lib/wallet-connect.ts`, `src/components/WalletConnectButton.tsx`):** Authored a strictly read-only Wallet Standard + injected Phantom/Solflare/Backpack fallback module portaled cleanly outside sticky blur containers, enforcing Solana chain filtering and manual Base58 fallback.
- **Security Hardening & Quota Protection (`src/lib/rate-limit.ts`):** Added server-only API key isolation, host/RPC/Jupiter SSRF egress validation, Same-Origin request guards (`403 no-store` on direct external API scrapes across all 10 protected API routes), Upstash Redis SHA-256 L2 response caching + atomic minute budgets, `0`-call Overview & snapshot hydration (`Refresh Live Data` on demand), keyed-HMAC anonymized route telemetry on admitted API requests (`USAGE_METRIC_SALT`, zero writes on pre-handler Same-Origin `403` / per-IP `429` blocks and zero search queries persisted), and a `59`-case automated Node test suite (`npm test`) plus offline `600`-slot deterministic verifier (`npm run verify:retest`).

---

## Empirical Study: Parallax Solana Reality Index (30 Pools · 600 Slots)

Captured live on **December 3, 2026** (`methodologyVersion 1.0.0`, reproducible via `npm run index:build`) across **30 qualifying Solana pools** (`600` Top-20 trader slots, `448` unique wallets):

| Cohort | Pools | Slots | Uncopyable Slots | Headline PnL | Human PnL (Upper Bound) | Uncopyable PnL Share |
|---|---:|---:|---:|---:|---:|---:|
| **All 30 Qualifying Pools** | 30 | 600 | **508 (84.7%)** | **$3,822.71M** | **$187.85M** | **95.1%** |
| **17 Solana Memecoins** | 17 | 340 | **249 (73.2%)** | **$1,743.63M** | **$187.07M** | **89.3%** |
| **5 Protocol & Ecosystem Alts** | 5 | 100 | **99 (99.0%)** | **$187.78M** | **$0.77M** | **99.6%** |
| **8 Bridged Majors, Stables & Equities** | 8 | 160 | **160 (100.0%)** | **$1,891.30M** | **$0.00M** | **100.0%** |

- **Live Cohort Benchmark:** Leading headline focuses on the **17 Pure Solana Memecoins (`89.3%` uncopyable PnL · `73.2%` slots · `88.8%` ex-`$TRUMP`)**, while **All 30 Qualifying Pools** (`95.1%`) is preserved as full control context (`49.5%` of its headline denominator is bridged majors, stables, and tokenized equities).
- **Repeat Cross-Token Non-Human Wallets:** **73 repeat addresses** (`>= 2` tokens) occupy **224 / 600 slots (37.3%)** and **$2,294.77M (60.0%)** of total headline PnL.
- **Top Multi-Pool Operator:** `AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51` (*FOMO App Relayer Co-Signer*) appears in **10 of 30 pools** with **2,114,655 sampled swaps**.
- **Watchlist Screening (`22` Meme & Protocol Pools):** Removed `348` flagged slots (`265` unique addresses) plus `21` hidden automated/burst/transfer-seeded wallets (`91` raw candidates -> **70 watchlist candidates** verified against on-chain RPC holdings).

---

## Zero-Key Demo Mode vs. Live Mode

Parallax runs out of the box with **no API keys required**, and behaves **fail-closed** when live keys are configured:

- **Zero-CoinGecko-Call Landing & Snapshot Compare (`/`):** Cold loads on `/` land cleanly on **Overview** (`0` preloaded wallets, `0` CoinGecko calls on initial load; browser calls `/api/health` only). Opening `Wallet Audit` or clicking `Load Sample` / `Load 3-Wallet Showdown` hydrates the 3-wallet showdown (`3WxibuvN...PxJS` `#1 90/100 Copyable Cadence` with `10/10` exact OHLCV swaps across 5 tokens, `GZetT3...J2vq` `#2 45/100 Transfer-Funded Sells · Verify Before Copying`, `AgmLJB...zN51` `12/100 Do Not Copy · App Relayer`) from `src/data/demo-wallets.json` with `0` CoinGecko calls, tagged `Cached Demo Snapshot` with a secondary **`Refresh Live`** / **`Refresh Live Data`** button.
- **Zero-Key Demo Mode (when `COINGECKO_API_KEY` is unset):** Powers `/`, all 30 indexed pools on `/api/audit/token`, trending pools, and the 3 pre-verified showdown wallets on `/api/audit/wallet` offline from verified snapshot files.
- **Live Fail-Closed Mode (when `COINGECKO_API_KEY` is set):** Queries CoinGecko live for arbitrary Solana tokens, tickers, and wallets without silently falling back to stale demo files on upstream error.

---

## Local Setup & Verification

### 1. Run Locally (Zero-Key Demo Mode)

```bash
npm install
npm test            # 59 automated unit & route tests (forensics, hardening, API routes)
npm run verify:retest  # Deterministic 0-key recomputation of 600 slots, buckets & RWA fixture
npm run lint
npm run dev
```

Open `http://localhost:3000`.

### 2. Enable Live Audits Across Any Solana Token or Wallet

Copy `.env.example` (contains placeholder variables only — **no real secrets**):

```bash
cp .env.example .env.local
```

Configure in `.env.local`:

```env
COINGECKO_API_KEY=your_coingecko_analyst_or_pro_key
# Optional overrides & shared Redis L2 cache/budget:
# COINGECKO_API_BASE_URL=https://pro-api.coingecko.com/api/v3
# SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
# UPSTASH_REDIS_REST_URL=
# UPSTASH_REDIS_REST_TOKEN=
```

Optional verification & snapshot scripts:

```bash
npm run probe        # Verify CoinGecko Onchain schemas (10 Onchain endpoints)
npm run index:build  # Rebuild the 30-pool empirical study snapshot
npm run build        # Production Next.js build
```

---

## How CoinGecko API is Used

All `COINGECKO_API_KEY` traffic across the 14 CoinGecko API endpoint families below (13 Solana Onchain endpoints + Global RWA) is isolated server-side (`src/lib/coingecko.ts`) with strict host/redirect egress checks, per-IP rate limiting, request-level budgets, in-flight coalescing, SHA-256 keyed Upstash Redis L2 caching (`src/lib/rate-limit.ts`), and inspectable provenance via the in-app **API Trace** drawer:

- `/onchain/pools/megafilter` — screens active Solana pools (and Trending discovery) with GT Score and liquidity/volume floors.
- `/onchain/networks/solana/tokens/{address}?include=top_pools` — fetches price, FDV/market cap, 24h volume, and primary liquidity pools for dispersion checks.
- `/onchain/networks/solana/tokens/{address}/info` — checks metadata, GT Score, and token trust hints.
- `/onchain/networks/solana/tokens/{address}/top_holders` — evaluates non-LP Top-10 holder concentration.
- `/onchain/networks/solana/tokens/{address}/top_traders` — pulls Top-20 realized-PnL slots per pool.
- `/onchain/networks/solana/pools/{pool}/trades` — fetches recent pool swaps for maker-bot concentration screening.
- `/onchain/search/pools` — discovers competing Solana pools for anti-clone ticker checks.
- `/onchain/wallets/{address}/pnl` — fetches lifetime realized/unrealized PnL and top-30 token stats.
- `/onchain/networks/solana/wallets/{address}/trades` — inspects execution timestamps and multi-hop swap legs to detect bursts and bots.
- `/onchain/networks/solana/wallets/{address}/transfers` — checks inbound token transfers prior to sells to catch non-DEX transfer dumpers.
- `/onchain/wallets/{address}/balances` — audits current SPL holdings, unpriced assets, and low-liquidity exposure.
- `/onchain/networks/solana/pools/{pool}/ohlcv/minute` (`limit=1000`, `before_timestamp`, `include_empty_intervals=true`) — supplies 1m OHLCV candles and candle USD volume (`ohlcv_list[5]`) around historical swaps to model `+10s` to `+3m` worst-case drag and ex-wallet 1m participation.
- `/onchain/networks/solana/pools/{pool}/trades/range` (`from`, `to`) — runs on-demand per-swap second-level (`+2s / +5s / +10s`) tick tape verification with Solana slot gaps and clickable Solscan reference transactions.
- `/rwas/{id}` (`tokens=true`, `tokenized_market_data=true`, `perps_market_data=true`) — surfaces cross-issuer tokenized equity & perps benchmarks alongside Solana spot quotes across the 14 verified Solana tokenized stocks (dividing Solana spot by active Token-2022 `scaledUiAmountConfig` multipliers when present; fail-open if unavailable).

---

## How Solana is Used

- **Solana Account, Token-2022 Extensions & Classic `.sol` SNS Verification (`src/lib/solana.ts`):** Uses `@solana/web3.js` `PublicKey` validation and live `SOLANA_RPC_URL` `getAccountInfo` calls to separate SPL/Token-2022 mints and executable programs from system wallets (blocking quota waste with HTTP `400`), verify active Mint & Freeze authorities, inspect `Token-2022` extensions (`transferFeeConfig`, `permanentDelegate`, `pausableConfig`, `transferHook`, `scaledUiAmountConfig`), and resolve classic un-wrapped `.sol` Solana Name Service registry owners via deterministic PDA derivation (`namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX`) + `PublicKey.isOnCurve` checks.
- **Per-Fill On-Chain Verification & Execution Fingerprint (`getTransaction v1`):** `/api/tx-verify` verifies any individual swap's confirmed slot, fees, and `postTokenBalances - preTokenBalances` deltas on demand; `/api/solana-execution` and `/api/unmask` inspect up to 3 confirmed swaps (`0` extra CoinGecko calls) for Jito tips, priority fees, DEX program routers, `Token-2022` CPI activity, and separated signer roles (`feePayer` sponsor vs Known Jupiter Signer vs co-signers).
- **Solana Actions / Blinks & Read-Only Wallet Connect (`/actions.json`, `/api/actions/audit`, `src/lib/wallet-connect.ts`):** Exposes an Action v2.4 Blink endpoint building an optional unsigned SPL Memo verdict receipt for external Blink wallets (`0` CoinGecko calls), while the web app connects strictly read-only to Phantom, Solflare, and Backpack with zero signing calls.

---

## Data Attribution & Disclaimer

**Data by CoinGecko API.**

All copy-delay survival scores, bot/relayer detections, transfer-dumper alerts, and heuristics in Parallax are computed deterministically by Parallax and are **not** official CoinGecko metrics. Parallax is a pre-trade analytics tool and does not provide financial advice or guarantee future returns.
