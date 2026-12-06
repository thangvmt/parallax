#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const OUT_PATH = path.join(ROOT_DIR, "src", "data", "demo-wallets.json");
const SNAP_PATH = path.join(
  ROOT_DIR,
  "src",
  "data",
  "reality-index-snapshot.json"
);
const PLACEHOLDER_KEY = "your_coingecko_pro_api_key_here";
const DEFAULT_BASE_URL = "https://pro-api.coingecko.com/api/v3";

const DEMO_WALLETS = [
  {
    address: "AEtL29wgARtujVynpgoDtUMLvM7NmZ6WALcjD2NjU8Dk",
    tag: "Human Trader Candidate (#10 $STONK — Narrow Sample)",
  },
  {
    address: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
    tag: "Human Whale Candidate (#6 $STONK)",
  },
  {
    address: "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
    tag: "FOMO App Relayer Co-Signer (10/30 pools)",
  },
];

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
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

async function loadModules() {
  const tmpDir = path.join(ROOT_DIR, "node_modules", ".parallax-demo-tmp");
  fs.mkdirSync(tmpDir, { recursive: true });

  const compile = (relPath, outName) => {
    const src = fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
    let js = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    js = js.replace(/from "\.\/forensics";/g, 'from "./forensics.mjs";');
    const outPath = path.join(tmpDir, outName);
    fs.writeFileSync(outPath, js, "utf8");
    return new URL(`file:///${outPath.replace(/\\/g, "/")}`).href;
  };

  const forensicsHref = compile("src/lib/forensics.ts", "forensics.mjs");
  const schemasHref = compile("src/lib/schemas.ts", "schemas.mjs");
  const forensics = await import(forensicsHref);
  const schemas = await import(schemasHref);
  return {
    forensics,
    schemas,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function cgGet(config, endpointPath, searchParams = {}) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (v !== undefined && v !== null && String(v) !== "") {
      params.set(k, String(v));
    }
  }
  const qs = params.toString();
  const endpoint = qs ? `${endpointPath}?${qs}` : endpointPath;
  const startedAt = Date.now();

  for (let attempt = 0; attempt < 2; attempt += 1) {
    await sleep(300);
    const res = await fetch(`${config.baseUrl}${endpoint}`, {
      method: "GET",
      redirect: "error",
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": config.apiKey,
      },
      signal: AbortSignal.timeout(18_000),
    });
    if (res.ok) {
      const data = await res.json();
      return {
        data,
        endpoint,
        fetchedAt: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      };
    }
    if (attempt === 0 && (res.status === 429 || res.status >= 500)) {
      await sleep(1_200);
      continue;
    }
    throw new Error(`HTTP ${res.status} on ${endpoint}`);
  }
  throw new Error(`Exhausted retries on ${endpoint}`);
}

async function main() {
  loadEnvFile(path.join(ROOT_DIR, ".env.local"));
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  if (!apiKey || apiKey === PLACEHOLDER_KEY) {
    throw new Error("Missing COINGECKO_API_KEY in .env.local");
  }
  const baseUrl = (
    process.env.COINGECKO_API_BASE_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  const config = { apiKey, baseUrl };

  const { forensics, schemas, cleanup } = await loadModules();
  const snap = fs.existsSync(SNAP_PATH)
    ? JSON.parse(fs.readFileSync(SNAP_PATH, "utf8"))
    : null;
  const wallets = {};

  function resolveKnownOperator(addr) {
    if (forensics.KNOWN_SOLANA_RELAYERS?.[addr]) {
      return forensics.KNOWN_SOLANA_RELAYERS[addr];
    }
    const offender = snap?.crossTokenRepeatOffenders?.find(
      (r) =>
        r.address === addr &&
        r.tokenCount >= 2 &&
        r.dominantCategory !== "HUMAN_COPYABLE"
    );
    if (!offender) return null;
    return {
      label: offender.knownLabel || "Multi-Pool Bot Operator",
      kind: offender.knownLabel?.toLowerCase().includes("relayer")
        ? "app_relayer"
        : "repeat_bot",
      canUnmaskRelayer: Boolean(
        offender.knownLabel?.toLowerCase().includes("relayer")
      ),
      poolCount: offender.tokenCount,
      totalSwaps: offender.totalTradesAcrossTokens,
    };
  }

  try {
    for (const item of DEMO_WALLETS) {
      const addr = item.address;
      const enc = encodeURIComponent(addr);
      console.log(`[Demo Wallets] Auditing ${item.tag} (${addr})...`);

      const [pnlRaw, tradesRaw, transfersRaw, balancesRaw] =
        await Promise.allSettled([
          cgGet(config, `/onchain/wallets/${enc}/pnl`, {
            networks: "solana",
            sort: "total_buy_usd_desc",
            per_page: 30,
          }),
          cgGet(config, `/onchain/networks/solana/wallets/${enc}/trades`),
          cgGet(config, `/onchain/networks/solana/wallets/${enc}/transfers`),
          cgGet(config, `/onchain/wallets/${enc}/balances`, {
            networks: "solana",
            per_page: 50,
          }),
        ]);

      const snapshotDateTag = new Date().toISOString().slice(0, 10);
      const xray = [];
      let pnlStatus = "error";
      let walletPnl = null;
      if (pnlRaw.status === "fulfilled") {
        walletPnl = schemas.validateWalletPnlPayload(pnlRaw.value.data);
        if (walletPnl) {
          pnlStatus = "ok";
          xray.push({
            label: "Wallet Lifetime PnL",
            endpoint: pnlRaw.value.endpoint,
            latencyMs: pnlRaw.value.latencyMs,
            fetchedAt: pnlRaw.value.fetchedAt,
            docsUrl: "https://docs.coingecko.com/reference/wallet-pnl",
            ok: true,
            note: `Zero-key demo snapshot (${snapshotDateTag})`,
          });
        } else {
          pnlStatus = "invalid_schema";
        }
      }

      let tradesStatus = "error";
      let walletTrades = null;
      if (tradesRaw.status === "fulfilled") {
        walletTrades = schemas.validateWalletTradesPayload(
          tradesRaw.value.data
        );
        if (walletTrades) {
          tradesStatus = "ok";
          xray.push({
            label: "Wallet DEX Trades",
            endpoint: tradesRaw.value.endpoint,
            latencyMs: tradesRaw.value.latencyMs,
            fetchedAt: tradesRaw.value.fetchedAt,
            docsUrl: "https://docs.coingecko.com/reference/wallet-trades",
            ok: true,
            note: `Zero-key demo snapshot (${snapshotDateTag})`,
          });
        } else {
          tradesStatus = "invalid_schema";
        }
      }

      let transfersStatus = "error";
      let walletTransfers = null;
      if (transfersRaw.status === "fulfilled") {
        walletTransfers = schemas.validateWalletTransfersPayload(
          transfersRaw.value.data
        );
        if (walletTransfers) {
          transfersStatus = "ok";
          xray.push({
            label: "Wallet Token Transfers",
            endpoint: transfersRaw.value.endpoint,
            latencyMs: transfersRaw.value.latencyMs,
            fetchedAt: transfersRaw.value.fetchedAt,
            docsUrl:
              "https://docs.coingecko.com/reference/wallet-token-transfers",
            ok: true,
            note: `Zero-key demo snapshot (${snapshotDateTag})`,
          });
        } else {
          transfersStatus = "invalid_schema";
        }
      }

      let balancesStatus = "error";
      let walletBalances = null;
      if (balancesRaw.status === "fulfilled") {
        walletBalances = schemas.validateWalletBalancesPayload(
          balancesRaw.value.data
        );
        if (walletBalances) {
          balancesStatus = "ok";
          xray.push({
            label: "Wallet Token Balances",
            endpoint: balancesRaw.value.endpoint,
            latencyMs: balancesRaw.value.latencyMs,
            fetchedAt: balancesRaw.value.fetchedAt,
            docsUrl:
              "https://docs.coingecko.com/reference/wallet-token-balances",
            ok: true,
            note: `Zero-key demo snapshot (${snapshotDateTag})`,
          });
        } else {
          balancesStatus = "invalid_schema";
        }
      }

      const rawTrades = walletTrades?.data ?? [];
      const targetWindows = forensics.selectPrimaryOhlcvWindows(rawTrades, 8);
      const requestedPools = Array.from(
        new Set(targetWindows.map((w) => w.poolAddress))
      );

      const ohlcvByPool = {};
      const succeededPools = new Set();
      const failedPools = new Set();
      for (const win of targetWindows) {
        const pool = win.poolAddress;
        try {
          const oRes = await cgGet(
            config,
            `/onchain/networks/solana/pools/${encodeURIComponent(pool)}/ohlcv/minute`,
            {
              aggregate: 1,
              limit: 1000,
              before_timestamp: win.beforeTimestamp,
              include_empty_intervals: "true",
            }
          );
          const validated = schemas.validatePoolOhlcvPayload(oRes.data);
          if (validated) {
            ohlcvByPool[pool] = forensics.mergeOhlcvPoolData(
              ohlcvByPool[pool],
              validated
            );
            succeededPools.add(pool);
            xray.push({
              label: `Pool 1m OHLCV (${pool.slice(0, 4)}...${pool.slice(-4)})`,
              endpoint: oRes.endpoint,
              latencyMs: oRes.latencyMs,
              fetchedAt: oRes.fetchedAt,
              docsUrl:
                "https://docs.coingecko.com/reference/pool-ohlcv-contract-address",
              ok: true,
              note: "Pre-verified showdown snapshot",
            });
          } else {
            failedPools.add(pool);
          }
        } catch {
          failedPools.add(pool);
        }
      }
      const ohlcvErroredPools = Array.from(failedPools).filter(
        (p) => !succeededPools.has(p)
      ).length;

      const audit = forensics.simulateWalletCopyLatency({
        walletAddress: addr,
        walletPnl,
        walletTrades,
        walletTransfers,
        walletBalances,
        ohlcvByPool,
        knownOperator: resolveKnownOperator(addr),
        fetchedAt: new Date().toISOString(),
        sourceStatus: {
          pnl: pnlStatus,
          trades: tradesStatus,
          transfers: transfersStatus,
          balances: balancesStatus,
          ohlcvRequested: requestedPools.length,
          ohlcvRequestedPools: requestedPools,
          ohlcvErroredPools,
          ohlcvSkippedBudget: false,
        },
      });

      wallets[addr] = { audit, xray };
      console.log(
        `  -> ${addr.slice(0, 6)}...: score=${audit.copyabilityScore} (${audit.verdictLabel}), ohlcv=${audit.ohlcvMatchedTrades}, unmeasured=${audit.unmeasuredTrades}, modeled=${audit.modeledTrades}, degraded=${audit.coverage.degraded}`
      );
    }

    fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
    fs.writeFileSync(
      OUT_PATH,
      JSON.stringify({ snapshotAt: new Date().toISOString(), wallets }, null, 2),
      "utf8"
    );
    console.log(`Saved demo wallets -> ${OUT_PATH}`);
  } finally {
    cleanup();
  }
}

main().catch((err) => {
  console.error("Failed to capture demo wallets:", err.message);
  process.exitCode = 1;
});
