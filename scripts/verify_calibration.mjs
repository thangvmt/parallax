#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const VERIFIER_VERSION = "1.0.0";
const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const TMP_DIR = path.join(ROOT_DIR, "node_modules", ".parallax-calibration");

const DEFAULT_RAW = path.join(ROOT_DIR, "retest", "calibration_raw.jsonl");
const DEFAULT_OHLCV = path.join(ROOT_DIR, "retest", "calibration_ohlcv.json");
const DEFAULT_PLAN = path.join(ROOT_DIR, "retest", "calibration_plan.md");
const DEFAULT_MANIFEST = path.join(ROOT_DIR, "retest", "calibration_manifest.json");
const DEFAULT_OUT = path.join(ROOT_DIR, "retest", "calibration.json");

export function sha256Text(text) {
  return createHash("sha256").update(Buffer.from(String(text), "utf8")).digest("hex");
}

export function sha256File(absPath) {
  return createHash("sha256").update(fs.readFileSync(absPath)).digest("hex");
}

export function sha256PlanFile(absPath) {
  const normalized = fs.readFileSync(absPath, "utf8").replace(/\r\n/g, "\n");
  return sha256Text(normalized);
}

function round1(val) {
  return Math.round(val * 10) / 10;
}

function round4(val) {
  return Math.round(val * 10_000) / 10_000;
}

function median(nums) {
  if (!nums || nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? round1(sorted[mid])
    : round1((sorted[mid - 1] + sorted[mid]) / 2);
}

function quantile(nums, q) {
  if (!nums || nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  const frac = pos - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function loadForensicsRuntime() {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const rawCode = fs.readFileSync(path.join(ROOT_DIR, "src", "lib", "forensics.ts"), "utf8");
  const js = ts.transpileModule(rawCode, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const outPath = path.join(TMP_DIR, "forensics.mjs");
  fs.writeFileSync(outPath, js, "utf8");
  const href = new URL(`file:///${outPath.replace(/\\/g, "/")}`).href;
  return await import(href);
}

/**
 * Verifies the tamper-proof SHA-256 hash chain rooted in `planSha256`.
 * Throws immediately on any broken link or altered line.
 */
export function verifyAndParseHashChain(rawLines, rootHash) {
  let expectedPrevHash = rootHash;
  const records = [];
  let lineNum = 0;

  for (const rawLine of rawLines) {
    const trimmed = String(rawLine || "").trim();
    if (!trimmed) continue;
    lineNum += 1;

    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch (err) {
      throw new Error(
        `Invalid JSON at calibration line ${lineNum}: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }

    if (!obj || typeof obj !== "object") {
      throw new Error(`Non-object JSONL record at line ${lineNum}`);
    }
    if (typeof obj.lineHash !== "string" || !/^[a-f0-9]{64}$/.test(obj.lineHash)) {
      throw new Error(`Missing or invalid lineHash at line ${lineNum}`);
    }
    if (obj.prevHash !== expectedPrevHash) {
      throw new Error(
        `Hash chain break at line ${lineNum}: expected prevHash=${expectedPrevHash}, got ${obj.prevHash}`
      );
    }

    const { lineHash, ...bodyObj } = obj;
    const expectedLineHash = sha256Text(JSON.stringify(bodyObj));
    if (expectedLineHash !== lineHash) {
      throw new Error(
        `Hash digest mismatch at line ${lineNum}: expected ${expectedLineHash}, got ${lineHash}`
      );
    }

    expectedPrevHash = lineHash;
    records.push(obj);
  }

  return {
    records,
    rootHash,
    headHash: expectedPrevHash,
    recordCount: records.length,
  };
}

function poolClusterBootstrapCi(pairs, resamples = 1000, seed = 20261212) {
  if (!pairs || pairs.length === 0) {
    return {
      resamples: 0,
      coverage95Ci: null,
      maeBps95Ci: null,
    };
  }

  const byPool = new Map();
  for (const p of pairs) {
    const list = byPool.get(p.poolAddress);
    if (list) list.push(p);
    else byPool.set(p.poolAddress, [p]);
  }
  const clusterKeys = [...byPool.keys()].sort();
  const k = clusterKeys.length;
  const rng = mulberry32(seed);

  const covSamples = [];
  const maeSamples = [];

  for (let i = 0; i < resamples; i += 1) {
    let total = 0;
    let covered = 0;
    let absErrSum = 0;
    for (let c = 0; c < k; c += 1) {
      const pickedKey = clusterKeys[Math.floor(rng() * k)];
      const cluster = byPool.get(pickedKey);
      for (const item of cluster) {
        total += 1;
        if (item.realizedDragBps <= item.modeledDragBps) {
          covered += 1;
        }
        absErrSum += Math.abs(item.modeledDragBps - item.realizedDragBps);
      }
    }
    if (total > 0) {
      covSamples.push(covered / total);
      maeSamples.push(absErrSum / total);
    }
  }

  return {
    resamples,
    clusterCount: k,
    coverage95Ci: [
      round4(quantile(covSamples, 0.025)),
      round4(quantile(covSamples, 0.975)),
    ],
    maeBps95Ci: [
      round1(quantile(maeSamples, 0.025)),
      round1(quantile(maeSamples, 0.975)),
    ],
  };
}

function computeSliceMetrics(swapEvents, modeledByEventId, horizonSec, sizeUsd) {
  let noRouteCount = 0;
  let lateCount = 0;
  let errorCount = 0;
  let missingOhlcvCount = 0;
  const paired = [];

  for (const ev of swapEvents) {
    const quote = Array.isArray(ev.quotes)
      ? ev.quotes.find((q) => q.horizonSec === horizonSec && q.sizeUsd === sizeUsd)
      : null;
    if (!quote) continue;

    if (quote.status === "no_route") {
      noRouteCount += 1;
      continue;
    }
    if (quote.status === "late" || quote.status === "late_before_send") {
      lateCount += 1;
      continue;
    }
    if (quote.status !== "ok") {
      errorCount += 1;
      continue;
    }

    const modeled = modeledByEventId.get(ev.signature);
    const modeledBps = modeled?.dragBpsBySec?.[horizonSec];
    if (typeof modeledBps !== "number" || !Number.isFinite(modeledBps)) {
      missingOhlcvCount += 1;
      continue;
    }
    if (typeof quote.realizedDragBps !== "number" || !Number.isFinite(quote.realizedDragBps)) {
      errorCount += 1;
      continue;
    }

    paired.push({
      poolAddress: ev.poolAddress,
      signature: ev.signature,
      realizedDragBps: quote.realizedDragBps,
      modeledDragBps: modeledBps,
    });
  }

  const pairedCount = paired.length;
  if (pairedCount === 0) {
    return {
      horizonSec,
      sizeUsd,
      pairedCount: 0,
      noRouteCount,
      lateCount,
      errorCount,
      missingOhlcvCount,
      conservativeCoverage: null,
      underestimateCount: 0,
      underestimateP90Bps: null,
      maeBps: null,
      medianSignedErrorBps: null,
      medianRealizedDragBps: null,
      medianModeledDragBps: null,
      bootstrap95Ci: {
        resamples: 0,
        clusterCount: 0,
        coverage95Ci: null,
        maeBps95Ci: null,
      },
    };
  }

  let covered = 0;
  let absErrSum = 0;
  const signedErrors = [];
  const realizedList = [];
  const modeledList = [];
  const underestimates = [];

  for (const p of paired) {
    if (p.realizedDragBps <= p.modeledDragBps) {
      covered += 1;
    } else {
      underestimates.push(p.realizedDragBps - p.modeledDragBps);
    }
    const diff = p.modeledDragBps - p.realizedDragBps;
    signedErrors.push(diff);
    absErrSum += Math.abs(diff);
    realizedList.push(p.realizedDragBps);
    modeledList.push(p.modeledDragBps);
  }

  return {
    horizonSec,
    sizeUsd,
    pairedCount,
    noRouteCount,
    lateCount,
    errorCount,
    missingOhlcvCount,
    conservativeCoverage: round4(covered / pairedCount),
    underestimateCount: underestimates.length,
    underestimateP90Bps:
      underestimates.length > 0 ? round1(quantile(underestimates, 0.9)) : null,
    maeBps: round1(absErrSum / pairedCount),
    medianSignedErrorBps: median(signedErrors),
    medianRealizedDragBps: median(realizedList),
    medianModeledDragBps: median(modeledList),
    bootstrap95Ci: poolClusterBootstrapCi(paired, 1000, 20261212 + horizonSec * 100 + sizeUsd),
  };
}

function computeSizeGateConfusion(swapEvents, c0VolExLeaderByEventId, forensics, sizeUsdList) {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const ev of swapEvents) {
    const c0VolExLeader = c0VolExLeaderByEventId.get(ev.signature);
    if (typeof c0VolExLeader !== "number" || !Number.isFinite(c0VolExLeader)) {
      continue;
    }
    for (const sizeUsd of sizeUsdList) {
      const quote = Array.isArray(ev.quotes)
        ? ev.quotes.find((q) => q.horizonSec === 30 && q.sizeUsd === sizeUsd)
        : null;
      if (!quote) continue;
      if (quote.status !== "ok" && quote.status !== "no_route") continue;
      if (quote.status === "ok" && typeof quote.realizedDragBps !== "number") continue;

      const cap = forensics.evaluateCopySizeCapacity(sizeUsd, c0VolExLeader, 1);
      if (cap.status === "unavailable") continue;

      const predictedFail = cap.status !== "ok";
      const actualFail = quote.status === "no_route" || quote.realizedDragBps > 150;

      if (predictedFail && actualFail) tp += 1;
      else if (predictedFail && !actualFail) fp += 1;
      else if (!predictedFail && !actualFail) tn += 1;
      else fn += 1;
    }
  }

  const total = tp + fp + tn + fn;
  return {
    sizesUsd: sizeUsdList,
    thresholdSharePct: 10,
    actualFailRule: "no_route OR realizedDragBps > 150 at +30s",
    total,
    tp,
    fp,
    tn,
    fn,
    precision: tp + fp > 0 ? round4(tp / (tp + fp)) : null,
    recall: tp + fn > 0 ? round4(tp / (tp + fn)) : null,
    accuracy: total > 0 ? round4((tp + tn) / total) : null,
  };
}

function computeFlat35Baseline(swapEvents, modeledByEventId, horizonSec = 30, sizeUsd = 100) {
  let pairedCount = 0;
  let modelAbsErr = 0;
  let flat35AbsErr = 0;
  let modelCovered = 0;
  let flat35Covered = 0;
  let aboveFloorCount = 0;
  let aboveFloorCoveredCount = 0;

  for (const ev of swapEvents) {
    const modeled = modeledByEventId.get(ev.signature);
    const modeledBps = modeled?.dragBpsBySec?.[horizonSec];
    if (typeof modeledBps !== "number" || !Number.isFinite(modeledBps)) continue;
    const q = Array.isArray(ev.quotes)
      ? ev.quotes.find((item) => item.horizonSec === horizonSec && item.sizeUsd === sizeUsd)
      : null;
    if (!q || q.status !== "ok" || typeof q.realizedDragBps !== "number" || !Number.isFinite(q.realizedDragBps)) {
      continue;
    }

    const realizedBps = q.realizedDragBps;
    pairedCount += 1;
    modelAbsErr += Math.abs(realizedBps - modeledBps);
    flat35AbsErr += Math.abs(realizedBps - 35);
    if (realizedBps <= modeledBps) modelCovered += 1;
    if (realizedBps <= 35) flat35Covered += 1;
    if (modeledBps > 35) {
      aboveFloorCount += 1;
      if (realizedBps <= modeledBps) aboveFloorCoveredCount += 1;
    }
  }

  return {
    horizonSec,
    sizeUsd,
    pairedCount,
    modelMaeBps: pairedCount > 0 ? round1(modelAbsErr / pairedCount) : null,
    flat35MaeBps: pairedCount > 0 ? round1(flat35AbsErr / pairedCount) : null,
    modelCoverage: pairedCount > 0 ? round4(modelCovered / pairedCount) : null,
    flat35Coverage: pairedCount > 0 ? round4(flat35Covered / pairedCount) : null,
    aboveFloorCount,
    aboveFloorCoveredCount,
    note: "Post-hoc, same sample, not pre-registered",
  };
}

export function analyzeCalibration({
  rawLines,
  ohlcvByPool,
  planSha256,
  manifest,
  forensics,
}) {
  const chain = verifyAndParseHashChain(rawLines, planSha256);

  const exclusionsByReason = {};
  let exclusionCount = 0;
  let wsGapCount = 0;
  const swapEvents = [];

  for (const rec of chain.records) {
    if (rec.type === "exclusion") {
      exclusionCount += 1;
      const reason = rec.reason || "unknown";
      exclusionsByReason[reason] = (exclusionsByReason[reason] || 0) + 1;
    } else if (rec.type === "ws_gap") {
      wsGapCount += 1;
    } else if (rec.type === "swap_event") {
      swapEvents.push(rec);
    }
  }

  const candleMapsByPool = new Map();
  if (ohlcvByPool && typeof ohlcvByPool === "object") {
    for (const [poolAddr, entry] of Object.entries(ohlcvByPool)) {
      const candles = Array.isArray(entry?.candles) ? entry.candles : Array.isArray(entry) ? entry : [];
      candleMapsByPool.set(poolAddr, forensics.buildCandleMap(candles));
    }
  }

  const manifestPools = Array.isArray(manifest?.pools) ? manifest.pools : [];
  const manifestPoolByAddr = new Map(manifestPools.map((p) => [p.poolAddress, p]));

  const postAuditFilter = {
    missingPool: 0,
    unlistedPool: 0,
    wrongMint: 0,
    missingCandle: 0,
    priceScaleExcluded: 0,
  };

  let minBlockTime = Infinity;
  let maxBlockTime = -Infinity;
  let poolStreamEvents = 0;
  let watchlistEvents = 0;
  const alignedEvents = [];

  for (const ev of swapEvents) {
    if (typeof ev.blockTime === "number" && Number.isFinite(ev.blockTime)) {
      if (ev.blockTime < minBlockTime) minBlockTime = ev.blockTime;
      if (ev.blockTime > maxBlockTime) maxBlockTime = ev.blockTime;
    }
    if (ev.source === "watchlist") watchlistEvents += 1;
    else poolStreamEvents += 1;

    if (typeof ev.poolAddress !== "string" || ev.poolAddress.length === 0) {
      postAuditFilter.missingPool += 1;
      continue;
    }
    const manifestPool = manifestPoolByAddr.get(ev.poolAddress);
    if (!manifestPool) {
      postAuditFilter.unlistedPool += 1;
      continue;
    }
    if (manifestPool.baseMint && (!ev.baseMint || ev.baseMint !== manifestPool.baseMint)) {
      postAuditFilter.wrongMint += 1;
      continue;
    }
    alignedEvents.push(ev);
  }

  const modeledByEventId = new Map();
  const c0VolExLeaderByEventId = new Map();

  for (const ev of alignedEvents) {
    const candleMap = candleMapsByPool.get(ev.poolAddress);
    if (!candleMap || candleMap.size === 0) {
      postAuditFilter.missingCandle += 1;
      continue;
    }

    const basePriceUsd =
      ev.quoteAsset === "SOL"
        ? Number(ev.leaderFillPrice) * Number(ev.solUsdAtEvent)
        : Number(ev.leaderFillPrice);
    if (!Number.isFinite(basePriceUsd) || basePriceUsd <= 0) {
      postAuditFilter.priceScaleExcluded += 1;
      continue;
    }

    const ohlcvWindow = forensics.findOhlcvWindow(candleMap, ev.blockTime);
    if (!ohlcvWindow) {
      postAuditFilter.missingCandle += 1;
      continue;
    }

    const secIntoMinute = ((Number(ev.blockTime) % 60) + 60) % 60;
    const modeled = forensics.computeDelayedTradeOutcome(
      ev.kind,
      basePriceUsd,
      secIntoMinute,
      ohlcvWindow
    );
    if (modeled.matchMode !== "ohlcv_1m") {
      postAuditFilter.priceScaleExcluded += 1;
      continue;
    }
    modeledByEventId.set(ev.signature, modeled);

    const c0VolUsd = Number(ohlcvWindow.c0?.[5]);
    if (Number.isFinite(c0VolUsd) && c0VolUsd >= 0) {
      const leaderSize = Number.isFinite(ev.leaderSizeUsd) ? Number(ev.leaderSizeUsd) : 0;
      c0VolExLeaderByEventId.set(ev.signature, Math.max(0, c0VolUsd - leaderSize));
    }
  }

  // Count pool/DEX coverage strictly across valid paired +30s / $100 events
  const activePoolCounts = new Map();
  const activeDexes = new Set();
  for (const ev of alignedEvents) {
    const modeled = modeledByEventId.get(ev.signature);
    const modeled30 = modeled?.dragBpsBySec?.[30];
    if (typeof modeled30 !== "number" || !Number.isFinite(modeled30)) continue;
    const q30 = Array.isArray(ev.quotes)
      ? ev.quotes.find((q) => q.horizonSec === 30 && q.sizeUsd === 100)
      : null;
    if (!q30 || q30.status !== "ok" || typeof q30.realizedDragBps !== "number") continue;

    activePoolCounts.set(ev.poolAddress, (activePoolCounts.get(ev.poolAddress) || 0) + 1);
    const poolDex = manifestPoolByAddr.get(ev.poolAddress)?.dex || ev.dex;
    if (typeof poolDex === "string" && poolDex.length > 0 && poolDex !== "unknown") {
      activeDexes.add(poolDex);
    }
  }

  const horizons = Array.isArray(manifest?.horizonsSec) ? manifest.horizonsSec : [10, 30, 60];
  const sizes = Array.isArray(manifest?.sizesUsd) ? manifest.sizesUsd : [100, 25, 1000];

  const matrix = {};
  for (const h of horizons) {
    for (const s of sizes) {
      matrix[`${h}s_${s}usd`] = computeSliceMetrics(alignedEvents, modeledByEventId, h, s);
    }
  }

  const deadPools = manifestPools
    .filter((p) => !activePoolCounts.has(p.poolAddress))
    .map((p) => ({
      symbol: p.symbol,
      poolAddress: p.poolAddress,
      dex: p.dex,
      tier: p.tier,
    }));

  const paired30s100 = matrix["30s_100usd"]?.pairedCount ?? 0;
  const activePoolCount = activePoolCounts.size;
  const activeDexCount = activeDexes.size;

  const isFull = paired30s100 >= 80 && activePoolCount >= 8 && activeDexCount >= 3;
  const qualification = isFull ? "full" : "pilot";
  const label = isFull ? "Empirical Mainnet Check" : "Pilot Empirical Sample";
  const sessionStartedAt = Number.isFinite(minBlockTime)
    ? new Date(minBlockTime * 1000).toISOString()
    : null;
  const sessionEndedAt = Number.isFinite(maxBlockTime)
    ? new Date(maxBlockTime * 1000).toISOString()
    : null;
  const sessionDurationHours =
    Number.isFinite(minBlockTime) && Number.isFinite(maxBlockTime)
      ? round1((maxBlockTime - minBlockTime) / 3600)
      : 0;

  return {
    version: VERIFIER_VERSION,
    generatedAt: new Date().toISOString(),
    qualification,
    label,
    gates: {
      minPaired30s100: 80,
      minActivePools: 8,
      minActiveDexes: 3,
      observedPaired30s100: paired30s100,
      observedActivePools: activePoolCount,
      observedActiveDexes: activeDexCount,
    },
    chain: {
      planSha256: chain.rootHash,
      headHash: chain.headHash,
      verifiedRecords: chain.recordCount,
    },
    collection: {
      swapEvents: swapEvents.length,
      alignedPoolMintEvents: alignedEvents.length,
      poolStreamEvents,
      watchlistEvents,
      sessionStartedAt,
      sessionEndedAt,
      sessionDurationHours,
      exclusionCount,
      exclusionsByReason,
      postAuditFilter,
      wsGapCount,
      manifestPoolCount: manifestPools.length,
      activePoolCount,
      activeDexCount,
      deadPools,
    },
    primary: {
      horizon30s_100usd: matrix["30s_100usd"] ?? null,
      horizon30s_25usd: matrix["30s_25usd"] ?? null,
      horizon30s_1000usd: matrix["30s_1000usd"] ?? null,
    },
    matrix,
    sizeGateConfusion: {
      usd1000At30s: computeSizeGateConfusion(alignedEvents, c0VolExLeaderByEventId, forensics, [1000]),
      usd25At30s: computeSizeGateConfusion(alignedEvents, c0VolExLeaderByEventId, forensics, [25]),
      combined25And1000At30s: computeSizeGateConfusion(
        alignedEvents,
        c0VolExLeaderByEventId,
        forensics,
        [25, 1000]
      ),
    },
    supplemental: {
      flat35Baseline30s100: computeFlat35Baseline(alignedEvents, modeledByEventId, 30, 100),
    },
  };
}

function canonicalForDrift(report) {
  const copy = { ...report };
  delete copy.generatedAt;
  return JSON.stringify(copy, null, 2);
}

function parseArgs(argv) {
  const opts = {
    input: DEFAULT_RAW,
    ohlcv: DEFAULT_OHLCV,
    plan: DEFAULT_PLAN,
    manifest: DEFAULT_MANIFEST,
    out: DEFAULT_OUT,
    check: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--input" && argv[i + 1]) opts.input = path.resolve(argv[++i]);
    else if (a === "--ohlcv" && argv[i + 1]) opts.ohlcv = path.resolve(argv[++i]);
    else if (a === "--plan" && argv[i + 1]) opts.plan = path.resolve(argv[++i]);
    else if (a === "--manifest" && argv[i + 1]) opts.manifest = path.resolve(argv[++i]);
    else if (a === "--out" && argv[i + 1]) opts.out = path.resolve(argv[++i]);
    else if (a === "--check") opts.check = true;
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(opts.plan)) throw new Error(`Missing plan file: ${opts.plan}`);
  if (!fs.existsSync(opts.manifest)) throw new Error(`Missing manifest file: ${opts.manifest}`);
  if (!fs.existsSync(opts.input)) throw new Error(`Missing raw JSONL file: ${opts.input}`);
  if (!fs.existsSync(opts.ohlcv)) throw new Error(`Missing OHLCV JSON file: ${opts.ohlcv}`);

  const planSha256 = sha256PlanFile(opts.plan);
  const manifest = JSON.parse(fs.readFileSync(opts.manifest, "utf8"));
  const rawLines = fs.readFileSync(opts.input, "utf8").split(/\r?\n/);
  const ohlcvRaw = JSON.parse(fs.readFileSync(opts.ohlcv, "utf8"));
  const ohlcvByPool = ohlcvRaw?.pools ?? ohlcvRaw ?? {};
  const forensics = await loadForensicsRuntime();

  const report = analyzeCalibration({
    rawLines,
    ohlcvByPool,
    planSha256,
    manifest,
    forensics,
  });

  if (opts.check) {
    if (!fs.existsSync(opts.out)) {
      throw new Error(`--check failed: missing existing calibration report at ${opts.out}`);
    }
    const existing = JSON.parse(fs.readFileSync(opts.out, "utf8"));
    assert.equal(
      canonicalForDrift(report),
      canonicalForDrift(existing),
      `Calibration drift detected against ${opts.out}`
    );
    console.log(
      `Calibration check PASS (0 drift) | label=${report.label} | paired30s100=${report.gates.observedPaired30s100} | headHash=${report.chain.headHash.slice(0, 12)}...`
    );
    return;
  }

  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(
    `Calibration report written -> ${opts.out} | label=${report.label} | swapEvents=${report.collection.swapEvents} | paired30s100=${report.gates.observedPaired30s100}`
  );
}

const isMain =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main().catch((err) => {
    console.error("verify_calibration failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
