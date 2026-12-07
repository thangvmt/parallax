# Parallax Deterministic Retest Proof (v3.0.0)

- **Mode:** Offline deterministic recomputation (`0` CoinGecko calls; `0` default RPC calls)
- **Command:** `npm run verify:retest`
- **Input Snapshot 1:** `src/data/reality-index-snapshot.json` (captured `2026-12-03T11:18:31.565Z`, SHA-256 `74f0740acee44cab92752b85681f09066fd8b82effb194f4c37cca59665b69e8`)
- **Input Snapshot 2:** `src/data/demo-wallets.json` (captured `2026-12-06T10:10:16.799Z`, SHA-256 `9a52314f9fee226aab5f04b9d6eb6bcfbc15514c1c087b42bffb3fa7e186954d`)

## 1. Re-Classification of All 600 Top-Trader Slots (`classifyTopTrader`)

- **Pools Re-Classified:** 30 pools / 600 trader slots
- **Unexplained Drift Across 600 Slots:** `0`
- **Post-Dec-3 Registry Reconciliation:** `23` stored rows updated cleanly by current classifier: `22` previously-`HUMAN_COPYABLE` multi-token/burst bots caught via `KNOWN_AUTOMATED_BOTS` (already excluded in the Watchlist screen) + `1` relayer normalization (`CARDS` `AgmLJBMD` moved from `PRICE_ANOMALY_ROUTER` to `HFT_BOT`, both non-copyable).

| Run | Memecoins (17) Uncopyable PnL | Memecoins Uncopyable Slots | Median Pool (Slots) | Ex-`$TRUMP` (16) PnL | All 30 Pools Uncopyable PnL |
|---|---:|---:|---:|---:|---:|
| **Dec 3 Pinned Baseline (Conservative)** | **89.3%** | **73.2%** | **75%** | **88.8%** | 95.1% (49.5% bridged/stable/xStocks control group) |
| **Current Classifier Re-Run (`classifyTopTrader`)** | **89.7%** | **79.7%** (271/340) | **80%** | **90%** | 95.3% |

## 2. Showdown Flow Buckets & Guard Invariants

- **#1 Survivor (`3WxibuvNHxSfMY5mBXfzqmbA3svtKpWBUtCqan33PxJS`):**
  - Copyability Score: **90/100** (`Copyable Cadence`)
  - Re-computed minute buckets: **10** buckets, median external flow **$352.56/min**, **$0-external-flow buckets:** **1** of 10
  - Heuristic 10% ceiling: `floor(10% * $352.56) = $35/order`
  - At **$1,000**: **283.6%** of 1m flow (`exceeds`)
  - At **$25**: **7.1%** of 1m flow (`ok`)
- **#2 Caution (`GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq`):** **45/100** (`Transfer-Funded Sells · Verify Before Copying`)
- **#3 Relayer (`AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51`):** **12/100** (`Do Not Copy · App Relayer`)
- **Legacy Metadata Fail-Closed Guard:** Omitting optional `exactCandleCount` / `carryForwardCount` exports `null` JSON and empty CSV cells instead of `0` or `Verified`.

## 3. Token-2022 `$NVDAx` Rebasing Multiplier: Synthetic Code-Path Fixture (Inputs Hand-Written, Not Market Data)

- **Mint:** `Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh` (hand-written synthetic test inputs verifying code-path math, not live market quotes)
- **Scope:** Solana `xStocks` wrapper price vs. CoinGecko `tokenized_market_data` composite
- **Parsed `scaledUiAmountConfig` Multiplier:** `1.00282x`
- **Raw Dispersion vs. Composite:** `+0.28%` -> **Normalized Dispersion:** `0%` (2 deduplicated issuers across 3 listings)
