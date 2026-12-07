#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const VERIFIER_VERSION = "3.0.0";
const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const TMP_DIR = path.join(ROOT_DIR, "node_modules", ".parallax-retest");

const HERO_SURVIVOR = "3WxibuvNHxSfMY5mBXfzqmbA3svtKpWBUtCqan33PxJS";
const HERO_CAUTION = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
const HERO_RELAYER = "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51";
const NVDAX_MINT = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";

function sha256File(absPath) {
  const buf = fs.readFileSync(absPath);
  return createHash("sha256").update(buf).digest("hex");
}

function round1(val) {
  return Math.round(val * 10) / 10;
}

function medianSorted(sortedNums) {
  if (sortedNums.length === 0) return 0;
  const mid = Math.floor(sortedNums.length / 2);
  return sortedNums.length % 2 === 1
    ? sortedNums[mid]
    : round1((sortedNums[mid - 1] + sortedNums[mid]) / 2);
}

function emptyCohortAgg() {
  return {
    memecoin: { pools: 0, slots: 0, uncopyableSlots: 0, headlinePnlUsd: 0, uncopyablePnlUsd: 0, poolUncopyableSlotPcts: [] },
    protocol_alt: { pools: 0, slots: 0, uncopyableSlots: 0, headlinePnlUsd: 0, uncopyablePnlUsd: 0, poolUncopyableSlotPcts: [] },
    major_stable: { pools: 0, slots: 0, uncopyableSlots: 0, headlinePnlUsd: 0, uncopyablePnlUsd: 0, poolUncopyableSlotPcts: [] },
    tokenized_equity: { pools: 0, slots: 0, uncopyableSlots: 0, headlinePnlUsd: 0, uncopyablePnlUsd: 0, poolUncopyableSlotPcts: [] },
    memesExTrump: { pools: 0, slots: 0, uncopyableSlots: 0, headlinePnlUsd: 0, uncopyablePnlUsd: 0 },
  };
}

function summarizeCohortAgg(agg) {
  const m = agg.memecoin;
  const all30HeadlinePnlUsd =
    m.headlinePnlUsd +
    agg.protocol_alt.headlinePnlUsd +
    agg.major_stable.headlinePnlUsd +
    agg.tokenized_equity.headlinePnlUsd;
  const all30UncopyablePnlUsd =
    m.uncopyablePnlUsd +
    agg.protocol_alt.uncopyablePnlUsd +
    agg.major_stable.uncopyablePnlUsd +
    agg.tokenized_equity.uncopyablePnlUsd;
  const controlGroupHeadlinePnlUsd =
    agg.major_stable.headlinePnlUsd + agg.tokenized_equity.headlinePnlUsd;

  return {
    memes17: {
      pools: m.pools,
      slots: m.slots,
      uncopyableSlots: m.uncopyableSlots,
      uncopyablePnlPct: round1((m.uncopyablePnlUsd / m.headlinePnlUsd) * 100),
      uncopyableSlotPct: round1((m.uncopyableSlots / m.slots) * 100),
      medianPoolUncopyableSlotPct: medianSorted([...m.poolUncopyableSlotPcts].sort((a, b) => a - b)),
      exTrumpPools: agg.memesExTrump.pools,
      exTrumpUncopyablePnlPct: round1(
        (agg.memesExTrump.uncopyablePnlUsd / agg.memesExTrump.headlinePnlUsd) * 100
      ),
    },
    all30: {
      pools:
        m.pools +
        agg.protocol_alt.pools +
        agg.major_stable.pools +
        agg.tokenized_equity.pools,
      slots:
        m.slots +
        agg.protocol_alt.slots +
        agg.major_stable.slots +
        agg.tokenized_equity.slots,
      uncopyablePnlPct: round1((all30UncopyablePnlUsd / all30HeadlinePnlUsd) * 100),
      bridgedStableEquityDenominatorSharePct: round1(
        (controlGroupHeadlinePnlUsd / all30HeadlinePnlUsd) * 100
      ),
    },
  };
}

function transpileFile(relPath, outName, transforms = []) {
  let code = fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
  for (const [pattern, replacement] of transforms) {
    code = code.replace(pattern, replacement);
  }
  const js = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const outPath = path.join(TMP_DIR, outName);
  fs.writeFileSync(outPath, js, "utf8");
  return new URL(`file:///${outPath.replace(/\\/g, "/")}`).href;
}

async function runVerification() {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  try {
    const nextServerStub = `
class NextResponse {
  static json(body, init = {}) {
    return { status: init.status ?? 200, body, headers: new Map() };
  }
}
`;
    const rateLimitHref = transpileFile("src/lib/rate-limit.ts", "rate-limit.mjs", [
      [/import\s+\{\s*type\s+NextRequest,\s*NextResponse\s*\}\s+from\s+"next\/server";/, nextServerStub],
    ]);
    const forensicsHref = transpileFile("src/lib/forensics.ts", "forensics.mjs");
    const exportHref = transpileFile("src/lib/export-receipt.ts", "export-receipt.mjs", [
      [/from\s+"\.\/forensics"/g, 'from "./forensics.mjs"'],
    ]);
    const solanaHref = transpileFile("src/lib/solana.ts", "solana.mjs", [
      [/from\s+"\.\/rate-limit";/g, 'from "./rate-limit.mjs";'],
    ]);

    void rateLimitHref;
    const forensics = await import(forensicsHref);
    const exportLib = await import(exportHref);
    const solana = await import(solanaHref);

    const snapshotPath = path.join(ROOT_DIR, "src", "data", "reality-index-snapshot.json");
    const demoWalletsPath = path.join(ROOT_DIR, "src", "data", "demo-wallets.json");
    const snapshotSha256 = sha256File(snapshotPath);
    const demoWalletsSha256 = sha256File(demoWalletsPath);

    const snapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf8"));
    const demoWallets = JSON.parse(fs.readFileSync(demoWalletsPath, "utf8"));

    // 1. Re-sum Dec 3 pinned baseline AND run fresh classifyTopTrader across all 600 rows
    let totalSlots = 0;
    let registryReclassifiedCount = 0;
    let knownBotsCaughtCount = 0;
    let knownRelayerRelabeledCount = 0;
    let unexplainedDriftCount = 0;

    const baselineAgg = emptyCohortAgg();
    const currentAgg = emptyCohortAgg();

    for (const tok of snapshot.tokens) {
      const cohortTag = forensics.classifyTokenAssetProfile(tok.tokenAddress).cohortTag;
      const bBucket = baselineAgg[cohortTag];
      const cBucket = currentAgg[cohortTag];
      bBucket.pools += 1;
      cBucket.pools += 1;

      let bHuman = 0;
      let bHead = 0;
      let bUnc = 0;
      let cHuman = 0;
      let cHead = 0;
      let cUnc = 0;

      for (let i = 0; i < tok.traders.length; i += 1) {
        const stored = tok.traders[i];
        totalSlots += 1;

        bHead += stored.realizedPnlUsd;
        if (stored.copyable) {
          bHuman += 1;
        } else {
          bUnc += stored.realizedPnlUsd;
        }

        const rawRow = {
          address: stored.address,
          realized_pnl_usd: stored.realizedPnlUsd,
          unrealized_pnl_usd: stored.unrealizedPnlUsd,
          token_balance: stored.tokenBalance,
          average_buy_price_usd: stored.avgBuyPriceUsd,
          average_sell_price_usd: stored.avgSellPriceUsd,
          total_buy_count: stored.buyCount,
          total_sell_count: stored.sellCount,
          total_buy_token_amount: stored.boughtTokens,
          total_sell_token_amount: stored.soldTokens,
          total_buy_usd: stored.totalBuyUsd,
          total_sell_usd: stored.totalSellUsd,
        };
        const recomputed = forensics.classifyTopTrader(rawRow, tok.spotPriceUsd, stored.rank ?? i + 1);
        cHead += recomputed.realizedPnlUsd;
        if (recomputed.copyable) {
          cHuman += 1;
        } else {
          cUnc += recomputed.realizedPnlUsd;
        }

        if (recomputed.category !== stored.category || recomputed.copyable !== stored.copyable) {
          if (forensics.KNOWN_AUTOMATED_BOTS[stored.address]) {
            registryReclassifiedCount += 1;
            knownBotsCaughtCount += 1;
          } else if (forensics.KNOWN_SOLANA_RELAYERS[stored.address]) {
            registryReclassifiedCount += 1;
            knownRelayerRelabeledCount += 1;
          } else {
            unexplainedDriftCount += 1;
          }
        }
      }

      const poolSlots = tok.traders.length;
      const bUncSlots = poolSlots - bHuman;
      const bUncSlotPct = Math.round((bUncSlots / poolSlots) * 100);
      bBucket.slots += poolSlots;
      bBucket.uncopyableSlots += bUncSlots;
      bBucket.headlinePnlUsd += bHead;
      bBucket.uncopyablePnlUsd += bUnc;
      bBucket.poolUncopyableSlotPcts.push(bUncSlotPct);

      const cUncSlots = poolSlots - cHuman;
      const cUncSlotPct = Math.round((cUncSlots / poolSlots) * 100);
      cBucket.slots += poolSlots;
      cBucket.uncopyableSlots += cUncSlots;
      cBucket.headlinePnlUsd += cHead;
      cBucket.uncopyablePnlUsd += cUnc;
      cBucket.poolUncopyableSlotPcts.push(cUncSlotPct);

      if (cohortTag === "memecoin" && tok.symbol !== "TRUMP") {
        baselineAgg.memesExTrump.pools += 1;
        baselineAgg.memesExTrump.slots += poolSlots;
        baselineAgg.memesExTrump.uncopyableSlots += bUncSlots;
        baselineAgg.memesExTrump.headlinePnlUsd += bHead;
        baselineAgg.memesExTrump.uncopyablePnlUsd += bUnc;

        currentAgg.memesExTrump.pools += 1;
        currentAgg.memesExTrump.slots += poolSlots;
        currentAgg.memesExTrump.uncopyableSlots += cUncSlots;
        currentAgg.memesExTrump.headlinePnlUsd += cHead;
        currentAgg.memesExTrump.uncopyablePnlUsd += cUnc;
      }
    }

    assert.equal(totalSlots, 600, `Expected 600 trader slots, got ${totalSlots}`);
    assert.equal(unexplainedDriftCount, 0, `Expected 0 unexplained drift across 600 slots, got ${unexplainedDriftCount}`);
    assert.equal(registryReclassifiedCount, 23);
    assert.equal(knownBotsCaughtCount, 22);
    assert.equal(knownRelayerRelabeledCount, 1);

    const baselineSummary = summarizeCohortAgg(baselineAgg);
    const currentSummary = summarizeCohortAgg(currentAgg);

    // Assert Dec 3 Baseline matches UI Overview / Reality Index exactly
    assert.equal(baselineSummary.memes17.pools, 17);
    assert.equal(baselineSummary.memes17.uncopyablePnlPct, 89.3);
    assert.equal(baselineSummary.memes17.uncopyableSlotPct, 73.2);
    assert.equal(baselineSummary.memes17.medianPoolUncopyableSlotPct, 75);
    assert.equal(baselineSummary.memes17.exTrumpUncopyablePnlPct, 88.8);
    assert.equal(baselineSummary.all30.uncopyablePnlPct, 95.1);

    // Assert Current Classifier Re-Run (after KNOWN_AUTOMATED_BOTS + KNOWN_SOLANA_RELAYERS registry updates)
    assert.equal(currentSummary.memes17.pools, 17);
    assert.equal(currentSummary.memes17.uncopyablePnlPct, 89.7);
    assert.equal(currentSummary.memes17.uncopyableSlotPct, 79.7);
    assert.equal(currentSummary.memes17.uncopyableSlots, 271);
    assert.ok(currentSummary.memes17.medianPoolUncopyableSlotPct >= 75);
    assert.equal(currentSummary.memes17.exTrumpUncopyablePnlPct, 90);
    assert.equal(currentSummary.all30.uncopyablePnlPct, 95.3);

    // 2. Genuine poolFlow1m bucket recomputation from raw replays of #1 Showdown wallet
    const heroAudit = demoWallets.wallets[HERO_SURVIVOR]?.audit;
    const cautionAudit = demoWallets.wallets[HERO_CAUTION]?.audit;
    const relayerAudit = demoWallets.wallets[HERO_RELAYER]?.audit;
    assert.ok(heroAudit && cautionAudit && relayerAudit, "All 3 showdown snapshots must exist");

    const buckets = forensics.summarizePoolFlowBuckets(heroAudit.replays);
    const maxOrder10PctUsd = forensics.estimateSafeCopySizeUsd(buckets.medianExternalVolUsd);
    const cap25 = forensics.evaluateCopySizeCapacity(25, buckets.medianExternalVolUsd, buckets.bucketCount);
    const cap1000 = forensics.evaluateCopySizeCapacity(1000, buckets.medianExternalVolUsd, buckets.bucketCount);

    assert.equal(heroAudit.copyabilityScore, 90);
    assert.equal(buckets.bucketCount, 10);
    assert.equal(buckets.medianExternalVolUsd, 352.56);
    assert.equal(buckets.zeroExternalFlowBuckets, 1);
    assert.equal(maxOrder10PctUsd, 35);
    assert.equal(cap1000.status, "exceeds");
    assert.equal(cap1000.shareOf1mVolPct, 283.6);
    assert.equal(cap25.status, "ok");
    assert.equal(cap25.shareOf1mVolPct, 7.1);

    // 3. Guard invariants: relayer rejection, transfer-funded caution, omitted resolution fail-closed
    assert.equal(relayerAudit.copyabilityScore, 12);
    assert.match(relayerAudit.verdictLabel, /Relayer/i);
    assert.equal(cautionAudit.copyabilityScore, 45);
    assert.match(cautionAudit.verdictLabel, /Transfer-Funded/i);

    const legacyMetaAudit = structuredClone(cautionAudit);
    const preset180 = legacyMetaAudit.latencyPresets.find((p) => p.delaySec === 180);
    assert.ok(preset180);
    preset180.modeledCount = 10;
    delete preset180.exactCandleCount;
    delete preset180.carryForwardCount;

    const legacyCsv = exportLib.buildCompareCsv(
      forensics.rankComparedWallets([legacyMetaAudit], 180),
      new Map([[legacyMetaAudit.walletAddress, legacyMetaAudit]]),
      180,
      1000,
      { mode: "snapshot" }
    );
    assert.match(legacyCsv, /,10,,,8,8\b/);
    const legacyJson = JSON.parse(
      exportLib.buildCompareJson(
        forensics.rankComparedWallets([legacyMetaAudit], 180),
        new Map([[legacyMetaAudit.walletAddress, legacyMetaAudit]]),
        180,
        1000,
        { mode: "snapshot" }
      )
    );
    assert.equal(legacyJson.entries[0].horizonExactTxs, null);
    assert.equal(legacyJson.entries[0].horizonCarryFwdTxs, null);

    // 4. $NVDAx Token-2022 scaledUiAmountConfig 1.00282x fixture
    const prevFetch = globalThis.fetch;
    let nvdaxMintInspect;
    try {
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              value: {
                executable: false,
                owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
                data: {
                  parsed: {
                    type: "mint",
                    info: {
                      decimals: 8,
                      mintAuthority: "S7vYFFWH6BjJyEsdrPQpqpYTqLTrPRK6KW3VwsJuRaS",
                      freezeAuthority: "S7vYFFWH6BjJyEsdrPQpqpYTqLTrPRK6KW3VwsJuRaS",
                      extensions: [
                        {
                          extension: "scaledUiAmountConfig",
                          state: {
                            multiplier: "1.0017",
                            newMultiplier: "1.00282",
                            newMultiplierEffectiveTimestamp: 1700000000,
                          },
                        },
                      ],
                    },
                  },
                },
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      nvdaxMintInspect = await solana.inspectSolanaAccount(NVDAX_MINT);
    } finally {
      globalThis.fetch = prevFetch;
    }

    assert.equal(nvdaxMintInspect.tokenExtensions?.scaledUiAmount, true);
    assert.equal(nvdaxMintInspect.tokenExtensions?.scaledUiAmountMultiplier, 1.00282);

    const nvdaxRwaSummary = forensics.buildRwaBenchmarkSummary(
      {
        id: "nvidia",
        name: "NVIDIA",
        symbol: "NVDA",
        asset_type: "stock",
        tokenized_market_data: {
          current_price: 134.2116,
          market_cap: 350000000,
          total_volume: 95000000,
        },
        perps_market_data: { volume_24h: 1900000000, open_interest_24h: 840000000 },
        tokens: [
          { id: "nvda-xstock", issuer_details: { id: "xstocks", name: "xStocks" } },
          { id: "nvda-ondo", issuer_details: { id: "ondo", name: "Ondo Finance" } },
          { id: "nvda-dup", issuer_details: { id: "xstocks", name: "xStocks" } },
        ],
      },
      134.59,
      nvdaxMintInspect.tokenExtensions?.scaledUiAmountMultiplier
    );

    assert.ok(nvdaxRwaSummary);
    assert.equal(nvdaxRwaSummary.issuerCount, 2);
    assert.equal(nvdaxRwaSummary.tokenListingsCount, 3);
    assert.equal(nvdaxRwaSummary.scaledUiAmountMultiplier, 1.00282);
    assert.equal(nvdaxRwaSummary.rawPremiumVsGlobalPct, 0.28);
    assert.equal(nvdaxRwaSummary.premiumVsGlobalPct, 0);

    // Optional live RPC check (--rpc): zero CoinGecko calls
    let liveRpcSpotCheck = null;
    if (process.argv.includes("--rpc")) {
      const liveMint = await solana.inspectSolanaAccount(NVDAX_MINT);
      liveRpcSpotCheck = {
        mint: NVDAX_MINT,
        kind: liveMint.kind,
        rpcErrored: liveMint.rpcErrored,
        scaledUiAmountMultiplier: liveMint.tokenExtensions?.scaledUiAmountMultiplier ?? null,
      };
    }

    const results = {
      verifierVersion: VERIFIER_VERSION,
      mode: "offline_recomputation",
      coingeckoCallsMade: 0,
      inputs: {
        realityIndexSnapshot: {
          path: "src/data/reality-index-snapshot.json",
          snapshotAt: snapshot.meta.snapshotAt,
          sha256: snapshotSha256,
        },
        demoWalletsSnapshot: {
          path: "src/data/demo-wallets.json",
          snapshotAt: demoWallets.snapshotAt,
          sha256: demoWalletsSha256,
        },
      },
      reclassification600: {
        totalPools: snapshot.tokens.length,
        totalSlots,
        unexplainedDriftCount,
        registryReclassifiedCount,
        knownBotsCaughtCount,
        knownRelayerRelabeledCount,
        dec3PinnedBaseline: baselineSummary,
        currentClassifierReRun: currentSummary,
      },
      showdownVerification: {
        heroSurvivor: {
          address: HERO_SURVIVOR,
          copyabilityScore: heroAudit.copyabilityScore,
          verdictLabel: heroAudit.verdictLabel,
          bucketCount: buckets.bucketCount,
          medianExternalVolUsd: buckets.medianExternalVolUsd,
          zeroExternalFlowBuckets: buckets.zeroExternalFlowBuckets,
          maxOrder10PctUsd,
          at25Usd: { status: cap25.status, shareOf1mVolPct: cap25.shareOf1mVolPct },
          at1000Usd: { status: cap1000.status, shareOf1mVolPct: cap1000.shareOf1mVolPct },
        },
        cautionWallet: {
          address: HERO_CAUTION,
          copyabilityScore: cautionAudit.copyabilityScore,
          verdictLabel: cautionAudit.verdictLabel,
        },
        relayerWallet: {
          address: HERO_RELAYER,
          copyabilityScore: relayerAudit.copyabilityScore,
          verdictLabel: relayerAudit.verdictLabel,
        },
        legacyOmittedMetaFailClosed: {
          horizonExactTxsJson: legacyJson.entries[0].horizonExactTxs,
          horizonCarryFwdTxsJson: legacyJson.entries[0].horizonCarryFwdTxs,
        },
      },
      nvdaxToken2022Fixture: {
        mint: NVDAX_MINT,
        syntheticCodePathFixture: true,
        inputsHandWritten: true,
        scope: "wrapper_vs_coingecko_tokenized_composite",
        scaledUiAmountMultiplier: nvdaxRwaSummary.scaledUiAmountMultiplier,
        rawPremiumVsGlobalPct: nvdaxRwaSummary.rawPremiumVsGlobalPct,
        adjustedPremiumVsGlobalPct: nvdaxRwaSummary.premiumVsGlobalPct,
        issuerCount: nvdaxRwaSummary.issuerCount,
        tokenListingsCount: nvdaxRwaSummary.tokenListingsCount,
      },
      allChecksPassed: true,
    };

    const retestDir = path.join(ROOT_DIR, "retest");
    fs.mkdirSync(retestDir, { recursive: true });
    fs.writeFileSync(
      path.join(retestDir, "results.json"),
      `${JSON.stringify(results, null, 2)}\n`,
      "utf8"
    );

    const md = `# Parallax Deterministic Retest Proof (v${VERIFIER_VERSION})

- **Mode:** Offline deterministic recomputation (\`0\` CoinGecko calls; \`0\` default RPC calls)
- **Command:** \`npm run verify:retest\`
- **Input Snapshot 1:** \`src/data/reality-index-snapshot.json\` (captured \`${snapshot.meta.snapshotAt}\`, SHA-256 \`${snapshotSha256}\`)
- **Input Snapshot 2:** \`src/data/demo-wallets.json\` (captured \`${demoWallets.snapshotAt}\`, SHA-256 \`${demoWalletsSha256}\`)

## 1. Re-Classification of All 600 Top-Trader Slots (\`classifyTopTrader\`)

- **Pools Re-Classified:** ${snapshot.tokens.length} pools / ${totalSlots} trader slots
- **Unexplained Drift Across 600 Slots:** \`${unexplainedDriftCount}\`
- **Post-Dec-3 Registry Reconciliation:** \`${registryReclassifiedCount}\` stored rows updated cleanly by current classifier: \`${knownBotsCaughtCount}\` previously-\`HUMAN_COPYABLE\` multi-token/burst bots caught via \`KNOWN_AUTOMATED_BOTS\` (already excluded in the Watchlist screen) + \`${knownRelayerRelabeledCount}\` relayer normalization (\`CARDS\` \`AgmLJBMD\` moved from \`PRICE_ANOMALY_ROUTER\` to \`HFT_BOT\`, both non-copyable).

| Run | Memecoins (17) Uncopyable PnL | Memecoins Uncopyable Slots | Median Pool (Slots) | Ex-\`$TRUMP\` (16) PnL | All 30 Pools Uncopyable PnL |
|---|---:|---:|---:|---:|---:|
| **Dec 3 Pinned Baseline (Conservative)** | **${baselineSummary.memes17.uncopyablePnlPct}%** | **${baselineSummary.memes17.uncopyableSlotPct}%** | **${baselineSummary.memes17.medianPoolUncopyableSlotPct}%** | **${baselineSummary.memes17.exTrumpUncopyablePnlPct}%** | ${baselineSummary.all30.uncopyablePnlPct}% (${baselineSummary.all30.bridgedStableEquityDenominatorSharePct}% bridged/stable/xStocks control group) |
| **Current Classifier Re-Run (\`classifyTopTrader\`)** | **${currentSummary.memes17.uncopyablePnlPct}%** | **${currentSummary.memes17.uncopyableSlotPct}%** (${currentSummary.memes17.uncopyableSlots}/${currentSummary.memes17.slots}) | **${currentSummary.memes17.medianPoolUncopyableSlotPct}%** | **${currentSummary.memes17.exTrumpUncopyablePnlPct}%** | ${currentSummary.all30.uncopyablePnlPct}% |

## 2. Showdown Flow Buckets & Guard Invariants

- **#1 Survivor (\`${HERO_SURVIVOR}\`):**
  - Copyability Score: **${heroAudit.copyabilityScore}/100** (\`${heroAudit.verdictLabel}\`)
  - Re-computed minute buckets: **${buckets.bucketCount}** buckets, median external flow **$${buckets.medianExternalVolUsd.toFixed(2)}/min**, **$0-external-flow buckets:** **${buckets.zeroExternalFlowBuckets}** of ${buckets.bucketCount}
  - Heuristic 10% ceiling: \`floor(10% * $${buckets.medianExternalVolUsd.toFixed(2)}) = $${maxOrder10PctUsd}/order\`
  - At **$1,000**: **${cap1000.shareOf1mVolPct}%** of 1m flow (\`${cap1000.status}\`)
  - At **$25**: **${cap25.shareOf1mVolPct}%** of 1m flow (\`${cap25.status}\`)
- **#2 Caution (\`${HERO_CAUTION}\`):** **${cautionAudit.copyabilityScore}/100** (\`${cautionAudit.verdictLabel}\`)
- **#3 Relayer (\`${HERO_RELAYER}\`):** **${relayerAudit.copyabilityScore}/100** (\`${relayerAudit.verdictLabel}\`)
- **Legacy Metadata Fail-Closed Guard:** Omitting optional \`exactCandleCount\` / \`carryForwardCount\` exports \`null\` JSON and empty CSV cells instead of \`0\` or \`Verified\`.

## 3. Token-2022 \`$NVDAx\` Rebasing Multiplier: Synthetic Code-Path Fixture (Inputs Hand-Written, Not Market Data)

- **Mint:** \`${NVDAX_MINT}\` (hand-written synthetic test inputs verifying code-path math, not live market quotes)
- **Scope:** Solana \`xStocks\` wrapper price vs. CoinGecko \`tokenized_market_data\` composite
- **Parsed \`scaledUiAmountConfig\` Multiplier:** \`${nvdaxRwaSummary.scaledUiAmountMultiplier}x\`
- **Raw Dispersion vs. Composite:** \`+${nvdaxRwaSummary.rawPremiumVsGlobalPct}%\` -> **Normalized Dispersion:** \`${nvdaxRwaSummary.premiumVsGlobalPct}%\` (${nvdaxRwaSummary.issuerCount} deduplicated issuers across ${nvdaxRwaSummary.tokenListingsCount} listings)
`;
    fs.writeFileSync(path.join(retestDir, "RESULTS.md"), md, "utf8");

    console.log(
      JSON.stringify(
        {
          ok: true,
          slotsVerified: totalSlots,
          unexplainedDriftCount,
          registryReclassifiedCount,
          baselineMemes17Pct: baselineSummary.memes17.uncopyablePnlPct,
          currentMemes17Pct: currentSummary.memes17.uncopyablePnlPct,
          heroBuckets: buckets.bucketCount,
          heroZeroBuckets: buckets.zeroExternalFlowBuckets,
          heroMaxOrderUsd: maxOrder10PctUsd,
          ...(liveRpcSpotCheck ? { liveRpcSpotCheck } : {}),
        },
        null,
        2
      )
    );
  } finally {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

runVerification().catch((err) => {
  console.error("RETEST_FAILED:", err);
  process.exit(1);
});
