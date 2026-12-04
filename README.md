<p align="left">
  <img src="./public/parallax-logo.png" alt="Parallax Logo" width="56" height="56" />
</p>

# Parallax — Solana Copy-Trade Forensics

**Parallax** tests whether a Solana wallet's advertised PnL actually survives real-world copy delay. Built for the **CoinGecko x Superteam "Long Tail" Solana Hackathon** (`Dec 1–15, 2026`), it compares 2–3 wallets head-to-head with discrete **`+10s`, `+30s`, `+60s`, and `+3m`** 1-minute OHLCV replay curves, disqualifies shared app relayers and HFT/maker bots, screens non-DEX transfer dumpers, and connects read-only to your Solana wallet (`0` signing permissions) for personal copyability audits.

- **Live Production App:** https://parallax.tatthang.io
- **Methodology & Exclusions:** https://parallax.tatthang.io/method
- **MIT Licensed:** See [LICENSE](./LICENSE)

---

## Screenshots

| Forensic Command Hero & 3-Wallet Showdown (`0` CoinGecko Calls on Load) | Copy-Delay Curve & Side-by-Side Matrix (`+10s` to `+3m`) |
|---|---|
| ![Parallax Command Hero and Compare Wallets](./docs/screenshots/compare-showdown.png) | ![Copy-Delay Model Curve and Forensic Matrix](./docs/screenshots/compare-curve.png) |

| Deep Wallet Audit (`75/100 Copyable Cadence` & 1m OHLCV Replay) | Pre-Screened Solana Watchlist (`Still Holding` First) |
|---|---|
| ![Wallet Audit Verdict and Pre-Copy Checks](./docs/screenshots/wallet-audit.png) | ![Solana Watchlist Ex-TRUMP and Holding First](./docs/screenshots/watchlist.png) |

---

## What Parallax Solves

1. **Copy-Delay Decay Modeling (`Compare` & `Wallet Audit`):** Headline leaderboard PnL assumes instant block-0 execution. Parallax replays each wallet's unique swap transactions against CoinGecko `1m` OHLCV pool candles (with worst-case intra-candle modeling + 35 bps fee floor) across `+10s`, `+30s`, `+60s`, and `+3m`, ranking multiple candidate wallets dynamically by delay-adjusted survival.
2. **Relayer & Bot Filtering (`App Relayer Unmasking`):** Automatically detects shared app co-signers (such as `AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51`, `2.11M+` swaps across `10/30` pools) and multi-pool HFT/maker bots, with one-click Solana RPC `getTransaction (v1)` inspection to reveal underlying co-signers.
3. **Fail-Closed Edge Guards:** Caps narrow single-token (`< 6h`) and low-sample (`< 5` swaps) wallets at amber `<= 68`, excludes synthetic/anomalous fills before trade slicing, verifies off-DEX inbound transfer dumping, and withholds green verdicts whenever upstream coverage is partial.
4. **Read-Only Personal Self-Check:** Connect Phantom, Solflare, or Backpack via Solana Wallet Standard (with dedicated provider fallback) or paste any public Solana Base58 address to inspect your own copyability score or benchmark `Compare Me vs Whale` with **zero transaction signing or message approvals**.
5. **On-Chain Equities (`xStocks`), `Token-2022` Extensions & Cross-Pool Dispersion:** Audits 14 verified Solana tokenized stocks (`$NVDAx`, `$TSLAx`, `$SPYx`, `$AAPLx`, `$COINx`, `$METAx`, `$AMZNx`, `$GOOGLx`, `$MSFTx`, `$MSTRx`, `$QQQx`, `$SPCXx`, `$CRCLx`, `$ANT`) with issuer-managed authority recognition, `Token-2022` extension inspection (`transferFeeConfig`, `permanentDelegate`, `pausableConfig`, `transferHook`, `scaledUiAmountConfig`), anti-clone mint screening, and orientation-aware indexed pool dispersion checks (`top_pools`).
6. **Solana Execution Fingerprint & Classic `.sol` SNS Lookup:** On-demand RPC `getTransaction` inspection across up to 3 swaps separates Jito MEV tips, priority fee density, DEX program routers, and signer roles (`feePayer` sponsor vs router attestation signer vs co-signers) with `0` extra CoinGecko calls, while hero search & compare resolve classic un-wrapped `.sol` domains via deterministic SNS PDA derivation.

---

## What Was Built from December 1, 2026 Onwards

Parallax is a **100% greenfield build created during the December 1–15, 2026 hackathon window**:

- **Empirical Forensics Study (`src/data/reality-index-snapshot.json`):** Built `scripts/build_reality_index.mjs` and audited 30 qualifying Solana liquidity pools (`600` Top-20 slots, `448` unique wallets) plus on-chain ATA holding verification (`snapshot-wallet-verifications.json`).
- **Deterministic Scoring & Latency Engine (`src/lib/forensics.ts`):** Implemented CoinGecko 1m OHLCV swap-window replay (`limit=1000`, multi-hop transaction deduplication), worst-case slippage drag curves (`+10s`/`+30s`/`+60s`/`+3m`), transfer-dumper cross-checks, clone-token warnings, and head-to-head wallet ranking.
- **Full-Stack Next.js App (`src/components/*`, `src/app/api/*`):** Shipped Head-to-Head Compare, Deep Wallet Audit + PNG Receipt exporter, Token Top-20 Risk Inspector, Pre-Screened Watchlist (`Still Holding` first, `Ex-$TRUMP Outliers` default), `30-Pool Scan Log`, Methodology page (`/method`), and an in-app `API Trace` drawer showing live endpoints and latencies.
- **Read-Only Wallet Connect (`src/lib/wallet-connect.ts`, `src/components/WalletConnectButton.tsx`):** Authored a strictly read-only Wallet Standard + injected Phantom/Solflare/Backpack fallback module portaled cleanly outside sticky blur containers, enforcing Solana chain filtering and manual Base58 fallback.
- **Security Hardening & Quota Protection (`src/lib/rate-limit.ts`):** Added server-only API key isolation, host/RPC SSRF egress validation, Same-Origin request guards (`403 no-store` on direct external API scrapes), Upstash Redis SHA-256 L2 response caching + atomic minute budgets, `0`-call landing snapshot hydration (`Refresh Live Data` on demand), and a `48`-case automated Node test suite (`npm test`).

---

## Empirical Study: Parallax Solana Reality Index (30 Pools · 600 Slots)

Captured live on **December 3, 2026** (`methodologyVersion 1.0.0`, reproducible via `npm run index:build`) across **30 qualifying Solana pools** (`600` Top-20 trader slots, `448` unique wallets):

| Cohort | Pools | Slots | Uncopyable Slots | Headline PnL | Human PnL (Upper Bound) | Uncopyable PnL Share |
|---|---:|---:|---:|---:|---:|---:|
| **All 30 Qualifying Pools** | 30 | 600 | **508 (84.7%)** | **$3,822.71M** | **$187.85M** | **95.1%** |
| **17 Solana Memecoins** | 17 | 340 | **249 (73.2%)** | **$1,743.63M** | **$187.07M** | **89.3%** |
| **5 Protocol & Ecosystem Alts** | 5 | 100 | **99 (99.0%)** | **$187.78M** | **$0.77M** | **99.6%** |
| **8 Bridged Majors, Stables & Equities** | 8 | 160 | **160 (100.0%)** | **$1,891.30M** | **$0.00M** | **100.0%** |

- **Repeat Cross-Token Non-Human Wallets:** **73 repeat addresses** (`>= 2` tokens) occupy **224 / 600 slots (37.3%)** and **$2,294.77M (60.0%)** of total headline PnL.
- **Top Multi-Pool Operator:** `AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51` (*FOMO App Relayer Co-Signer*) appears in **10 of 30 pools** with **2,114,655 sampled swaps**.
- **Watchlist Screening (`22` Meme & Protocol Pools):** Removed `348` flagged slots (`265` unique addresses) plus `21` hidden automated/burst/transfer-seeded wallets (`91` raw candidates -> **70 watchlist candidates** verified against on-chain RPC holdings).

---

## Zero-Key Demo Mode vs. Live Mode

Parallax runs out of the box with **no API keys required**, and behaves **fail-closed** when live keys are configured:

- **Zero-CoinGecko-Call Landing Snapshot (`/`):** Cold loads on `/` immediately render the verified 3-wallet `$STONK` showdown (`GZetT3...J2vq` `#1 Pick 75/100`, `AEtL29...U8Dk` `#2 68/100 Narrow Sample`, `AgmLJB...zN51` `12/100 Disqualified App Relayer`) from `src/data/demo-wallets.json` (`0` CoinGecko calls on initial load; browser calls `/api/health` only), with a `Pre-verified Snapshot · as of <timestamp> UTC` badge and an explicit **`Refresh Live Data`** button.
- **Zero-Key Demo Mode (when `COINGECKO_API_KEY` is unset):** Powers `/`, all 30 indexed pools on `/api/audit/token`, trending pools, and the 3 pre-verified showdown wallets on `/api/audit/wallet` offline from verified snapshot files.
- **Live Fail-Closed Mode (when `COINGECKO_API_KEY` is set):** Queries CoinGecko live for arbitrary Solana tokens, tickers, and wallets without silently falling back to stale demo files on upstream error.

---

## Local Setup & Verification

### 1. Run Locally (Zero-Key Demo Mode)

```bash
npm install
npm test          # 48 automated unit & route tests (forensics, hardening, API routes)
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
npm run probe        # Verify CoinGecko Onchain schemas (12 endpoint families documented below)
npm run index:build  # Rebuild the 30-pool empirical study snapshot
npm run build        # Production Next.js build
```

---

## How CoinGecko API is Used

All `COINGECKO_API_KEY` traffic across the 12 CoinGecko Onchain endpoint families below is isolated server-side (`src/lib/coingecko.ts`) with strict host/redirect egress checks, per-IP rate limiting, request-level budgets, in-flight coalescing, SHA-256 keyed Upstash Redis L2 caching (`src/lib/rate-limit.ts`), and inspectable provenance via the in-app **API Trace** drawer:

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

---

## How Solana is Used

- **Solana Account, Token-2022 Extensions & Classic `.sol` SNS Verification (`src/lib/solana.ts`):** Uses `@solana/web3.js` `PublicKey` validation and live `SOLANA_RPC_URL` `getAccountInfo` calls to separate SPL/Token-2022 mints and executable programs from system wallets (blocking quota waste with HTTP `400`), verify active Mint & Freeze authorities, inspect `Token-2022` extensions (`transferFeeConfig`, `permanentDelegate`, `pausableConfig`, `transferHook`, `scaledUiAmountConfig`), and resolve classic un-wrapped `.sol` Solana Name Service registry owners via deterministic PDA derivation (`namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX`) + `PublicKey.isOnCurve` checks.
- **Solana Execution Fingerprint & Relayer Unmasking (`getTransaction v1`):** Inspects up to 3 confirmed on-chain swaps via `/api/solana-execution` and `/api/unmask` (deduplicated, slot-bounded, cached for confirmed txs, `0` extra CoinGecko calls) to surface parsed Jito tips across the 8 official mainnet tip accounts, estimated priority fees (`SOL` & `eff. uLam/consumed CU`), DEX program routers (Jupiter, Raydium, Meteora, Orca, Pump.fun/PumpSwap), explicit `Token-2022` CPI activity, and separated signer roles (`feePayer` sponsor vs router attestation signer vs co-signers).
- **Real-Time SPL & Token-2022 Holdings (`getMultipleAccounts`):** Derives Associated Token Accounts across watchlist wallets to classify real remaining positions vs. zero-balance exits.
- **Read-Only Browser Wallet Connection (`src/lib/wallet-connect.ts`):** Discovers Phantom, Solflare, and Backpack via Wallet Standard (`solana:*` chain filtering) plus dedicated injected provider fallback (`window.phantom.solana`, etc.) to read a user's public Solana address for 1-click self-audits — containing zero `signTransaction`, `signMessage`, or `signAndSendTransaction` calls.

---

## Data Attribution & Disclaimer

**Data by CoinGecko API.**

All copy-delay survival scores, bot/relayer detections, transfer-dumper alerts, and heuristics in Parallax are computed deterministically by Parallax and are **not** official CoinGecko metrics. Parallax is a pre-trade analytics tool and does not provide financial advice or guarantee future returns.
