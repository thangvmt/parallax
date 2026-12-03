#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { PublicKey } from "@solana/web3.js";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const SNAP_PATH = path.join(ROOT_DIR, "src", "data", "reality-index-snapshot.json");
const DEMO_TOKENS_PATH = path.join(ROOT_DIR, "src", "data", "demo-token-checks.json");
const OUT_PATH = path.join(ROOT_DIR, "src", "data", "snapshot-wallet-verifications.json");

const STABLE_OR_MAJOR = new Set(["USD1", "CASH", "PYUSD", "cbBTC", "HYPE"]);
const XSTOCKS = new Set(["SPCXx", "CRCLx", "ANT"]);
const BENCHMARK_MINTS = new Set([
  "So11111111111111111111111111111111111111112",
  "11111111111111111111111111111111",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);
const ATA_PROGRAM_ID = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const DEFAULT_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const DEFAULT_RPC_URL = "https://api.mainnet-beta.solana.com";
const DEFAULT_CG_BASE = "https://pro-api.coingecko.com/api/v3";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function rpcPost(rpcUrl, method, params) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(8_000),
    });
    if (res.status === 429) {
      await sleep(700 * (attempt + 1));
      continue;
    }
    if (!res.ok) {
      throw new Error(`RPC HTTP ${res.status} on ${method}`);
    }
    const json = await res.json();
    if (json?.error) {
      throw new Error(`RPC error on ${method}: ${JSON.stringify(json.error)}`);
    }
    return json.result;
  }
  throw new Error(`RPC rate-limited after retries on ${method}`);
}

async function getMintTokenProgram(rpcUrl, mintAddress) {
  const res = await rpcPost(rpcUrl, "getAccountInfo", [
    mintAddress,
    { encoding: "jsonParsed" },
  ]);
  const owner = res?.value?.owner;
  return typeof owner === "string" && owner ? owner : DEFAULT_TOKEN_PROGRAM_ID;
}

async function batchAtaBalances(rpcUrl, mintAddress, tokenProgramId, owners) {
  const mintPk = new PublicKey(mintAddress);
  const progPk = new PublicKey(tokenProgramId);
  const unique = Array.from(new Set(owners));
  const atas = await Promise.all(
    unique.map(async (owner) => {
      const [pda] = await PublicKey.findProgramAddress(
        [new PublicKey(owner).toBytes(), progPk.toBytes(), mintPk.toBytes()],
        ATA_PROGRAM_ID
      );
      return pda.toBase58();
    })
  );

  const out = {};
  for (let i = 0; i < atas.length; i += 100) {
    const ownerSlice = unique.slice(i, i + 100);
    const ataSlice = atas.slice(i, i + 100);
    const result = await rpcPost(rpcUrl, "getMultipleAccounts", [
      ataSlice,
      { encoding: "jsonParsed", commitment: "confirmed" },
    ]);
    const values = Array.isArray(result?.value) ? result.value : [];
    ownerSlice.forEach((owner, idx) => {
      const ta = values[idx]?.data?.parsed?.info?.tokenAmount;
      const num =
        ta?.uiAmountString !== undefined
          ? Number(ta.uiAmountString)
          : typeof ta?.uiAmount === "number"
            ? ta.uiAmount
            : 0;
      out[owner] = Number.isFinite(num) && num > 0 ? num : 0;
    });
    if (i + 100 < atas.length) await sleep(150);
  }
  return out;
}

async function cgGetJson(baseUrl, apiKey, endpointPath) {
  const url = `${baseUrl.replace(/\/+$/, "")}${endpointPath}`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const res = await fetch(url, {
      headers: { accept: "application/json", "x-cg-pro-api-key": apiKey },
      signal: AbortSignal.timeout(8_000),
    });
    if (res.status === 429 && attempt === 0) {
      await sleep(1_200);
      continue;
    }
    if (!res.ok) return null;
    return await res.json();
  }
  return null;
}

async function screenWalletFull(baseUrl, apiKey, address) {
  const [pnlJson, tradesJson, transfersJson] = await Promise.all([
    cgGetJson(
      baseUrl,
      apiKey,
      `/onchain/wallets/${encodeURIComponent(address)}/pnl?networks=solana&sort=total_buy_usd_desc&per_page=30`
    ),
    cgGetJson(
      baseUrl,
      apiKey,
      `/onchain/networks/solana/wallets/${encodeURIComponent(address)}/trades`
    ),
    cgGetJson(
      baseUrl,
      apiKey,
      `/onchain/networks/solana/wallets/${encodeURIComponent(address)}/transfers`
    ),
  ]);

  const attrs = pnlJson?.data?.attributes;
  if (!attrs || !Array.isArray(attrs.token_stats)) return null;
  const nonBench = attrs.token_stats.filter(
    (s) => s?.address && !BENCHMARK_MINTS.has(s.address)
  );
  let totalSwaps = 0;
  let maxSingleSwaps = 0;
  let maxSingleBuys = 0;
  const soldMints = new Set();
  for (const s of nonBench) {
    const b = Math.max(0, Number(s.total_buy_count ?? 0) || 0);
    const sl = Math.max(0, Number(s.total_sell_count ?? 0) || 0);
    totalSwaps += b + sl;
    maxSingleSwaps = Math.max(maxSingleSwaps, b + sl);
    maxSingleBuys = Math.max(maxSingleBuys, b);
    if (sl > 0 && s.address) soldMints.add(s.address);
  }
  const totalTokens = Number(attrs.total_tokens ?? 0) || 0;
  const isAutomatedBot =
    (totalTokens >= 2_500 && totalSwaps >= 10_000) ||
    maxSingleSwaps >= 1_000 ||
    maxSingleBuys >= 350;

  // Detect >= 6 distinct tx_hash swaps inside any 120s window (burst bot)
  const txTimes = new Map();
  const tradeRows = Array.isArray(tradesJson?.data) ? tradesJson.data : [];
  for (const row of tradeRows) {
    const a = row?.attributes;
    if (!a || a.is_anomalous) continue;
    const txHash = typeof a.tx_hash === "string" ? a.tx_hash : "";
    const ts = Date.parse(a.block_timestamp ?? "");
    if (txHash && Number.isFinite(ts) && !txTimes.has(txHash)) {
      txTimes.set(txHash, Math.floor(ts / 1000));
    }
    if (a.kind === "sell" && typeof a.from_token_address === "string") {
      if (!BENCHMARK_MINTS.has(a.from_token_address)) {
        soldMints.add(a.from_token_address);
      }
    }
  }
  const sortedTimes = Array.from(txTimes.values()).sort((a, b) => a - b);
  let hasBurst = false;
  let left = 0;
  for (let right = 0; right < sortedTimes.length; right += 1) {
    while (sortedTimes[right] - sortedTimes[left] > 120) {
      left += 1;
    }
    if (right - left + 1 >= 6) {
      hasBurst = true;
      break;
    }
  }

  // Detect inbound-funded sellers (>=2 non-benchmark tokens received via transfer and sold on DEX)
  const inboundMints = new Set();
  const transferRows = Array.isArray(transfersJson?.data)
    ? transfersJson.data
    : [];
  const addrLower = address.toLowerCase();
  for (const row of transferRows) {
    const a = row?.attributes;
    if (!a) continue;
    const toAddr =
      typeof a.to_address === "string" ? a.to_address.toLowerCase() : "";
    const tokenAddr =
      typeof a.token_address === "string" ? a.token_address : "";
    const volUsd = Math.max(0, Number(a.volume_in_usd ?? 0) || 0);
    if (
      toAddr === addrLower &&
      tokenAddr &&
      !BENCHMARK_MINTS.has(tokenAddr) &&
      volUsd >= 1
    ) {
      inboundMints.add(tokenAddr);
    }
  }
  let inboundSoldCount = 0;
  for (const m of inboundMints) {
    if (soldMints.has(m)) inboundSoldCount += 1;
  }
  const isInboundFundedDumper = inboundSoldCount >= 2;

  const isBot = isAutomatedBot || hasBurst || isInboundFundedDumper;
  const reason = isAutomatedBot
    ? `Automated cadence (${totalSwaps.toLocaleString("en-US")} sampled swaps, max single coin ${maxSingleSwaps.toLocaleString("en-US")})`
    : hasBurst
      ? "Burst cadence (>=6 distinct tx swaps within 2 minutes)"
      : isInboundFundedDumper
        ? `Inbound-funded seller (${inboundSoldCount} tokens transferred in & sold)`
        : "clean";

  return {
    totalTokens,
    totalSwaps,
    maxSingleSwaps,
    maxSingleBuys,
    hasBurst,
    inboundSoldCount,
    isBot,
    reason,
  };
}

async function main() {
  const screenOnly = process.argv.includes("--screen-only");
  loadEnvFile(path.join(ROOT_DIR, ".env.local"));
  const rpcUrl = process.env.SOLANA_RPC_URL?.trim() || DEFAULT_RPC_URL;
  const cgKey = process.env.COINGECKO_API_KEY?.trim() || "";
  const cgBase = process.env.COINGECKO_API_BASE_URL?.trim() || DEFAULT_CG_BASE;

  const snap = JSON.parse(fs.readFileSync(SNAP_PATH, "utf8"));
  const demoTokens = JSON.parse(fs.readFileSync(DEMO_TOKENS_PATH, "utf8"));
  const existingVerifications = fs.existsSync(OUT_PATH)
    ? JSON.parse(fs.readFileSync(OUT_PATH, "utf8"))
    : {};

  const memes22 = snap.tokens.filter(
    (t) => !STABLE_OR_MAJOR.has(t.symbol) && !XSTOCKS.has(t.symbol)
  );

  // Collect owners per mint: all copyable human candidates across memes + protocol pools
  const featuredMints = new Set(Object.keys(demoTokens.tokens ?? {}));
  const balancesByMint = screenOnly
    ? { ...(existingVerifications.balancesByMint ?? {}) }
    : {};
  const candidateMap = new Map();

  for (const tok of memes22) {
    if (!screenOnly) {
      const isFeatured = featuredMints.has(tok.tokenAddress);
      const owners = tok.traders
        .filter((t) => isFeatured || t.copyable)
        .map((t) => t.address);

      if (owners.length > 0) {
        const progId = await getMintTokenProgram(rpcUrl, tok.tokenAddress);
        const bals = await batchAtaBalances(rpcUrl, tok.tokenAddress, progId, owners);
        balancesByMint[tok.tokenAddress] = bals;
        await sleep(160);
      }
    }

    for (const t of tok.traders) {
      if (!t.copyable) continue;
      const prev = candidateMap.get(t.address) ?? {
        address: t.address,
        pnl: 0,
        swaps: 0,
        tokens: 0,
      };
      prev.pnl += Number(t.realizedPnlUsd ?? 0) || 0;
      prev.swaps += (Number(t.buyCount ?? 0) || 0) + (Number(t.sellCount ?? 0) || 0);
      prev.tokens += 1;
      candidateMap.set(t.address, prev);
    }
  }

  // Also ensure any non-meme featured token gets its demo RPC balances
  if (!screenOnly) {
    for (const mint of featuredMints) {
      if (balancesByMint[mint]) continue;
      const tok = snap.tokens.find((t) => t.tokenAddress === mint);
      if (!tok) continue;
      const owners = tok.traders.map((t) => t.address);
      const progId = await getMintTokenProgram(rpcUrl, mint);
      balancesByMint[mint] = await batchAtaBalances(rpcUrl, mint, progId, owners);
      await sleep(160);
    }
  }

  // Screen all candidates via CoinGecko /pnl + /trades + /transfers
  const screenedWallets = {};
  const excludedBots = {};
  if (cgKey) {
    const candidates = Array.from(candidateMap.values()).sort(
      (a, b) => b.tokens - a.tokens || b.swaps - a.swaps || b.pnl - a.pnl
    );
    for (const cand of candidates) {
      try {
        const res = await screenWalletFull(cgBase, cgKey, cand.address);
        if (res) {
          screenedWallets[cand.address] = res;
          if (res.isBot) {
            excludedBots[cand.address] = {
              reason: res.reason,
              totalTokens: res.totalTokens,
              totalSwaps: res.totalSwaps,
              maxSingleSwaps: res.maxSingleSwaps,
              maxSingleBuys: res.maxSingleBuys,
              hasBurst: res.hasBurst,
              inboundSoldCount: res.inboundSoldCount,
              isBot: true,
            };
          }
        }
      } catch {
        // Keep going if single wallet lookup fails
      }
      await sleep(220);
    }
  }

  const verifiedAt = screenOnly
    ? existingVerifications.verifiedAt || new Date().toISOString()
    : new Date().toISOString();
  const payload = {
    verifiedAt,
    balancesByMint,
    excludedBots,
    screenedCount: Object.keys(screenedWallets).length,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");

  // Inject verified rpcBalancesByOwner into demo-token-checks.json so demo matches on-chain truth too
  if (!screenOnly) {
    for (const [mint, entry] of Object.entries(demoTokens.tokens ?? {})) {
      if (balancesByMint[mint]) {
        entry.rpcBalancesByOwner = balancesByMint[mint];
      }
    }
    demoTokens.snapshotAt = verifiedAt;
    fs.writeFileSync(DEMO_TOKENS_PATH, JSON.stringify(demoTokens, null, 2) + "\n", "utf8");
  }

  console.log(
    `${screenOnly ? "[screen-only] " : ""}Verified ${Object.keys(balancesByMint).length} mints; screened ${payload.screenedCount} human candidates -> excluded ${Object.keys(excludedBots).length} bot/burst/dumper wallets:`,
    Object.keys(excludedBots)
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
