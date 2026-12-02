# Parallax — Solana Copy-Trade Reality Checker

**Parallax** is a Solana wallet and token forensics app built for the **Long Tail Hackathon** (**Analytics, Data & Media** track). It strips out bots, insiders, and uncopyable entries from Solana "Top Traders" leaderboards and simulates what a follower's realized PnL actually looks like after realistic execution delays (`+10s`, `+30s`, `+60s`, `+3m`).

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

Run the live schema probe to verify API connectivity and inspect live Solana payloads:

```bash
npm run probe
```

Start the local development server:

```bash
npm run dev
```

Open `http://localhost:3000`.

---

## How CoinGecko API is used

All CoinGecko requests are routed through a server-only proxy (`src/lib/coingecko.ts`) so `COINGECKO_API_KEY` never leaves the server or touches browser code.

Parallax relies on CoinGecko Solana onchain endpoints as its core mathematical engine:
- `/onchain/pools/megafilter` — screens active Solana liquidity pools with GT Score and volume/liquidity floors.
- `/onchain/networks/solana/tokens/{address}/info` — checks mint/freeze authority, GT Score, and holder metadata.
- `/onchain/networks/solana/tokens/{address}/top_holders` — evaluates top-holder concentration excluding liquidity pools.
- `/onchain/networks/solana/tokens/{address}/top_traders` — fetches top realized-PnL traders for a Solana token.
- `/onchain/wallets/{address}/pnl` — pulls lifetime Solana realized/unrealized PnL and buy/sell totals per wallet.
- `/onchain/networks/solana/wallets/{address}/trades` — inspects execution timestamps and trade frequency to detect bots and split entries.
- `/onchain/networks/solana/wallets/{address}/transfers` — checks inbound token transfers prior to sells to flag insider/airdrop-dump wallets.
- `/onchain/wallets/{address}/balances` — powers read-only personal wallet health audits on Solana.
- `/onchain/networks/solana/pools/{pool}/ohlcv/minute` — supplies minute-level price candles to simulate copy-trade entry/exit slippage under latency.

---

## How Solana is used

- **Solana Onchain Forensics:** Every token, pool, top-trader, trade, and transfer inspection runs directly on Solana (`network = solana`) addresses and SPL token mints.
- **Read-Only Wallet Audit:** Users can connect a Solana wallet (Phantom / Solflare, read-only) or paste any Solana address to benchmark real wallet PnL against simply holding SOL.
- **Solana Actions / Blinks:** Exposes shareable Solana Blink endpoints so traders can trigger a wallet or token reality check directly from X.
- **Solana RPC Verification:** Verifies addresses and onchain account metadata via `SOLANA_RPC_URL` (`@solana/web3.js`).

---

## Screenshots

*(Screenshots of the live app, delay simulator, and API X-Ray mode will be added once the live Analyst API integration is complete.)*

---

## Data Attribution & Disclaimer

**Data by CoinGecko API.**

All copy-trade delay simulations, bot/insider flags, reality gaps, and composite scores displayed in Parallax are computed client/server-side by Parallax heuristics and are **not** official CoinGecko fields. Parallax is an informational analytics tool only and does not provide financial advice or price predictions.
