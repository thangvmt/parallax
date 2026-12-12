import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fetchCalibrationOhlcv } from "./fetch_calibration_ohlcv.mjs";
import {
  analyzeCalibration,
  loadForensicsRuntime,
  sha256PlanFile,
  sha256Text,
  verifyAndParseHashChain,
} from "./verify_calibration.mjs";

function makeHashChain(records, rootHash) {
  let prevHash = rootHash;
  return records.map((rec) => {
    const bodyObj = { ...rec, prevHash };
    const lineHash = sha256Text(JSON.stringify(bodyObj));
    prevHash = lineHash;
    return JSON.stringify({ ...bodyObj, lineHash });
  });
}

function makeManifest(poolCount = 8) {
  const dexes = ["pumpswap", "meteora", "raydium", "raydium-clmm"];
  const pools = [];
  for (let i = 0; i < poolCount; i += 1) {
    pools.push({
      symbol: `TOK${i}`,
      poolAddress: `PoolAddr${String(i).padStart(36, "1")}`,
      baseMint: `MintAddr${String(i).padStart(36, "2")}`,
      dex: dexes[i % dexes.length],
      tier: i < 3 ? "small" : i < 6 ? "mid" : "deep",
    });
  }
  return {
    horizonsSec: [10, 30, 60],
    sizesUsd: [100, 25, 1000],
    pools,
  };
}

test("verifyAndParseHashChain accepts valid chain and rejects 1-byte mutation or broken prevHash", () => {
  const root = sha256Text("calibration-plan-v1");
  const lines = makeHashChain(
    [
      { type: "exclusion", reason: "zero_delta", sig: "sigA" },
      { type: "ws_gap", ts: "2026-12-12T08:10:00Z" },
      { type: "swap_event", signature: "sigB", poolAddress: "pool1", blockTime: 1797062410 },
    ],
    root
  );

  const parsed = verifyAndParseHashChain(lines, root);
  assert.equal(parsed.recordCount, 3);
  assert.equal(parsed.rootHash, root);
  assert.equal(parsed.headHash, JSON.parse(lines[2]).lineHash);

  // Tamper 1 character in payload without updating lineHash
  const tamperedLine = lines[1].replace("2026-12-12", "2026-12-13");
  assert.throws(
    () => verifyAndParseHashChain([lines[0], tamperedLine, lines[2]], root),
    /Hash digest mismatch/
  );

  // Break prevHash link on line 3
  const brokenObj = JSON.parse(lines[2]);
  brokenObj.prevHash = "0".repeat(64);
  const brokenBody = { ...brokenObj };
  delete brokenBody.lineHash;
  brokenObj.lineHash = sha256Text(JSON.stringify(brokenBody));
  assert.throws(
    () => verifyAndParseHashChain([lines[0], lines[1], JSON.stringify(brokenObj)], root),
    /Hash chain break/
  );
});

test("analyzeCalibration computes deterministic metrics, confusion matrix, bootstrap CIs, and pilot vs full gates", async () => {
  const forensics = await loadForensicsRuntime();
  const root = sha256Text("test-plan");
  const manifest = makeManifest(10);
  const baseBlockTime = 1797062415; // :15 into minute 1797062400

  // Verify direct parity with forensics.computeDelayedTradeOutcome
  const sampleCandles = [
    [1797062400, 1.0, 1.08, 0.99, 1.04, 1500],
    [1797062460, 1.04, 1.12, 1.02, 1.10, 1800],
    [1797062520, 1.10, 1.14, 1.06, 1.12, 1200],
    [1797062580, 1.12, 1.15, 1.08, 1.11, 1100],
  ];
  const win = forensics.findOhlcvWindow(forensics.buildCandleMap(sampleCandles), baseBlockTime);
  assert.ok(win);
  const modeledRef = forensics.computeDelayedTradeOutcome("buy", 1.0, 15, win);
  assert.equal(modeledRef.matchMode, "ohlcv_1m");
  assert.ok(modeledRef.dragBpsBySec[30] >= 35);

  const ohlcvByPool = {};
  for (const p of manifest.pools) {
    ohlcvByPool[p.poolAddress] = { candles: sampleCandles };
  }

  // Pilot run: 10 events across 5 pools
  const rawRecords = [];
  for (let i = 0; i < 10; i += 1) {
    const p = manifest.pools[i % 5];
    const isCovered = i < 8; // 8 covered (R <= M), 2 underestimates (R = M + 40, M + 80)
    const r30_100 = isCovered ? modeledRef.dragBpsBySec[30] - 25 : modeledRef.dragBpsBySec[30] + (i === 8 ? 40 : 80);
    rawRecords.push({
      type: "swap_event",
      eventIndex: i + 1,
      signature: `sig_pilot_${i}`,
      slot: 400_000_000 + i,
      blockTime: baseBlockTime,
      kind: "buy",
      poolAddress: p.poolAddress,
      baseMint: p.baseMint,
      dex: p.dex,
      quoteAsset: "USDC",
      leaderFillPrice: 1.0,
      leaderSizeUsd: 100, // ex-leader flow = 1500 - 100 = 1400 USD => $25 ok (1.8%), $1000 exceeds (71.4%)
      solUsdAtEvent: 60,
      quotes: [
        { horizonSec: 10, sizeUsd: 100, status: "ok", realizedDragBps: modeledRef.dragBpsBySec[10] - 10 },
        { horizonSec: 10, sizeUsd: 25, status: "ok", realizedDragBps: modeledRef.dragBpsBySec[10] - 15 },
        { horizonSec: 10, sizeUsd: 1000, status: "ok", realizedDragBps: 210 },
        { horizonSec: 30, sizeUsd: 100, status: "ok", realizedDragBps: r30_100 },
        { horizonSec: 30, sizeUsd: 25, status: "ok", realizedDragBps: 65 },
        {
          horizonSec: 30,
          sizeUsd: 1000,
          status: i === 0 ? "no_route" : "ok",
          realizedDragBps: i === 0 ? null : i === 1 ? 120 : 280,
        },
        { horizonSec: 60, sizeUsd: 100, status: "ok", realizedDragBps: modeledRef.dragBpsBySec[60] - 30 },
        { horizonSec: 60, sizeUsd: 25, status: "ok", realizedDragBps: modeledRef.dragBpsBySec[60] - 40 },
        { horizonSec: 60, sizeUsd: 1000, status: "late", realizedDragBps: null },
      ],
    });
  }

  const pilotLines = makeHashChain(rawRecords, root);
  const pilotReport = analyzeCalibration({
    rawLines: pilotLines,
    ohlcvByPool,
    planSha256: root,
    manifest,
    forensics,
  });

  assert.equal(pilotReport.qualification, "pilot");
  assert.equal(pilotReport.label, "Pilot Empirical Sample");
  assert.equal(pilotReport.collection.activePoolCount, 5);
  assert.equal(pilotReport.collection.deadPools.length, 5);
  assert.equal(pilotReport.primary.horizon30s_100usd.pairedCount, 10);
  assert.equal(pilotReport.primary.horizon30s_100usd.conservativeCoverage, 0.8);
  assert.equal(pilotReport.supplemental.flat35Baseline30s100.pairedCount, 10);
  assert.equal(pilotReport.supplemental.flat35Baseline30s100.modelCoverage, 0.8);
  assert.equal(
    pilotReport.supplemental.flat35Baseline30s100.note,
    "Post-hoc, same sample, not pre-registered"
  );
  assert.equal(typeof pilotReport.supplemental.flat35Baseline30s100.modelMaeBps, "number");
  assert.equal(typeof pilotReport.supplemental.flat35Baseline30s100.flat35MaeBps, "number");
  assert.equal(pilotReport.primary.horizon30s_100usd.underestimateCount, 2);
  // 90th percentile between 40 and 80 via linear interp = 76
  assert.equal(pilotReport.primary.horizon30s_100usd.underestimateP90Bps, 76);
  assert.equal(pilotReport.primary.horizon30s_100usd.bootstrap95Ci.resamples, 1000);
  assert.ok(pilotReport.primary.horizon30s_100usd.bootstrap95Ci.coverage95Ci[0] <= 0.8);
  assert.ok(pilotReport.primary.horizon30s_100usd.bootstrap95Ci.coverage95Ci[1] >= 0.8);

  // Confusion matrix checks: for $1000 at +30s (ex-leader vol = 1400 => >10% => predictedFail=true):
  // 1 no_route (tp) + 8 with 280bps >150 (tp) = 9 tp, 1 with 120bps <=150 (fp)
  assert.equal(pilotReport.sizeGateConfusion.usd1000At30s.tp, 9);
  assert.equal(pilotReport.sizeGateConfusion.usd1000At30s.fp, 1);
  assert.equal(pilotReport.sizeGateConfusion.usd1000At30s.tn, 0);
  assert.equal(pilotReport.sizeGateConfusion.usd1000At30s.fn, 0);
  // For $25 at +30s (25/1400 = 1.8% => ok => predictedFail=false, drag=65 <=150): 10 tn
  assert.equal(pilotReport.sizeGateConfusion.usd25At30s.tn, 10);

  // Full qualification: 80 events across 10 pools & 4 dexes + 1 wrong-mint event on pool[0] that MUST be excluded
  const fullRecords = [];
  fullRecords.push({
    type: "swap_event",
    eventIndex: 0,
    signature: "sig_wrong_mint_excluded",
    slot: 400_099_999,
    blockTime: baseBlockTime,
    kind: "buy",
    poolAddress: manifest.pools[0].poolAddress,
    baseMint: "WrongMint11111111111111111111111111111111111",
    dex: manifest.pools[0].dex,
    quoteAsset: "USDC",
    leaderFillPrice: 1.0,
    leaderSizeUsd: 100,
    solUsdAtEvent: 60,
    quotes: [
      { horizonSec: 30, sizeUsd: 100, status: "ok", realizedDragBps: modeledRef.dragBpsBySec[30] },
      { horizonSec: 30, sizeUsd: 1000, status: "no_route", realizedDragBps: null },
    ],
  });
  for (let i = 0; i < 80; i += 1) {
    const p = manifest.pools[i % 10];
    fullRecords.push({
      type: "swap_event",
      eventIndex: i + 1,
      signature: `sig_full_${i}`,
      slot: 400_100_000 + i,
      blockTime: baseBlockTime,
      kind: "buy",
      poolAddress: p.poolAddress,
      baseMint: p.baseMint,
      dex: p.dex,
      quoteAsset: "USDC",
      leaderFillPrice: 1.0,
      leaderSizeUsd: 100,
      solUsdAtEvent: 60,
      quotes: [{ horizonSec: 30, sizeUsd: 100, status: "ok", realizedDragBps: modeledRef.dragBpsBySec[30] - 10 }],
    });
  }
  const fullReport = analyzeCalibration({
    rawLines: makeHashChain(fullRecords, root),
    ohlcvByPool,
    planSha256: root,
    manifest,
    forensics,
  });
  assert.equal(fullReport.qualification, "full");
  assert.equal(fullReport.label, "Empirical Mainnet Check");
  assert.equal(fullReport.collection.swapEvents, 81);
  assert.equal(fullReport.collection.alignedPoolMintEvents, 80);
  assert.equal(fullReport.collection.postAuditFilter.wrongMint, 1);
  assert.equal(fullReport.primary.horizon30s_100usd.pairedCount, 80);
  assert.equal(fullReport.sizeGateConfusion.usd1000At30s.total, 0);
  assert.equal(fullReport.collection.activePoolCount, 10);
  assert.equal(fullReport.collection.activeDexCount, 4);
  assert.equal(fullReport.collection.deadPools.length, 0);
});

test("fetchCalibrationOhlcv honors strict maxCalls cap and sends only x-cg-pro-api-key", async () => {
  const events = [];
  for (let i = 0; i < 6; i += 1) {
    events.push({
      type: "swap_event",
      poolAddress: `Pool${i}`,
      blockTime: 1797062400,
    });
  }

  const seenHeaders = [];
  const seenRedirects = [];
  let fetchCount = 0;

  const mockFetch = async (_url, init) => {
    fetchCount += 1;
    seenHeaders.push(Object.keys(init.headers).map((k) => k.toLowerCase()));
    seenRedirects.push(init.redirect);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          attributes: {
            ohlcv_list: [
              [1797062700, 1.1, 1.2, 1.0, 1.1, 500],
              [1797062400, 1.0, 1.1, 0.9, 1.05, 600],
              [1797062200, 1.0, 1.05, 0.95, 1.0, 400], // <= minBlockTime - 120 -> stops pagination after 1 page
            ],
          },
        },
      }),
    };
  };

  const out = await fetchCalibrationOhlcv({
    events,
    maxCalls: 4,
    fetchImpl: mockFetch,
    apiKey: "cg-test-key-not-real",
    delayMs: 0,
  });

  assert.equal(fetchCount, 4);
  assert.equal(out.callsUsed, 4);
  assert.equal(out.budgetExhausted, true);
  assert.equal(out.poolCount, 4);
  for (const hdrs of seenHeaders) {
    assert.ok(hdrs.includes("x-cg-pro-api-key"));
    assert.ok(!hdrs.includes("x-cg-demo-api-key"));
  }
  for (const redir of seenRedirects) {
    assert.equal(redir, "error");
  }
});

test("sha256PlanFile is LF/CRLF invariant while rejecting 1-byte real content mutation", () => {
  const realPlanPath = path.resolve(import.meta.dirname, "..", "retest", "calibration_plan.md");
  const expectedRoot = "22c6f5feab1237ca6fb340ca6eef6a690c08516f06d9d262b45b8c79580b77e4";
  assert.equal(sha256PlanFile(realPlanPath), expectedRoot);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "parallax-plan-test-"));
  try {
    const lfText = fs.readFileSync(realPlanPath, "utf8").replace(/\r\n/g, "\n");
    const crlfText = lfText.replace(/\n/g, "\r\n");
    const lfPath = path.join(tmpDir, "plan-lf.md");
    const crlfPath = path.join(tmpDir, "plan-crlf.md");
    const editedPath = path.join(tmpDir, "plan-edited.md");

    fs.writeFileSync(lfPath, lfText, "utf8");
    fs.writeFileSync(crlfPath, crlfText, "utf8");
    fs.writeFileSync(editedPath, lfText.replace("Version", "Versi0n"), "utf8");

    assert.equal(sha256PlanFile(lfPath), expectedRoot);
    assert.equal(sha256PlanFile(crlfPath), expectedRoot);
    assert.notEqual(sha256PlanFile(editedPath), expectedRoot);

    const validChain = makeHashChain([{ type: "exclusion", reason: "zero_delta", sig: "sig1" }], expectedRoot);
    assert.throws(
      () => verifyAndParseHashChain(validChain, sha256PlanFile(editedPath)),
      /Hash chain break/
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
