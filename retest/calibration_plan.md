# Parallax Pre-Registered Empirical Check Plan (Locked Before T0)

- **Freeze Base Commit:** `cc5d34cccb3ce2506a669668602587bb9dbac251`
- **Target Window:** 36 to 44 hours live collection on Solana Mainnet (Dec 12 – Dec 14, 2026 UTC)
- **LLM Tokens During Collection:** `0`
- **CoinGecko API Calls During Collection:** `0` (post-hoc `ohlcv/minute` pull only after collection stops)

## 1. Purpose & Non-Mutating Rule

Parallax models delayed copy fills (`M`) from CoinGecko `1m` OHLCV pool candles (`computeDelayedTradeOutcome` in `src/lib/forensics.ts`: `35 bps` floor, `2,500 bps` cap, monotonic one-sided conservative bounds across `+10s`, `+30s`, `+60s`). This pre-registered experiment runs an **out-of-sample empirical check** comparing Parallax's modeled drag `M(h)` against live **Jupiter Swap v1 executable quotes** `R(h, s)` scheduled at real elapsed time after confirmed Solana swaps.

**Pre-registration commitment:** No thresholds, exclusion rules, or universe members are changed after `T0`. Engine scoring weights in `src/lib/forensics.ts` and frozen snapshots in `retest/results.json` remain untouched regardless of outcome. All results (including missing windows, dead pools, and `no_route` counts) are published openly.

## 2. Locked Universe & Survivorship-Bias Control (`retest/calibration_manifest.json`)

- **Source 1 (Watchlist stream):** `6` verified Watchlist addresses (`3Wxib...`, `GZetT3...`, `BvovJ...`, `EFmDS...`, `C8FgQ...`, `8bXzT...`), sampled first confirmed eligible swap per wallet with a `120s` cooldown (`<= 15` events/wallet).
- **Source 2 (Stratified Pool stream):** `15` locked pools across `3` T0 liquidity tiers (`5` small `<$150K` including `3` `<24h` new pools `BEAT`, `TA`, `CLAVICULAR`; `5` mid `$150K–$1M`; `5` deep `>$1M`) spanning `4` DEXes (`pumpswap`, `meteora`, `raydium`, `raydium-clmm`). Dead pools remain in the denominator. Staggered sampling (`120s * poolIndex` initial offset, `45m` window per pool, `<= 12` events/pool, `<= 120` total eligible events).

## 3. On-Chain Event Extraction & Exclusions

1. Subscribe via Solana WebSocket `logsSubscribe` (`commitment: "confirmed"`); record any socket disconnects as `ws_gap` entries.
2. Fetch the sampled signature once via `getTransaction` (`maxSupportedTransactionVersion: 0`).
3. **Exclude with explicit reason codes** (logged in JSONL counts):
   - `failed_tx` (`meta.err !== null`)
   - `known_operator` (fee payer or signer in `KNOWN_SOLANA_RELAYERS` / `KNOWN_AUTOMATED_BOTS`)
   - `token_to_token` or `multi_token_swap` (more than 1 non-SOL/non-USDC mint changed)
   - `missing_blocktime` or `detection_late_over_7s` (arrival delay past `+7s` so `+10s` cannot fire reliably)
   - `zero_delta` (net quote/base delta non-opposite or zero)
4. Compute exact **leader fill price** in quote units (`SOL` or `USDC`) from `postTokenBalances - preTokenBalances` (or net native SOL change minus tx `meta.fee`, `2,039,280` lamports per created ATA, and Jito tip account transfers).

## 4. Live Jupiter v1 Quote Schedule (`0` Retries on Timed Quotes)

- Schedule live Jupiter `GET /swap/v1/quote` (`ExactIn`, size set by hourly `SOL/USDC` reference rate for `$100`, `$25`, `$1,000` in priority order at each horizon `+10s`, `+30s`, `+60s`).
- **Window tolerance:** Reject timing accuracy if `|receivedAtMs - (blockTimeMs + h*1000)| > 3000` or `contextSlot < leaderSlot` -> tag `status: "late"` (never backfill late quotes).
- Record `status: "no_route"` explicitly as `unexecutable` rate.

## 5. Post-Hoc CoinGecko `1m` Replay & Evaluation Metrics

After stopping collection (`T1`), pull `/onchain/networks/solana/pools/{pool}/ohlcv/minute` (`<= 50` CG calls total across active pools in `retest/calibration_raw.jsonl`), compute `M(h)` using **the exact exported `computeDelayedTradeOutcome` engine function**, and compute with `1,000`-resample pool-clustered bootstrap 95% CIs:

- **Realized executable drag (bps):**
  - Buy: `R(h, s) = 10000 * (P_quote / P_leader - 1)`
  - Sell: `R(h, s) = 10000 * (1 - P_quote / P_leader)`
- **Primary Metrics (`+30s / $100` & `+30s / $25`):**
  1. **Conservative Coverage:** `P(R(h, s) <= M(h))` (tests whether Parallax's one-sided heuristic is genuinely conservative against real Jupiter quotes).
  2. **Underestimate Tail (`R > M`):** `P90(R - M | R > M)`.
  3. **Signed Error & Dispersion:** `MAE(|M - R|)` and `Median(M - R)` in bps.
  4. **10% Pool-Flow Size-Gate Confusion Matrix (at `+30s / $1,000` vs `$25`):** Compare Parallax's `10% 1m flow` PASS/FAIL verdict against whether Jupiter quote drag exceeded `+150 bps` or failed routing.

## 6. Pre-Registered Acceptance Gates

- **Full Run Qualification:** `>= 80` valid paired events at `+30s / $100` across `>= 8` pools and `>= 3` DEXes (otherwise explicitly labeled **`Pilot Empirical Sample`** in UI & docs).
- **Tamper-Proof Chain:** `retest/calibration_raw.jsonl` forms a continuous SHA-256 hash chain rooted in `SHA-256(retest/calibration_plan.md)`. `npm run verify:calibration` must deterministically recompute `retest/calibration.json` with `0` drift.
