<p align="left">
  <img src="./public/parallax-logo.png" alt="Parallax Logo" width="56" height="56" />
</p>

# Parallax · Solana Pre-Copy Filter

**89.3% of top-20 memecoin profit went to wallets that fail copy checks** in our Dec 3 sample across 17 Solana memecoins. Parallax is a Solana pre-copy filter (not a PnL backtester) that supports **instant 0-call Snapshot Demo Mode AND Live Solana Mainnet audits for any wallet, `.sol` domain, memecoin, or xStock** before you copy.

| Role | Wallet | Score & Verdict | +30s Drag | Key Decision Check |
|---|---|---|---|---|
| **#1 Survivor** | `3WxibuvN...PxJS` | **90/100** · `Copyable Cadence` | **-0.69%** (`10/10` exact) | Wallet-level 10% cap across pools ≈ `$35/order` (`1/10` zero-flow; `$25` fits `7/10` buckets; `$1,000` fits `0/10`, `283.6%` of median). Latest `FOLD` buy hit 25% model cap at `+30s`. |
| **#2 Caution** | `GZetT3...J2vq` | **45/100** · `Transfer-Funded Sells` | **-0.48%** (`4/8` exact) | Flagged `ZEC`, `TTWO`, `ANT`; `STONK` is 74% of top-30 profit. Dec 6 snapshot predates same-tx filtering (`ZEC`/`ANT` show same-tx cross-pool legs; only a sell is visible for `TTWO`). |
| **#3 Trap** | `AgmLJB...zN51` | **12/100** · `Shared Relayer` | **-1.57%** (`0/8 exact`) | Shared FOMO app relayer across `10/30` pools (`2.11M+` in-pool swaps; `7.26M` lifetime) |

- **Live App:** https://parallax.tatthang.io · **Methodology:** https://parallax.tatthang.io/method
- **Demo Video (1:44):** [Watch Live Demo on YouTube](https://youtu.be/ZqUQq1hkdhg)

Verify all numbers locally from the pinned processed snapshots and live empirical Mainnet logs (`0` CoinGecko calls, `0` unexplained drift):

```bash
npm run verify:retest
npm run verify:calibration -- --check
npm test
```

Full ledger: [retest/RESULTS.md](./retest/RESULTS.md) · Machine-readable proof: [retest/results.json](./retest/results.json) (includes synthetic `$NVDAx` `scaledUiAmount` fixture with hand-written inputs, not market data) · Empirical calibration ledger: [retest/calibration_plan.md](./retest/calibration_plan.md) & [retest/calibration.json](./retest/calibration.json).

### Headline Context & Core Modules

- **Cohort Detail (`17` Memecoins · `340` Slots):** `89.3%` of Top-20 PnL (`73.2%` of trader slots, median pool `75%`, `88.8%` excluding `$TRUMP`) fell outside copy checks; re-running today's multi-token bot registry across the pinned Dec 3 index yields `89.7%` by profit (`79.7%` of slots, `90%` ex-`$TRUMP`, `23` registry updates, `0` unexplained drift across `600` slots).
- **Copy-Trade Decision Engine (`Compare` & `Wallet Audit`):** Compares 2-3 wallets across `+10s`, `+30s`, `+60s`, and `+3m` 1m OHLCV delay curves (per-swap drag capped at `2,500 bps` / `-25.00%`), runs on-demand second-level `+2s / +5s / +10s` tick checks, measures `10%` of sampled median 1m ex-wallet pool flow (`$25 / $500 / $1,000 / $5,000`), and verifies Solana RPC co-signers and Jito tips on demand.
- **Executable Pre-Trade Desk (`Token & xStocks Audit`):** Audits memecoins and 14 verified Solana tokenized stocks / pre-IPO wrappers (`$NVDAx`, `$TSLAx`, `$SPYx`, `$AAPLx`, `$COINx`, `$METAx`, `$AMZNx`, `$GOOGLx`, `$MSFTx`, `$MSTRx`, `$QQQx`, `$SPCXx`, `$CRCLx`, `$ANT`) with anti-clone checks, `Token-2022` inspection, optional `/rwas/{id}` Global RWA Benchmark comparison, and Jupiter Swap v1 round-trip quotes.
- **Zero Web Signing & Blinks:** Strictly read-only wallet connect (`0` web transaction signing), shareable cards (`/w/<address>`), and optional SPL Memo Blinks via external wallets.
- **MIT Licensed:** See [LICENSE](./LICENSE).

---

## Screenshots

| Clean Commercial Overview (`0` CoinGecko Calls on Load) | Head-to-Head Compare (`10% of Sampled Median 1m Flow` & Delay Curve) |
|---|---|
| ![Parallax Overview Landing](./docs/screenshots/overview-landing.png) | ![Compare Showdown and Delay Curve](./docs/screenshots/compare-showdown.png) |

| Questions & What Parallax Does Not Know (`#qa`) | Deep Wallet Audit (Snapshot Replay, `10% Flow Guard` & Export) |
|---|---|
| ![Parallax Q&A and Model Limits](./docs/screenshots/overview-qa.png) | ![Wallet Audit Verdict and Execution Fingerprint](./docs/screenshots/wallet-audit.png) |

---

## What Parallax Solves

1. **Copy-Delay Decay Modeling (`Compare` & `Wallet Audit`):** Leaderboards report source-wallet PnL; a follower enters later and gets a different fill. Parallax replays each wallet's unique swap transactions (paginating `/wallets/{address}/trades` up to 3 cursor pages when `< 20` unique txs) against CoinGecko `1m` OHLCV pool candles (conservative intra-candle modeling + 35 bps fee floor) across `+10s`, `+30s`, `+60s`, and `+3m`, ranking candidate wallets dynamically by delay-adjusted survival.
2. **Relayer & Bot Filtering (`App Relayer Unmasking`):** Flags known shared app relayers (such as `AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51`, `2.11M+` swaps across `10/30` pools) and multi-pool HFT/maker bots, with on-demand Solana RPC `getTransaction (v1)` inspection to reveal underlying co-signers.
3. **Fail-Closed Edge Guards:** Caps `< 5` swaps, `< 1h` multi-token windows, `< 2` modeled buys, `< 6h` single-token windows, and `>= 5.00%` buy-entry drag wallets at amber `<= 68`, excludes synthetic/anomalous fills before trade slicing, verifies off-DEX inbound transfer dumping, filters `>= 10x` sell-heavy Watchlist rows by default, and withholds green verdicts whenever upstream coverage is partial.
4. **Read-Only Personal Self-Check:** Connect Phantom, Solflare, or Backpack via Solana Wallet Standard (with dedicated provider fallback) or paste any public Solana Base58 address to inspect your own copyability score or benchmark `Compare Me vs Whale` with **zero transaction signing or message approvals**.
5. **On-Chain Equities (`xStocks`), `Token-2022` Extensions & Jupiter v1 Two-Quote Round-Trip Estimates:** Audits 14 verified Solana tokenized stocks / pre-IPO wrappers (`$NVDAx`, `$TSLAx`, `$SPYx`, `$AAPLx`, `$COINx`, `$METAx`, `$AMZNx`, `$GOOGLx`, `$MSFTx`, `$MSTRx`, `$QQQx`, `$SPCXx`, `$CRCLx`, `$ANT`) with issuer-managed authority recognition, `Token-2022` extension inspection (`transferFeeConfig`, `permanentDelegate`, `pausableConfig`, `transferHook`, `scaledUiAmountConfig`), cross-pool price dispersion (`top_pools`), and on-demand **Jupiter Swap v1 two-quote round-trip estimates** (`$500 / $1,000 / $5,000` buy/sell routes, Jupiter-reported price impact, and estimated cost in bps & `$`).
6. **Second-Level Tick Replay, Solana Execution Fingerprint, Per-Fill RPC Proof & Classic `.sol` SNS Lookup:** On-demand `/api/tick-replay` queries CoinGecko `/pools/{pool}/trades/range` (`per_page=300` + cursor pagination) for `+2s / +5s / +10s` fill drag & Solana slot gaps; `/api/tx-verify` verifies confirmed slot, fees, and exact BigInt `postTokenBalances - preTokenBalances` deltas per swap on demand; `/api/solana-execution` & `/api/unmask` inspect Jito tips, priority fees, DEX program routers, and signer roles (`0` extra CoinGecko calls); `/w/<address>` + `/api/og` + Solana Action `/api/actions/audit` power shareable cards and verified-snapshot SPL Memo Blinks while keeping the web app 100% read-only (`0` web signing; external Blink wallets pay standard network fee if they sign a Memo receipt).
7. **Pre-Registered Empirical Mainnet Check (`retest/calibration.json`) & Non-Custodial Guarded RPC Simulator (`POST /api/simulate`):** Tested our exported `computeDelayedTradeOutcome` `1m` OHLCV delay curve against `102` pool-and-mint aligned Solana Mainnet swaps (from `120` captured candidates in one `6.4h` Dec 12 session across `15/15` manifest pools and `4/4` DEXes; `586` SHA-256 tamper-evident hash-chained records; `0` LLM tokens; `15` post-hoc CoinGecko OHLCV calls). At `+30s`, `92.0%` of `$25` (`95% CI 84.2%–98.1%`, `n=100`) and `88.0%` of `$100` (`95% CI 78.1%–96.5%`, `n=100`) Jupiter Swap v1 quotes stayed within modeled drag, while `$1,000` dropped to `62.4%` (`P90 tail +573.8 bps`, `n=93`), which is why `Wallet Audit` warns on large clips and can block them before RPC via `POST /api/simulate` (`BLOCKED_BY_SIZE_GATE` with `0` upstream calls in `guarded` mode, or `simulateTransaction` with `sigVerify: false`, Token/Token-2022 ATA `u64` decoding, and zero `swapTransaction` bytes returned).

---

## System Architecture

```mermaid
flowchart LR
  CG["CoinGecko API (14 Endpoint Families)"] --> Proxy["Server-Side Proxy & Guardrails (Key Isolation · Same-Origin · Upstash Redis L2 Cache/Budget)"]
  RPC["Solana Mainnet RPC (getAccountInfo & getTransaction v1)"] --> Proxy
  JUP["Jupiter Swap v1 (Two-Quote Round-Trip)"] --> Proxy
  Proxy --> Engine["Deterministic Forensics Engine (1m OHLCV Replay · 10% Flow Guard · 74/74 Tests · verify:retest)"]
  Engine --> UI["Next.js UI (Zero-Key Snapshot Mode · Live Mainnet Desk · Read-Only Wallet Standard)"]
```

---

## What Was Built from December 1, 2026 Onwards

Parallax is a **100% greenfield build created during the December 1–15, 2026 hackathon window**:

- **Empirical Forensics Study (`src/data/reality-index-snapshot.json`):** Built `scripts/build_reality_index.mjs` and audited 30 qualifying Solana liquidity pools (`600` Top-20 slots, `448` unique wallets) plus on-chain ATA holding verification (`snapshot-wallet-verifications.json`).
- **Deterministic Scoring & Latency Engine (`src/lib/forensics.ts`):** Implemented CoinGecko 1m OHLCV swap-window replay (`limit=1000`, cursor pagination up to 3 pages / 40 valid swap legs, multi-hop transaction deduplication), conservative intra-candle slippage curves (`+10s`/`+30s`/`+60s`/`+3m`), transfer-dumper cross-checks, clone-token warnings, and head-to-head wallet ranking.
- **Full-Stack Next.js App (`src/components/*`, `src/app/api/*`):** Shipped Clean `Overview` landing, Head-to-Head Compare, Deep Wallet Audit + PNG/CSV/JSON exporters, Token Top-20 Risk Inspector + Global RWA Benchmark, Pre-Screened Watchlist (`Still Holding` first, `Ex-$TRUMP Outliers` & `Hide >=10x Sells` defaults), `30-Pool Scan Log`, Methodology page (`/method`), and an in-app `API Trace` drawer showing live endpoints and latencies.
- **Read-Only Wallet Connect (`src/lib/wallet-connect.ts`, `src/components/WalletConnectButton.tsx`):** Authored a strictly read-only Wallet Standard + injected Phantom/Solflare/Backpack fallback module portaled cleanly outside sticky blur containers, enforcing Solana chain filtering and manual Base58 fallback.
- **Security Hardening & Quota Protection (`src/lib/rate-limit.ts`):** Added server-only API key isolation, host/RPC/Jupiter SSRF egress validation, Same-Origin request guards (`403 no-store` on direct external API scrapes across all 11 protected API routes), Upstash Redis SHA-256 L2 response caching + atomic minute budgets, `0`-call Overview & snapshot hydration (`Refresh Live Data` / `Load Live Trending` strictly on demand), keyed-HMAC anonymized route telemetry on admitted API requests (`USAGE_METRIC_SALT`, zero writes on pre-handler Same-Origin `403` / per-IP `429` blocks and zero search queries persisted), and a `74`-case automated Node test suite (`npm test`) plus offline `600`-slot deterministic verifier (`npm run verify:retest`).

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
- **Top Multi-Pool Operator:** `AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51` (*FOMO App Relayer Co-Signer*) appears in **10 of 30 pools** (**2,114,655** swaps inside those 10 pools; **7,262,685** lifetime swaps on Solana per CoinGecko Dec 6 wallet PnL).
- **Watchlist Screening (`22` Meme & Protocol Pools):** Removed `348` flagged slots (`265` unique addresses) plus `21` hidden automated/burst/transfer-seeded wallets (`91` raw candidates -> **70 watchlist candidates** verified against on-chain RPC holdings).

### Live Mainnet Stress-Test Catches (Beyond the 3 Pinned Cases)

| Target / Wallet | Context | Verified Verdict & Forensic Catch |
|---|---|---|
| `$BOME` Top #1 (`AcLH...ST8z`) | Live token Top-20 audit | Flagged `+$7.21M` headline PnL: 1 buy at `$0.01385` vs 14 sells dumping `530M` tokens (`$7.23M` lower) |
| `Bvov...npfr` | Live Watchlist audit (`$CLAUDIA`) | Capped amber **`68/100 · Exit Unverified · Verify Before Copying`** (`0` modeled sells, fail-closed `E3`) |
| `Wugi` (`862T...`) | Live Dec 8 Pump.fun / trending stress test | Audited **`43/100`**: verified `E1` excludes same-tx DEX buy outputs so swaps never trigger false transfer penalties |
| `neo` | Live trending stress test (`$mihao`) | **`90/100`** green cadence surfaced with inline **`Size-capped ~$19/order`** pool-flow warning |
| `FHpc...7wCT` | Multi-pool automated bot stress test | **`557,517` swaps** across pinned pools caught by `KNOWN_AUTOMATED_BOTS` registry & RPC co-signer classification |

### Empirical Mainnet Check (`102` Aligned Swaps / `120` Candidates · `15/15` Pools · `4/4` DEXes · `6.4h` Session)

Collected in one `6.4h` live session on Dec 12 (`08:08–14:35 UTC`; `118` regular pool swaps + `2` Watchlist swaps; post-audit filter excluded `16` wrong-mint pool swaps and `2` Watchlist swaps lacking pool metadata before both model replay and flow checks). Reproducible via `npm run verify:calibration -- --check` from tamper-evident SHA-256 hash-chained telemetry ([calibration_raw.jsonl](./retest/calibration_raw.jsonl) rooted in `SHA-256(retest/calibration_plan.md) = 22c6f5feab12...`, head `cdc3b6d63441...`, `0 ws_gap`, `0` LLM tokens):

| Clip Size (`+30s`) | Paired (`n`) | NoRoute / Late / Missing1m | Within Model `P(R <= M)` | Bootstrap `95% CI` | `R > M` Tail (`P90`) | `MAE` | Median Realized vs Model |
|---|---:|---:|---:|---:|---:|---:|---:|
| **`$25`** | `100` | `0 / 0 / 2` | **`92.0%`** | `84.2%–98.1%` | `8` (`+126.6 bps`) | `84.7 bps` | `-2.0` vs `35.0 bps` |
| **`$100`** | `100` | `0 / 0 / 2` | **`88.0%`** | `78.1%–96.5%` | `12` (`+111.2 bps`) | `76.9 bps` | `+4.5` vs `35.0 bps` |
| **`$1,000`** | `93` | `0 / 7 / 2` | **`62.4%`** | `40.4%–84.6%` | `35` (`+573.8 bps`) | `155.2 bps` | `+34.0` vs `35.0 bps` |

- **10% Pool-Flow Guard (`+30s`, retrospective event-minute proxy):** In this sample a `$1,000` clip exceeded 10% of the event minute's flow (ex-leader) in `91` of `93` swaps (`TP=35, FP=56, TN=1, FN=1`; precision `38.5%` vs `38.7%` base failure rate), blocking almost every `$1,000` clip. At `$25` it flagged `60` of `100` (`TP=7, FP=53, TN=35, FN=5`; precision `11.7%` vs `12.0%` base rate). Read it as a blunt size cap on a retrospective single-minute proxy (distinct from `Wallet Audit`'s multi-bucket median), paired with on-demand `POST /api/simulate` for checking specific routes.
- **Supplemental `$100` / `+30s` Flat 35 bps Comparison (`n=100`, post-hoc, same sample, not pre-registered):** `1m OHLCV` model vs constant `35 bps` floor: `MAE` `76.9` vs `144.0 bps`, conservative coverage `88.0%` vs `74.0%`. Calm-minute median sits at the `35 bps` fee floor; the model ignores order size.

---

## Zero-Key Demo Mode vs. Live Mode

Parallax runs out of the box with **no API keys required**, and behaves **fail-closed** when live keys are configured:

- **Zero-CoinGecko-Call Landing, Token Top-20 Snapshot & Compare (`/`):** Cold loads on `/` land on the commercial **Overview** (`0` live CoinGecko calls; browser calls `/api/health` only), paired with an interactive **How It Works**, **Empirical Mainnet Check**, **What Parallax Does Not Know** panel, and **8-item Q&A Accordion (`#qa`)**. Opening `Token Top 20` hydrates `$STONK` from the Dec 3 snapshot (`0` CoinGecko calls; live Trending loads only via `Load Live Trending`; `?source=snapshot` returns `404 snapshot_unavailable` fail-closed for unindexed mints). Opening `Wallet Audit` or `Compare` hydrates the 3-wallet showdown (`3WxibuvN...PxJS` `90/100 Copyable Cadence` with `10/10` exact OHLCV swaps across 5 tokens on Dec 6 snapshot, `GZetT3...J2vq` `45/100 Transfer-Funded Sells · Verify Before Copying`, `AgmLJB...zN51` `12/100 Do Not Copy · App Relayer`) from `src/data/demo-wallets.json` with `0` CoinGecko calls.

### What Parallax Does Not Know

- **1-minute candles, not exact live fills:** Models adverse price moves from CoinGecko 1m OHLCV candles plus 35 bps, not exact live orderbook depth or Jito tips.
- **Heuristic score weights (delay model checked live):** Copyability scores (5-98) use fixed deterministic penalty rules; separately, the `1m` OHLCV delay curve and `10%` flow guard were checked live against `102` pool-and-mint aligned Mainnet Jupiter Swap v1 swaps ([retest/calibration.json](./retest/calibration.json)).
- **Recent swap window (`10-40` legs):** Scores the newest valid swaps returned by CoinGecko rather than multi-year history.
- **Snapshot dates & live drift:** Dec 3 / Dec 6 benchmark figures reflect surviving pools at snapshot time; live scores shift as new swaps arrive (e.g., `3Wxib` dropped to amber `68/100 High Entry Drag` live on Dec 12 when live buy drag crossed `5%`).
- **Source-wallet PnL only:** Headline profit measures the source wallet's CoinGecko top-30 realized PnL, not guaranteed follower profit.
- **Known relayers & partial RPC bounds:** Flags verified operators and sampled tx fee payers; brand-new unlabeled relayers require manual `Inspect Co-Signers (RPC)` checks.
- **Zero-Key Demo Mode (when `COINGECKO_API_KEY` is unset):** Powers `/`, all 30 indexed pools on `/api/audit/token`, trending pools, and the 3 pre-verified showdown wallets on `/api/audit/wallet` offline from verified snapshot files.
- **Live Fail-Closed Mode (when `COINGECKO_API_KEY` is set):** Queries CoinGecko live for arbitrary Solana tokens, tickers, and wallets without silently falling back to stale demo files on upstream error.

---

## Local Setup & Verification

### 1. Run Locally (Zero-Key Demo Mode)

```bash
npm install
npm test            # 74 automated unit, hardening, calibration & route tests
npm run verify:retest       # Deterministic 0-key recomputation of 600 slots, buckets & RWA fixture
npm run verify:calibration -- --check  # Deterministic SHA-256 chain & 120-swap calibration check
npm run lint
npm run dev
```

Open `http://localhost:3000`.

### 2. Enable Live Audits Across Any Solana Token or Wallet

Copy `.env.example` (contains placeholder variables only · **no real secrets**):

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
npm run probe        # Verify core CoinGecko Onchain schemas (10 schema probes)
npm run index:build  # Rebuild the 30-pool empirical study snapshot
npm run build        # Production Next.js build
```

---

## How CoinGecko API is Used

All `COINGECKO_API_KEY` traffic across the 14 CoinGecko API endpoint families below (13 Solana Onchain endpoints + Global RWA) is isolated server-side (`src/lib/coingecko.ts`) with strict host/redirect egress checks, per-IP rate limiting, request-level budgets, in-flight coalescing, SHA-256 keyed Upstash Redis L2 caching (`src/lib/rate-limit.ts`), and inspectable provenance via the in-app **API Trace** drawer:

- `/onchain/pools/megafilter` · screens active Solana pools (and Trending discovery) with GT Score and liquidity/volume floors.
- `/onchain/networks/solana/tokens/{address}?include=top_pools` · fetches price, FDV/market cap, 24h volume, and primary liquidity pools for dispersion checks.
- `/onchain/networks/solana/tokens/{address}/info` · checks metadata, GT Score, and token trust hints.
- `/onchain/networks/solana/tokens/{address}/top_holders` · evaluates non-LP Top-10 holder concentration.
- `/onchain/networks/solana/tokens/{address}/top_traders` · pulls Top-20 realized-PnL slots per pool.
- `/onchain/networks/solana/pools/{pool}/trades` · fetches recent pool swaps for maker-bot concentration screening.
- `/onchain/search/pools` · discovers competing Solana pools for anti-clone ticker checks.
- `/onchain/wallets/{address}/pnl` · fetches lifetime realized/unrealized PnL and top-30 token stats.
- `/onchain/networks/solana/wallets/{address}/trades` · inspects execution timestamps and multi-hop swap legs to detect bursts and bots.
- `/onchain/networks/solana/wallets/{address}/transfers` · checks inbound token transfers prior to sells to catch non-DEX transfer dumpers.
- `/onchain/wallets/{address}/balances` · audits current SPL holdings, unpriced assets, and low-liquidity exposure.
- `/onchain/networks/solana/pools/{pool}/ohlcv/minute` (`limit=1000`, `before_timestamp`, `include_empty_intervals=true`) · supplies 1m OHLCV candles and candle USD volume (`ohlcv_list[5]`) around historical swaps to model `+10s` to `+3m` conservative intra-candle drag and ex-wallet 1m participation.
- `/onchain/networks/solana/pools/{pool}/trades/range` (`from`, `to`) · runs on-demand per-swap second-level (`+2s / +5s / +10s`) tick tape verification with Solana slot gaps and clickable Solscan reference transactions.
- `/rwas/{id}` (`tokens=true`, `tokenized_market_data=true`, `perps_market_data=true`) · surfaces cross-issuer tokenized equity & perps benchmarks alongside Solana spot quotes across the 14 verified Solana tokenized stocks (dividing Solana spot by active Token-2022 `scaledUiAmountConfig` multipliers when present; fail-open if unavailable).

---

## How Solana is Used

- **Solana Account, Token-2022 Extensions & Classic `.sol` SNS Verification (`src/lib/solana.ts`):** Uses `@solana/web3.js` `PublicKey` validation and live `SOLANA_RPC_URL` `getAccountInfo` calls to separate SPL/Token-2022 mints and executable programs from system wallets (blocking quota waste with HTTP `400`), verify active Mint & Freeze authorities, inspect `Token-2022` extensions (`transferFeeConfig`, `permanentDelegate`, `pausableConfig`, `transferHook`, `scaledUiAmountConfig`), and resolve classic un-wrapped `.sol` Solana Name Service registry owners via deterministic PDA derivation (`namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX`) + `PublicKey.isOnCurve` checks.
- **Per-Fill On-Chain Verification & Execution Fingerprint (`getTransaction v1`):** `/api/tx-verify` verifies any individual swap's confirmed slot, fees, and `postTokenBalances - preTokenBalances` deltas on demand; `/api/solana-execution` and `/api/unmask` inspect up to 3 confirmed swaps (`0` extra CoinGecko calls) for Jito tips, priority fees, DEX program routers, `Token-2022` CPI activity, and separated signer roles (`feePayer` sponsor vs Known Jupiter Signer vs co-signers).
- **Solana Actions / Blinks & Read-Only Wallet Connect (`/actions.json`, `/api/actions/audit`, `src/lib/wallet-connect.ts`):** Exposes an Action v2.4 Blink endpoint building an optional unsigned SPL Memo verdict receipt for external Blink wallets (`0` CoinGecko calls), while the web app connects strictly read-only to Phantom, Solflare, and Backpack with zero signing calls.

---

## Data Attribution & Disclaimer

**Data by [CoinGecko API](https://www.coingecko.com/en/api).**

All copy-delay survival scores, bot/relayer detections, transfer-dumper alerts, and heuristics in Parallax are computed deterministically by Parallax and are **not** official CoinGecko metrics. Parallax is a pre-trade analytics tool and does not provide financial advice or guarantee future returns.
