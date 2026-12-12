#!/usr/bin/env node
/**
 * Parallax Pillar 1 — 0-LLM Empirical Mainnet Calibration Collector
 *
 * Pre-registered under retest/calibration_plan.md & retest/calibration_manifest.json.
 * Strictly 0 LLM calls and 0 CoinGecko calls during live collection.
 * Logs tamper-evident SHA-256 hash-chained events to retest/calibration_raw.jsonl
 * (or retest/calibration_pilot.jsonl under --dry-run).
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const SOL_MINT = "So11111111111111111111111111111111111111112";
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const RENT_PER_NEW_ATA_LAMPORTS = 2_039_280;

const KNOWN_OPERATORS = new Set([
  "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
  "5B79f2jFeU1A5xP3x7k2oJ5s3J3Z4d2oF6rR8wS9a1",
]);

const JITO_TIP_ACCOUNTS = new Set([
  "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5",
  "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe",
  "Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY",
  "ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49",
  "DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh",
  "ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt",
  "DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL",
  "3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT",
]);

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    hours: 42,
    maxEvents: null,
    maxMinutes: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--hours" && argv[i + 1]) opts.hours = Number(argv[++i]);
    else if (a === "--max-events" && argv[i + 1]) opts.maxEvents = Number(argv[++i]);
    else if (a === "--max-minutes" && argv[i + 1]) opts.maxMinutes = Number(argv[++i]);
  }
  return opts;
}

function readEnvFile() {
  const envPath = path.join(ROOT, ".env.local");
  const out = {};
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

function sha256Hex(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function loadAltMapFromRaw(existingPath) {
  // Stateless ALT resolution uses getAddressLookupTable on demand when v0 txs require it.
  void existingPath;
}

const OPTS = parseArgs(process.argv.slice(2));
const FILE_ENV = readEnvFile();
const RPC_HTTP_URL =
  process.env.SOLANA_RPC_URL?.trim() ||
  FILE_ENV.SOLANA_RPC_URL?.trim() ||
  "https://api.mainnet-beta.solana.com";
const RPC_WS_URL = RPC_HTTP_URL.replace(/^https:/, "wss:").replace(/^http:/, "ws:");
const JUPITER_HOSTS = [
  "https://lite-api.jup.ag/swap/v1/quote",
  "https://api.jup.ag/swap/v1/quote",
];

const MANIFEST_PATH = path.join(ROOT, "retest", "calibration_manifest.json");
const PLAN_PATH = path.join(ROOT, "retest", "calibration_plan.md");
const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
const planSha256 = sha256Hex(fs.readFileSync(PLAN_PATH, "utf8"));

const OUT_JSONL = path.join(
  ROOT,
  "retest",
  OPTS.dryRun ? "calibration_pilot.jsonl" : "calibration_raw.jsonl"
);
const STATUS_PATH = path.join(
  ROOT,
  "retest",
  OPTS.dryRun ? "calibration_pilot_status.json" : "calibration_status.json"
);

if (OPTS.dryRun && fs.existsSync(OUT_JSONL)) {
  fs.unlinkSync(OUT_JSONL);
}

const MAX_ELIGIBLE_EVENTS =
  OPTS.maxEvents ?? (OPTS.dryRun ? 4 : manifest.quotas.maxEligibleEvents);
const MAX_RPC_CALLS = OPTS.dryRun ? 80 : manifest.quotas.maxRpcHttpCalls;
const MAX_JUP_CALLS = OPTS.dryRun ? 50 : manifest.quotas.maxJupiterCalls;
const MAX_DURATION_MS = OPTS.maxMinutes
  ? OPTS.maxMinutes * 60_000
  : OPTS.hours * 3_600_000;
const POOL_WINDOW_MS = OPTS.dryRun
  ? 20_000
  : manifest.cadence.poolWindowMinutes * 60_000;
const WALLET_COOLDOWN_MS = OPTS.dryRun
  ? 15_000
  : manifest.cadence.watchlistCooldownSec * 1_000;

const poolsByAddr = new Map(manifest.pools.map((p, idx) => [p.poolAddress, { ...p, idx }]));
const poolsByBaseMint = new Map(manifest.pools.map((p) => [p.baseMint, p]));
const walletsByAddr = new Map(manifest.watchlistWallets.map((w) => [w.address, w]));

const startedAtMs = Date.now();
const lastAcceptedPoolAt = new Map();
const lastAcceptedWalletAt = new Map();
const inFlightTargets = new Set();
const lastAttemptTargetAt = new Map();
const seenSignatures = new Set();
let rpcPendingCount = 0;
const altCache = new Map();

// Stagger initial pool acceptance slightly only in live mode so pools don't burst at T0
if (!OPTS.dryRun) {
  manifest.pools.forEach((p, idx) => {
    const firstAllowedAt = startedAtMs + idx * Math.min(45_000, manifest.cadence.poolStaggerSec * 1_000);
    lastAcceptedPoolAt.set(p.poolAddress, firstAllowedAt - POOL_WINDOW_MS);
  });
}

let prevChainHash = planSha256;
if (fs.existsSync(OUT_JSONL)) {
  const lines = fs
    .readFileSync(OUT_JSONL, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length > 0) {
    try {
      const last = JSON.parse(lines[lines.length - 1]);
      if (last.lineHash) prevChainHash = last.lineHash;
    } catch {}
  }
}

const stats = {
  mode: OPTS.dryRun ? "dry_run" : "live",
  planSha256,
  rpcHost: new URL(RPC_HTTP_URL).host,
  startedAt: new Date(startedAtMs).toISOString(),
  lastEventAt: null,
  wsConnected: false,
  wsReconnects: 0,
  wsMessages: 0,
  rpcCalls: 0,
  jupCalls: 0,
  coingeckoCalls: 0,
  llmTokens: 0,
  eligibleEvents: 0,
  completedEvents: 0,
  excludedCount: 0,
  exclusionsByReason: {},
  quotesOk: 0,
  quotesLate: 0,
  quotesNoRoute: 0,
  quotesError: 0,
  poolsHit: {},
  walletsHit: {},
  solUsdPrice: null,
  solUsdAt: null,
  stoppedAt: null,
  stopReason: null,
};

let writeChain = Promise.resolve();
function appendRecord(record) {
  writeChain = writeChain.then(() => {
    const bodyObj = { ...record, prevHash: prevChainHash };
    const canonical = JSON.stringify(bodyObj);
    const lineHash = sha256Hex(canonical);
    prevChainHash = lineHash;
    const full = JSON.stringify({ ...bodyObj, lineHash }) + "\n";
    fs.appendFileSync(OUT_JSONL, full, "utf8");
  });
  return writeChain;
}

function flushStatus() {
  try {
    fs.writeFileSync(STATUS_PATH, JSON.stringify(stats, null, 2), "utf8");
  } catch {}
}

function recordExclusion(reason, meta = {}) {
  stats.excludedCount += 1;
  stats.exclusionsByReason[reason] = (stats.exclusionsByReason[reason] || 0) + 1;
  void appendRecord({
    type: "exclusion",
    ts: new Date().toISOString(),
    reason,
    ...meta,
  });
  flushStatus();
}

// Serialized RPC queue (<= 1 req / 1.6s, backoff on 429)
let rpcQueue = Promise.resolve();
let lastRpcAt = 0;
function rpcCall(method, params) {
  rpcQueue = rpcQueue.then(async () => {
    if (stats.rpcCalls >= MAX_RPC_CALLS) {
      throw new Error("RPC_BUDGET_EXCEEDED");
    }
    const waitMs = Math.max(0, 1_600 - (Date.now() - lastRpcAt));
    if (waitMs > 0) await sleep(waitMs);
    lastRpcAt = Date.now();
    stats.rpcCalls += 1;

    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(RPC_HTTP_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: stats.rpcCalls, method, params }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status === 429 && attempt < 2) {
        await sleep(2_500 * (attempt + 1));
        lastRpcAt = Date.now();
        continue;
      }
      if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
      const json = await res.json();
      if (json.error) throw new Error(json.error.message || "RPC error");
      return json.result;
    }
    throw new Error("RPC_429_EXHAUSTED");
  });
  return rpcQueue;
}

// Serialized Jupiter Quote queue (<= 1 req / 1.05s, 0 retries on timed calibration quotes!)
let jupQueue = Promise.resolve();
let lastJupAt = 0;
function jupiterQuoteCall(paramsObj, { deadlineMs = null } = {}) {
  jupQueue = jupQueue.then(async () => {
    if (stats.jupCalls >= MAX_JUP_CALLS) {
      return { status: "budget_exhausted" };
    }
    const waitMs = Math.max(0, 1_050 - (Date.now() - lastJupAt));
    if (waitMs > 0) await sleep(waitMs);
    if (deadlineMs !== null && Date.now() > deadlineMs) {
      return { status: "late_before_send", sentAtMs: Date.now() };
    }
    const qs = new URLSearchParams(paramsObj).toString();
    const sentAtMs = Date.now();
    lastJupAt = sentAtMs;
    stats.jupCalls += 1;

    for (const host of JUPITER_HOSTS) {
      try {
        const res = await fetch(`${host}?${qs}`, {
          signal: AbortSignal.timeout(6_000),
        });
        const receivedAtMs = Date.now();
        if (res.status === 400 || res.status === 404) {
          const txt = await res.text().catch(() => "");
          if (txt.includes("ROUTE_NOT_FOUND") || txt.includes("No routes found") || txt.includes("Could not find any route")) {
            return { status: "no_route", host, sentAtMs, receivedAtMs, error: txt.slice(0, 140) };
          }
          return { status: "error", host, sentAtMs, receivedAtMs, error: `HTTP ${res.status}: ${txt.slice(0, 140)}` };
        }
        if (res.status === 429) {
          // Try backup host once if rate limited on primary, otherwise error (no sleep retry to keep horizon honest)
          continue;
        }
        if (!res.ok) {
          return { status: "error", host, sentAtMs, receivedAtMs, error: `HTTP ${res.status}` };
        }
        const json = await res.json();
        return { status: "ok", host, sentAtMs, receivedAtMs, data: json };
      } catch (err) {
        if (host === JUPITER_HOSTS[JUPITER_HOSTS.length - 1]) {
          return { status: "error", host, sentAtMs, receivedAtMs: Date.now(), error: err.message };
        }
      }
    }
    return { status: "error", sentAtMs, receivedAtMs: Date.now(), error: "ALL_JUP_HOSTS_THROTTLED" };
  });
  return jupQueue;
}

async function refreshSolUsdPrice(force = false) {
  const now = Date.now();
  if (!force && stats.solUsdPrice && stats.solUsdAt && now - Date.parse(stats.solUsdAt) < 3_600_000) {
    return stats.solUsdPrice;
  }
  const r = await jupiterQuoteCall({
    inputMint: SOL_MINT,
    outputMint: USDC_MINT,
    amount: "100000000", // 0.1 SOL
    slippageBps: "50",
  });
  if (r.status === "ok" && r.data?.outAmount) {
    const usdPer01Sol = Number(r.data.outAmount) / 1e6;
    if (Number.isFinite(usdPer01Sol) && usdPer01Sol > 1) {
      stats.solUsdPrice = Number((usdPer01Sol * 10).toFixed(4));
      stats.solUsdAt = new Date().toISOString();
      flushStatus();
      return stats.solUsdPrice;
    }
  }
  return stats.solUsdPrice || 60;
}

function getAllAccountKeys(tx) {
  const staticKeys = (tx.transaction?.message?.accountKeys || []).map((k) =>
    typeof k === "string" ? k : k.pubkey
  );
  const w = tx.meta?.loadedAddresses?.writable || [];
  const r = tx.meta?.loadedAddresses?.readonly || [];
  return [...staticKeys, ...w, ...r];
}

function sumTokenDeltasForOwner(meta, ownerAddr) {
  const byMint = new Map();
  const seenPreIndices = new Set();
  const decimalsByMint = new Map();

  for (const pre of meta.preTokenBalances || []) {
    if (pre.mint && typeof pre.uiTokenAmount?.decimals === "number") {
      decimalsByMint.set(pre.mint, pre.uiTokenAmount.decimals);
    }
    if (pre.owner !== ownerAddr) continue;
    seenPreIndices.add(pre.accountIndex);
    const dec = pre.uiTokenAmount?.decimals ?? 0;
    const raw = BigInt(pre.uiTokenAmount?.amount || "0");
    const prev = byMint.get(pre.mint) || { preRaw: 0n, postRaw: 0n, decimals: dec };
    prev.preRaw += raw;
    byMint.set(pre.mint, prev);
  }

  let newOwnerAtaCount = 0;
  for (const post of meta.postTokenBalances || []) {
    if (post.mint && typeof post.uiTokenAmount?.decimals === "number") {
      decimalsByMint.set(post.mint, post.uiTokenAmount.decimals);
    }
    if (post.owner !== ownerAddr) continue;
    if (!seenPreIndices.has(post.accountIndex)) newOwnerAtaCount += 1;
    const dec = post.uiTokenAmount?.decimals ?? 0;
    const raw = BigInt(post.uiTokenAmount?.amount || "0");
    const prev = byMint.get(post.mint) || { preRaw: 0n, postRaw: 0n, decimals: dec };
    prev.postRaw += raw;
    byMint.set(post.mint, prev);
  }

  const out = {};
  for (const [mint, v] of byMint.entries()) {
    const deltaRaw = v.postRaw - v.preRaw;
    if (deltaRaw !== 0n) {
      const human = Number(deltaRaw) / 10 ** v.decimals;
      out[mint] = { deltaRaw: deltaRaw.toString(), human, decimals: v.decimals };
    }
  }
  return { byMint: out, newOwnerAtaCount, decimalsByMint };
}

function parseLeaderSwap(tx, targetPool, targetWallet) {
  const meta = tx?.meta;
  if (!tx || !meta) return { ok: false, reason: "missing_meta" };
  if (meta.err !== null) return { ok: false, reason: "failed_tx" };
  if (typeof tx.blockTime !== "number" || !Number.isFinite(tx.blockTime)) {
    return { ok: false, reason: "missing_blocktime" };
  }

  const keys = getAllAccountKeys(tx);
  const signer = keys[0];
  if (!signer) return { ok: false, reason: "missing_signer" };
  if (KNOWN_OPERATORS.has(signer)) return { ok: false, reason: "known_operator" };

  // Confirm matched pool or target wallet actually appears in transaction keys
  if (targetPool && !keys.includes(targetPool)) {
    return { ok: false, reason: "pool_not_in_keys" };
  }
  if (targetWallet && signer !== targetWallet) {
    return { ok: false, reason: "wallet_not_fee_payer" };
  }

  const { byMint, newOwnerAtaCount, decimalsByMint } = sumTokenDeltasForOwner(meta, signer);
  const nonQuoteMints = Object.keys(byMint).filter((m) => m !== SOL_MINT && m !== USDC_MINT);
  if (nonQuoteMints.length === 0) return { ok: false, reason: "zero_delta" };
  if (nonQuoteMints.length > 1) return { ok: false, reason: "multi_token_swap" };

  const baseMint = nonQuoteMints[0];
  const baseDelta = byMint[baseMint].human;
  const baseDecimals = byMint[baseMint].decimals;

  // For watchlist events, check if traded token belongs to a known pool or identify pool
  const poolInfo = targetPool ? poolsByAddr.get(targetPool) : poolsByBaseMint.get(baseMint);

  // Sum Jito tips paid by this tx if any Jito tip account received positive SOL
  let jitoTipLamports = 0;
  for (let i = 0; i < keys.length; i++) {
    if (JITO_TIP_ACCOUNTS.has(keys[i])) {
      const diff = (meta.postBalances?.[i] || 0) - (meta.preBalances?.[i] || 0);
      if (diff > 0) jitoTipLamports += diff;
    }
  }

  const wsolDelta = byMint[SOL_MINT]?.human || 0;
  const nativeDeltaLamports =
    (meta.postBalances?.[0] || 0) -
    (meta.preBalances?.[0] || 0) +
    Number(meta.fee || 0) +
    jitoTipLamports +
    newOwnerAtaCount * RENT_PER_NEW_ATA_LAMPORTS;
  const solDelta = wsolDelta + nativeDeltaLamports / 1e9;
  const usdcDelta = byMint[USDC_MINT]?.human || 0;

  let quoteAsset = null;
  let quoteMint = null;
  let quoteDecimals = 9;
  let quoteDelta = 0;

  if (Math.abs(usdcDelta) >= 1 && Math.abs(solDelta) < 0.005) {
    quoteAsset = "USDC";
    quoteMint = USDC_MINT;
    quoteDecimals = decimalsByMint.get(USDC_MINT) ?? 6;
    quoteDelta = usdcDelta;
  } else if (Math.abs(solDelta) >= 0.002) {
    quoteAsset = "SOL";
    quoteMint = SOL_MINT;
    quoteDecimals = 9;
    quoteDelta = solDelta;
  } else {
    return { ok: false, reason: "zero_delta" };
  }

  let kind = null;
  if (baseDelta > 0 && quoteDelta < 0) kind = "buy";
  else if (baseDelta < 0 && quoteDelta > 0) kind = "sell";
  else return { ok: false, reason: "token_to_token" };

  const leaderFillPrice = Math.abs(quoteDelta) / Math.abs(baseDelta);
  const leaderSizeQuote = Math.abs(quoteDelta);
  if (!Number.isFinite(leaderFillPrice) || leaderFillPrice <= 0) {
    return { ok: false, reason: "zero_delta" };
  }

  return {
    ok: true,
    signer,
    slot: tx.slot,
    blockTime: tx.blockTime,
    kind,
    baseMint,
    baseDecimals,
    baseSymbol: poolInfo?.symbol || null,
    poolAddress: targetPool || poolInfo?.poolAddress || null,
    tier: poolInfo?.tier || (targetWallet ? "watchlist" : "unknown"),
    dex: poolInfo?.dex || "unknown",
    isNewPoolLt24h: Boolean(poolInfo?.isNewPoolLt24h),
    quoteAsset,
    quoteMint,
    quoteDecimals,
    leaderBaseDelta: baseDelta,
    leaderQuoteDelta: quoteDelta,
    leaderFillPrice,
    leaderSizeQuote,
    feeLamports: Number(meta.fee || 0),
    jitoTipLamports,
    newOwnerAtaCount,
  };
}

let activeEventRunners = 0;

async function handleCandidateSignature(sig, { poolAddr = null, walletAddr = null, detectedAtMs }) {
  if (!sig || seenSignatures.has(sig)) return;
  if (stats.eligibleEvents >= MAX_ELIGIBLE_EVENTS) return;
  if (stats.rpcCalls >= MAX_RPC_CALLS - 10) return;
  if (rpcPendingCount >= 4) return;

  const targetKey = walletAddr ? `w:${walletAddr}` : `p:${poolAddr}`;
  if (inFlightTargets.has(targetKey)) return;
  const lastTryAt = lastAttemptTargetAt.get(targetKey) || 0;
  if (detectedAtMs - lastTryAt < (OPTS.dryRun ? 3_000 : 10_000)) return;

  // Enforce cooldown in memory BEFORE touching getTransaction RPC!
  if (walletAddr) {
    const prevW = lastAcceptedWalletAt.get(walletAddr) || 0;
    if (detectedAtMs - prevW < WALLET_COOLDOWN_MS) return;
    if ((stats.walletsHit[walletAddr] || 0) >= manifest.quotas.maxPerWallet) return;
  } else if (poolAddr) {
    const prevP = lastAcceptedPoolAt.get(poolAddr) || 0;
    if (detectedAtMs - prevP < POOL_WINDOW_MS) return;
    if ((stats.poolsHit[poolAddr] || 0) >= manifest.quotas.maxPerPool) return;
  }

  seenSignatures.add(sig);
  if (seenSignatures.size > 20_000) seenSignatures.clear();
  inFlightTargets.add(targetKey);
  lastAttemptTargetAt.set(targetKey, detectedAtMs);
  rpcPendingCount += 1;

  let tx;
  try {
    tx = await rpcCall("getTransaction", [
      sig,
      { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" },
    ]);
  } catch (err) {
    recordExclusion("rpc_fetch_error", { sig, poolAddr, walletAddr, err: err.message });
    inFlightTargets.delete(targetKey);
    rpcPendingCount = Math.max(0, rpcPendingCount - 1);
    return;
  }
  rpcPendingCount = Math.max(0, rpcPendingCount - 1);

  if (!tx) {
    recordExclusion("tx_not_found", { sig, poolAddr, walletAddr });
    inFlightTargets.delete(targetKey);
    return;
  }

  const parsed = parseLeaderSwap(tx, poolAddr, walletAddr);
  if (!parsed.ok) {
    recordExclusion(parsed.reason, { sig, poolAddr, walletAddr });
    inFlightTargets.delete(targetKey);
    return;
  }

  const t0Ms = parsed.blockTime * 1_000;
  const detectionLatencySec = Number(((Date.now() - t0Ms) / 1_000).toFixed(2));
  if (detectionLatencySec > 24) {
    recordExclusion("detection_late_over_24s", { sig, poolAddr, detectionLatencySec });
    inFlightTargets.delete(targetKey);
    return;
  }

  inFlightTargets.delete(targetKey);
  if (walletAddr) {
    lastAcceptedWalletAt.set(walletAddr, detectedAtMs);
    stats.walletsHit[walletAddr] = (stats.walletsHit[walletAddr] || 0) + 1;
  }
  if (parsed.poolAddress) {
    lastAcceptedPoolAt.set(parsed.poolAddress, detectedAtMs);
    stats.poolsHit[parsed.poolAddress] = (stats.poolsHit[parsed.poolAddress] || 0) + 1;
  }

  stats.eligibleEvents += 1;
  const eventIndex = stats.eligibleEvents;
  stats.lastEventAt = new Date().toISOString();
  flushStatus();

  const solUsd = await refreshSolUsdPrice();
  const leaderSizeUsd =
    parsed.quoteAsset === "USDC" ? parsed.leaderSizeQuote : parsed.leaderSizeQuote * solUsd;

  console.log(
    `[EVT #${eventIndex}/${MAX_ELIGIBLE_EVENTS}] ${parsed.kind.toUpperCase()} ${parsed.baseSymbol || parsed.baseMint.slice(0, 6)} (${parsed.tier}) | quote=${parsed.quoteAsset} | detLag=${detectionLatencySec}s | leaderSize=$${leaderSizeUsd.toFixed(1)} | sig=${sig.slice(0, 10)}...`
  );

  // Schedule horizons: +10s / +30s / +60s across sizes [$100, $25, $1000] staggered +0s / +1.05s / +2.1s inside ±3s tolerance
  const quotes = [];
  const horizons = manifest.horizonsSec; // [10, 30, 60]
  const sizes = manifest.sizesUsd; // [100, 25, 1000]
  const tolMs = manifest.toleranceMs; // 3000

  activeEventRunners += 1;
  try {
    for (const h of horizons) {
      if (h === 10 && detectionLatencySec > manifest.maxDetectionLatencySec) {
        for (const sz of sizes) {
          quotes.push({
            horizonSec: h,
            sizeUsd: sz,
            status: "late_detection",
            detectionLatencySec,
          });
          stats.quotesLate += 1;
        }
        continue;
      }

      for (let sIdx = 0; sIdx < sizes.length; sIdx++) {
        const sizeUsd = sizes[sIdx];
        const scheduledAtMs = t0Ms + h * 1_000 + sIdx * 1_050;
        const hardDeadlineMs = t0Ms + h * 1_000 + tolMs;
        const sleepMs = scheduledAtMs - Date.now();
        if (sleepMs > 0) await sleep(sleepMs);

        if (Date.now() > hardDeadlineMs) {
          quotes.push({
            horizonSec: h,
            sizeUsd,
            status: "late",
            scheduledAtMs,
            offsetErrorMs: Date.now() - (t0Ms + h * 1_000),
          });
          stats.quotesLate += 1;
          continue;
        }

        // Compute ExactIn raw amount
        let inRaw;
        let inputMint;
        let outputMint;
        if (parsed.kind === "buy") {
          inputMint = parsed.quoteMint;
          outputMint = parsed.baseMint;
          const quoteUnits = parsed.quoteAsset === "USDC" ? sizeUsd : sizeUsd / solUsd;
          inRaw = BigInt(Math.max(1, Math.floor(quoteUnits * 10 ** parsed.quoteDecimals)));
        } else {
          inputMint = parsed.baseMint;
          outputMint = parsed.quoteMint;
          const leaderPriceUsd =
            parsed.quoteAsset === "USDC" ? parsed.leaderFillPrice : parsed.leaderFillPrice * solUsd;
          const baseUnits = sizeUsd / leaderPriceUsd;
          inRaw = BigInt(Math.max(1, Math.floor(baseUnits * 10 ** parsed.baseDecimals)));
        }

        const qRes = await jupiterQuoteCall(
          {
            inputMint,
            outputMint,
            amount: inRaw.toString(),
            slippageBps: "50",
          },
          { deadlineMs: hardDeadlineMs }
        );

        if (qRes.status !== "ok") {
          quotes.push({
            horizonSec: h,
            sizeUsd,
            status: qRes.status,
            scheduledAtMs,
            sentAtMs: qRes.sentAtMs || null,
            receivedAtMs: qRes.receivedAtMs || null,
            error: qRes.error || null,
          });
          if (qRes.status === "no_route") stats.quotesNoRoute += 1;
          else if (qRes.status === "late_before_send") stats.quotesLate += 1;
          else stats.quotesError += 1;
          continue;
        }

        const d = qRes.data;
        const outRaw = BigInt(d.outAmount || "0");
        const offsetErrorMs = qRes.receivedAtMs - (t0Ms + h * 1_000);
        const contextSlot = typeof d.contextSlot === "number" ? d.contextSlot : null;
        const slotValid = contextSlot === null || contextSlot >= parsed.slot;
        const inTimeWindow = Math.abs(offsetErrorMs) <= tolMs && slotValid;

        let quotePrice = null;
        let realizedDragBps = null;
        if (outRaw > 0n) {
          if (parsed.kind === "buy") {
            const qIn = Number(inRaw) / 10 ** parsed.quoteDecimals;
            const bOut = Number(outRaw) / 10 ** parsed.baseDecimals;
            quotePrice = bOut > 0 ? qIn / bOut : null;
            if (quotePrice) {
              realizedDragBps = Math.round(((quotePrice / parsed.leaderFillPrice) - 1) * 10_000);
            }
          } else {
            const bIn = Number(inRaw) / 10 ** parsed.baseDecimals;
            const qOut = Number(outRaw) / 10 ** parsed.quoteDecimals;
            quotePrice = bIn > 0 ? qOut / bIn : null;
            if (quotePrice) {
              realizedDragBps = Math.round((1 - quotePrice / parsed.leaderFillPrice) * 10_000);
            }
          }
        }

        const finalStatus = inTimeWindow ? "ok" : "late";
        if (finalStatus === "ok") stats.quotesOk += 1;
        else stats.quotesLate += 1;

        const routeLabels = (d.routePlan || [])
          .map((r) => r?.swapInfo?.label)
          .filter(Boolean);
        const routeAmmKeys = (d.routePlan || [])
          .map((r) => r?.swapInfo?.ammKey)
          .filter(Boolean);

        quotes.push({
          horizonSec: h,
          sizeUsd,
          status: finalStatus,
          host: qRes.host,
          scheduledAtMs,
          sentAtMs: qRes.sentAtMs,
          receivedAtMs: qRes.receivedAtMs,
          offsetErrorMs,
          contextSlot,
          inAmountRaw: inRaw.toString(),
          outAmountRaw: outRaw.toString(),
          quotePrice,
          realizedDragBps,
          priceImpactPct:
            d.priceImpactPct !== undefined && d.priceImpactPct !== null
              ? Number(d.priceImpactPct)
              : null,
          routeLabels,
          routeAmmKeys,
        });
      }
    }

    stats.completedEvents += 1;
    stats.lastEventAt = new Date().toISOString();
    await appendRecord({
      type: "swap_event",
      eventIndex,
      capturedAt: new Date().toISOString(),
      source: walletAddr ? "watchlist" : "pool_stream",
      walletWatched: walletAddr,
      signature: sig,
      slot: parsed.slot,
      blockTime: parsed.blockTime,
      detectionLatencySec,
      signer: parsed.signer,
      kind: parsed.kind,
      poolAddress: parsed.poolAddress,
      baseMint: parsed.baseMint,
      baseSymbol: parsed.baseSymbol,
      tier: parsed.tier,
      dex: parsed.dex,
      isNewPoolLt24h: parsed.isNewPoolLt24h,
      quoteAsset: parsed.quoteAsset,
      leaderFillPrice: parsed.leaderFillPrice,
      leaderSizeQuote: parsed.leaderSizeQuote,
      leaderSizeUsd: Number(leaderSizeUsd.toFixed(2)),
      solUsdAtEvent: solUsd,
      feeLamports: parsed.feeLamports,
      jitoTipLamports: parsed.jitoTipLamports,
      quotes,
    });
    flushStatus();
  } finally {
    activeEventRunners -= 1;
  }
}

let shouldStop = false;
let wsInstance = null;

function stopCollector(reason) {
  if (shouldStop) return;
  shouldStop = true;
  stats.stopReason = reason;
  stats.stoppedAt = new Date().toISOString();
  flushStatus();
  try {
    wsInstance?.close();
  } catch {}
}

async function runWebSocketLoop() {
  const subsByRpcId = new Map();
  const targetBySubId = new Map();
  let nextRpcId = 1;

  while (!shouldStop) {
    if (Date.now() - startedAtMs >= MAX_DURATION_MS) {
      stopCollector("max_duration_reached");
      break;
    }
    if (stats.eligibleEvents >= MAX_ELIGIBLE_EVENTS) {
      stopCollector("max_events_reached");
      break;
    }

    await new Promise((resolve) => {
      const ws = new WebSocket(RPC_WS_URL);
      wsInstance = ws;
      let pingTimer = null;

      ws.addEventListener("open", () => {
        stats.wsConnected = true;
        flushStatus();
        console.log(`[WS] Connected to ${RPC_WS_URL}. Subscribing ${manifest.watchlistWallets.length} wallets + ${manifest.pools.length} pools...`);

        for (const w of manifest.watchlistWallets) {
          const id = nextRpcId++;
          subsByRpcId.set(id, { walletAddr: w.address, poolAddr: null });
          ws.send(JSON.stringify({
            jsonrpc: "2.0",
            id,
            method: "logsSubscribe",
            params: [{ mentions: [w.address] }, { commitment: "confirmed" }],
          }));
        }
        for (const p of manifest.pools) {
          const id = nextRpcId++;
          subsByRpcId.set(id, { walletAddr: null, poolAddr: p.poolAddress });
          ws.send(JSON.stringify({
            jsonrpc: "2.0",
            id,
            method: "logsSubscribe",
            params: [{ mentions: [p.poolAddress] }, { commitment: "confirmed" }],
          }));
        }

        pingTimer = setInterval(() => {
          if (shouldStop || Date.now() - startedAtMs >= MAX_DURATION_MS || stats.eligibleEvents >= MAX_ELIGIBLE_EVENTS) {
            stopCollector(
              stats.eligibleEvents >= MAX_ELIGIBLE_EVENTS
                ? "max_events_reached"
                : "max_duration_reached"
            );
            return;
          }
          flushStatus();
        }, 5_000);
      });

      ws.addEventListener("message", (ev) => {
        stats.wsMessages += 1;
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.id && typeof msg.result === "number" && subsByRpcId.has(msg.id)) {
          targetBySubId.set(msg.result, subsByRpcId.get(msg.id));
          subsByRpcId.delete(msg.id);
          return;
        }
        if (msg.method === "logsNotification" && msg.params?.result?.value) {
          const subId = msg.params.subscription;
          const target = targetBySubId.get(subId);
          if (!target) return;
          const val = msg.params.result.value;
          if (val.err !== null) return; // fast in-memory skip failed tx
          if (stats.eligibleEvents >= MAX_ELIGIBLE_EVENTS) {
            stopCollector("max_events_reached");
            return;
          }
          if (stats.rpcCalls >= MAX_RPC_CALLS - 10) {
            stopCollector("rpc_budget_cap");
            return;
          }
          void handleCandidateSignature(val.signature, {
            ...target,
            detectedAtMs: Date.now(),
          });
        }
      });

      ws.addEventListener("close", (ev) => {
        if (pingTimer) clearInterval(pingTimer);
        stats.wsConnected = false;
        if (!shouldStop) {
          stats.wsReconnects += 1;
          void appendRecord({
            type: "ws_gap",
            ts: new Date().toISOString(),
            code: ev.code,
          });
          flushStatus();
        }
        resolve();
      });

      ws.addEventListener("error", () => {
        // close event will follow
      });
    });

    if (!shouldStop) await sleep(3_000);
  }
}

process.on("SIGINT", () => stopCollector("sigint"));
process.on("SIGTERM", () => stopCollector("sigterm"));

await refreshSolUsdPrice(true);
flushStatus();
console.log(
  `Collector starting (${stats.mode}) | planSha256=${planSha256.slice(0, 12)}... | solUsd=$${stats.solUsdPrice} | maxEvents=${MAX_ELIGIBLE_EVENTS}`
);
await runWebSocketLoop();

// Wait for in-flight quote runners to finish gracefully
const waitStart = Date.now();
while (activeEventRunners > 0 && Date.now() - waitStart < 75_000) {
  await sleep(500);
}
await writeChain;
stats.stoppedAt = new Date().toISOString();
flushStatus();
console.log(
  `Collector stopped (${stats.stopReason}): events=${stats.completedEvents}/${stats.eligibleEvents}, quotesOk=${stats.quotesOk}, late=${stats.quotesLate}, noRoute=${stats.quotesNoRoute}, rpc=${stats.rpcCalls}, jup=${stats.jupCalls}`
);
