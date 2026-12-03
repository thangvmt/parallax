#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const OUT_PATH = path.join(ROOT_DIR, "src", "data", "demo-token-checks.json");
const SNAP_PATH = path.join(
  ROOT_DIR,
  "src",
  "data",
  "reality-index-snapshot.json"
);
const PLACEHOLDER_KEY = "your_coingecko_pro_api_key_here";
const DEFAULT_BASE_URL = "https://pro-api.coingecko.com/api/v3";

const FEATURED_TOKENS = [
  "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx", // $STONK
  "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", // $Fartcoin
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
  const tmpDir = path.join(ROOT_DIR, "node_modules", ".parallax-tokdemo-tmp");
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
  const solanaHref = compile("src/lib/solana.ts", "solana.mjs");
  const forensics = await import(forensicsHref);
  const schemas = await import(schemasHref);
  const solana = await import(solanaHref);
  return {
    forensics,
    schemas,
    solana,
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
  const snap = JSON.parse(fs.readFileSync(SNAP_PATH, "utf8"));

  const { forensics, schemas, solana, cleanup } = await loadModules();
  const tokens = {};

  try {
    for (const tokenAddress of FEATURED_TOKENS) {
      const snapToken = snap.tokens.find((t) => t.tokenAddress === tokenAddress);
      if (!snapToken) {
        throw new Error(`Token ${tokenAddress} missing from snapshot`);
      }

      console.log(
        `[Demo Token Checks] Capturing ${snapToken.symbol} (${tokenAddress})...`
      );
      const encToken = encodeURIComponent(tokenAddress);
      const encPool = encodeURIComponent(snapToken.poolAddress);

      const [overviewRes, infoRes, holdersRes, tradesRes, searchRes, rpcRes] =
        await Promise.allSettled([
          cgGet(config, `/onchain/networks/solana/tokens/${encToken}`, {
            include: "top_pools",
          }),
          cgGet(config, `/onchain/networks/solana/tokens/${encToken}/info`),
          cgGet(
            config,
            `/onchain/networks/solana/tokens/${encToken}/top_holders`,
            { holders: 20 }
          ),
          cgGet(config, `/onchain/networks/solana/pools/${encPool}/trades`),
          cgGet(config, `/onchain/search/pools`, {
            query: snapToken.symbol,
            network: "solana",
            page: 1,
          }),
          solana.inspectSolanaAccount(tokenAddress, Date.now() + 5_000),
        ]);

      const extraXray = [];
      const tokenOverview =
        overviewRes.status === "fulfilled"
          ? schemas.validateTokenOverviewPayload(overviewRes.value.data)
          : null;
      if (tokenOverview && overviewRes.status === "fulfilled") {
        extraXray.push({
          label: "Token Market & Top Pools",
          endpoint: overviewRes.value.endpoint,
          latencyMs: overviewRes.value.latencyMs,
          fetchedAt: overviewRes.value.fetchedAt,
          docsUrl:
            "https://docs.coingecko.com/reference/token-data-contract-address",
          ok: true,
          note: "Zero-key demo snapshot (2026-12-03)",
        });
      }

      const tokenInfo =
        infoRes.status === "fulfilled"
          ? schemas.validateTokenInfoPayload(infoRes.value.data)
          : null;
      if (tokenInfo && infoRes.status === "fulfilled") {
        extraXray.push({
          label: "Token Security & GT Score",
          endpoint: infoRes.value.endpoint,
          latencyMs: infoRes.value.latencyMs,
          fetchedAt: infoRes.value.fetchedAt,
          docsUrl:
            "https://docs.coingecko.com/reference/token-info-contract-address",
          ok: true,
          note: "Zero-key demo snapshot (2026-12-03)",
        });
      }

      const topHolders =
        holdersRes.status === "fulfilled"
          ? schemas.validateTopHoldersPayload(holdersRes.value.data)
          : null;
      const poolTrades =
        tradesRes.status === "fulfilled"
          ? schemas.validatePoolTradesPayload(tradesRes.value.data)
          : null;
      if (poolTrades && tradesRes.status === "fulfilled") {
        extraXray.push({
          label: "Pool Recent Trades (Maker-Bot Check)",
          endpoint: tradesRes.value.endpoint,
          latencyMs: tradesRes.value.latencyMs,
          fetchedAt: tradesRes.value.fetchedAt,
          docsUrl: "https://docs.coingecko.com/reference/pool-trades-contract-address",
          ok: true,
          note: "Zero-key demo snapshot (2026-12-03)",
        });
      }

      const searchPools =
        searchRes.status === "fulfilled"
          ? schemas.validateMegafilterPayload(searchRes.value.data)
          : null;
      if (searchPools && searchRes.status === "fulfilled") {
        extraXray.push({
          label: "Solana Pool Search (Clone Check)",
          endpoint: searchRes.value.endpoint,
          latencyMs: searchRes.value.latencyMs,
          fetchedAt: searchRes.value.fetchedAt,
          docsUrl: "https://docs.coingecko.com/reference/search-pools",
          ok: true,
          note: "Zero-key demo snapshot (2026-12-03)",
        });
      }

      const rpcMintCheck =
        rpcRes.status === "fulfilled" && rpcRes.value.kind === "mint"
          ? {
              mintAuthorityPresent: rpcRes.value.mintAuthorityPresent,
              freezeAuthorityPresent: rpcRes.value.freezeAuthorityPresent,
            }
          : undefined;

      const summary = forensics.summarizeTokenAudit({
        tokenAddress,
        tokenOverview,
        tokenInfo,
        topHolders,
        topTraders: null,
        rpcMintCheck,
        poolTrades,
        searchPools,
      });

      // Keep fixture compact (~20-40KB total): prune unused heavy fields
      tokens[tokenAddress] = {
        capturedAt: new Date().toISOString(),
        marketCapUsd: summary.marketCapUsd,
        fdvUsd: summary.fdvUsd,
        gtScore: summary.safety.gtScore,
        gtVerified: summary.safety.gtVerified,
        mintAuthority: summary.safety.mintAuthority,
        freezeAuthority: summary.safety.freezeAuthority,
        isHoneypot: summary.safety.isHoneypot,
        holderCount: summary.safety.holderCount,
        devHoldingPct: summary.safety.devHoldingPct,
        nonLpTop10Pct: summary.safety.nonLpTop10Pct,
        poolTrades: poolTrades
          ? {
              data: poolTrades.data.map((item) => ({
                id: item.id,
                type: item.type,
                attributes: {
                  kind: item.attributes.kind,
                  block_timestamp: item.attributes.block_timestamp,
                  volume_in_usd: item.attributes.volume_in_usd,
                  tx_from_address: item.attributes.tx_from_address,
                  is_anomalous: Boolean(item.attributes.is_anomalous),
                },
              })),
            }
          : null,
        searchPools: searchPools
          ? {
              data: searchPools.data.slice(0, 15).map((p) => ({
                id: p.id,
                type: p.type,
                attributes: {
                  name: p.attributes.name,
                  reserve_in_usd: p.attributes.reserve_in_usd,
                  volume_usd: p.attributes.volume_usd,
                },
                relationships: p.relationships
                  ? { base_token: p.relationships.base_token }
                  : undefined,
              })),
            }
          : null,
        extraXray,
      };

      console.log(
        `  -> ${snapToken.symbol}: mc=${summary.marketCapUsd}, maker=${summary.preBuyChecks.makerBot.headline}, clones=${summary.preBuyChecks.cloneAndLiquidity.headline}`
      );
    }

    fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
    fs.writeFileSync(
      OUT_PATH,
      JSON.stringify({ snapshotAt: new Date().toISOString(), tokens }, null, 2),
      "utf8"
    );
    console.log(`Saved demo token checks -> ${OUT_PATH}`);
  } finally {
    cleanup();
  }
}

main().catch((err) => {
  console.error("Failed to capture demo token checks:", err.message);
  process.exitCode = 1;
});
