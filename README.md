# Parallax — Solana Copy-Trade Reality Checker

**Parallax** is a Solana wallet and token forensics web app built for the **Long Tail Hackathon** (**Analytics, Data & Media** track). It strips out bots, routers, and zero-buy transfer dumpers from Solana "Top Traders" leaderboards and simulates what a follower's realized execution looks like after copy-trade delays (`+10s`, `+30s`, `+60s`, `+3m`).

---

## Setup

```bash
npm install
cp .env.example .env.local
```

Add your CoinGecko Pro/Analyst API key to `.env.local` (never commit `.env.local` or `.env`):

```env
COINGECKO_API_KEY=your_actual_key_here
```

Run the live schema probe and unit tests:

```bash
npm run probe
npm test
```

Start the local development server:

```bash
npm run dev
```

Open `http://localhost:3000`.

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

## Roadmap (Phase 3 — Planned Before Final Submission)

- Read-only Phantom / Solflare wallet connect for 1-click personal wallet audit.
- SOL Buy-and-Hold benchmark comparison.
- Solana Actions / Blinks endpoint (`/api/actions/audit`) for triggering wallet checks directly from X.
- Live screenshots and `< 3` minute walkthrough video once Phase 3 ships.

---

## Data Attribution & Disclaimer

**Data by CoinGecko API.**

All copy-trade delay simulations, bot/insider flags, copyability scores, and heuristics displayed in Parallax are computed by Parallax and are **not** official CoinGecko fields. Parallax is an informational analytics tool only and does not provide financial advice or price predictions.
