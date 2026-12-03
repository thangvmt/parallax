#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const PLACEHOLDER_KEY = "your_coingecko_pro_api_key_here";
const DEFAULT_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const WRAPPED_SOL_MINT = "So11111111111111111111111111111111111111112";
const REQUEST_TIMEOUT_MS = 15_000;
const POLITE_DELAY_MS = 250;

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function summarizePayload(payload) {
  if (Array.isArray(payload)) {
    return {
      shape: "array",
      length: payload.length,
      firstItem: payload[0] ?? null,
    };
  }
  if (payload && typeof payload === "object") {
    const keys = Object.keys(payload);
    const dataField = payload.data;
    return {
      shape: "object",
      topLevelKeys: keys,
      dataType: Array.isArray(dataField)
        ? `array(${dataField.length})`
        : typeof dataField,
      sample: Array.isArray(dataField)
        ? (dataField[0] ?? null)
        : (dataField ?? payload),
    };
  }
  return { shape: typeof payload, value: payload };
}

function extractFirstPoolAndToken(megafilterJson) {
  const firstPool = Array.isArray(megafilterJson?.data)
    ? megafilterJson.data[0]
    : null;
  if (!firstPool) {
    return { poolAddress: null, tokenAddress: null };
  }

  const poolAddress =
    firstPool?.attributes?.address ??
    (typeof firstPool?.id === "string"
      ? firstPool.id.replace(/^solana_/, "")
      : null);

  let tokenAddress = null;
  const baseTokenId = firstPool?.relationships?.base_token?.data?.id;
  if (typeof baseTokenId === "string" && baseTokenId.includes("_")) {
    tokenAddress = baseTokenId.replace(/^solana_/, "");
  } else if (Array.isArray(megafilterJson?.included)) {
    const match = megafilterJson.included.find(
      (item) => item?.id === baseTokenId || item?.type === "token"
    );
    tokenAddress =
      match?.attributes?.address ??
      (typeof match?.id === "string" ? match.id.replace(/^solana_/, "") : null);
  }

  return { poolAddress, tokenAddress };
}

function extractFirstTraderWallet(topTradersJson) {
  const rows = Array.isArray(topTradersJson?.data?.attributes?.traders)
    ? topTradersJson.data.attributes.traders
    : Array.isArray(topTradersJson?.data)
      ? topTradersJson.data
      : Array.isArray(topTradersJson)
        ? topTradersJson
        : [];

  const getCandidate = (row) => {
    const attrs = row?.attributes ?? row;
    const raw =
      attrs?.address ??
      attrs?.wallet_address ??
      attrs?.trader_address ??
      row?.id;
    return typeof raw === "string" && raw.length >= 32
      ? raw.replace(/^solana_/, "")
      : null;
  };

  for (const row of rows) {
    const attrs = row?.attributes ?? row;
    const buys = Number(attrs?.total_buy_count ?? 0);
    if (buys > 0 && buys < 5000) {
      const addr = getCandidate(row);
      if (addr) {
        return addr;
      }
    }
  }

  for (const row of rows) {
    const addr = getCandidate(row);
    if (addr) {
      return addr;
    }
  }
  return null;
}

async function probeEndpoint(label, endpointPath, baseUrl, apiKey) {
  const url = `${baseUrl}${endpointPath}`;
  const startedAt = Date.now();
  let status = 0;
  let ok = false;
  let body = null;
  let errorMessage = null;

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": apiKey,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    status = res.status;
    ok = res.ok;
    const text = await res.text();
    try {
      body = JSON.parse(text);
    } catch {
      body = { rawPreview: text.slice(0, 300) };
    }
    if (!res.ok) {
      errorMessage = `HTTP ${res.status}`;
    }
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : String(err);
  }

  return {
    label,
    endpoint: endpointPath,
    ok,
    status,
    latencyMs: Date.now() - startedAt,
    errorMessage,
    body,
  };
}

async function main() {
  const strict = process.argv.includes("--strict");

  loadEnvFile(path.join(ROOT_DIR, ".env.local"));
  loadEnvFile(path.join(ROOT_DIR, ".env"));

  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  const baseUrl = (
    process.env.COINGECKO_API_BASE_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");

  if (!apiKey || apiKey === PLACEHOLDER_KEY) {
    console.log(
      [
        "[Parallax Probe] CoinGecko API key is not configured yet.",
        "Next step:",
        "  1. Copy .env.example to .env.local",
        "  2. Set COINGECKO_API_KEY=<your hackathon Analyst key>",
        "  3. Re-run: npm run probe",
      ].join("\n")
    );
    process.exit(strict ? 1 : 0);
  }

  const results = [];
  const pushAndPrint = async (label, endpointPath) => {
    const res = await probeEndpoint(label, endpointPath, baseUrl, apiKey);
    results.push({
      label: res.label,
      endpoint: res.endpoint,
      ok: res.ok,
      status: res.status,
      latencyMs: res.latencyMs,
      errorMessage: res.errorMessage,
      schema: summarizePayload(res.body),
    });
    const statusLabel = res.ok ? `OK ${res.status}` : `FAIL ${res.status || "ERR"}`;
    console.log(
      `[${statusLabel}] ${res.label} (${res.latencyMs}ms) -> ${res.endpoint}`
    );
    await sleep(POLITE_DELAY_MS);
    return res;
  };

  console.log(`[Parallax Probe] Probing CoinGecko Solana endpoints (${baseUrl})...`);

  await pushAndPrint(
    "SOL Live Price",
    `/onchain/simple/networks/solana/token_price/${WRAPPED_SOL_MINT}?include_24hr_price_change=true`
  );

  const megafilter = await pushAndPrint(
    "Solana Megafilter Pools",
    "/onchain/pools/megafilter?networks=solana&reserve_in_usd_min=50000&h24_volume_usd_min=100000&pool_created_hour_min=24&tx_count_min=500&checks=good_gt_score&sort=h6_trending&include=base_token"
  );

  const { poolAddress, tokenAddress } = extractFirstPoolAndToken(megafilter.body);
  let walletAddress = null;

  if (tokenAddress) {
    await pushAndPrint(
      "Token Info",
      `/onchain/networks/solana/tokens/${tokenAddress}/info`
    );
    await pushAndPrint(
      "Top Holders",
      `/onchain/networks/solana/tokens/${tokenAddress}/top_holders?holders=20`
    );
    const topTraders = await pushAndPrint(
      "Top Traders",
      `/onchain/networks/solana/tokens/${tokenAddress}/top_traders?traders=10&sort=realized_pnl_usd_desc`
    );
    walletAddress = extractFirstTraderWallet(topTraders.body);
  } else {
    console.log(
      "[SKIP] Could not extract base token address from megafilter response."
    );
  }

  if (poolAddress) {
    await pushAndPrint(
      "Pool OHLCV (1m)",
      `/onchain/networks/solana/pools/${poolAddress}/ohlcv/minute?aggregate=1&limit=60`
    );
  } else {
    console.log("[SKIP] Could not extract pool address from megafilter response.");
  }

  if (walletAddress) {
    await pushAndPrint(
      "Wallet PnL",
      `/onchain/wallets/${walletAddress}/pnl?networks=solana&sort=total_buy_usd_desc&per_page=20`
    );
    await pushAndPrint(
      "Wallet Trades",
      `/onchain/networks/solana/wallets/${walletAddress}/trades`
    );
    await pushAndPrint(
      "Wallet Transfers",
      `/onchain/networks/solana/wallets/${walletAddress}/transfers`
    );
    await pushAndPrint(
      "Wallet Balances",
      `/onchain/wallets/${walletAddress}/balances?networks=solana`
    );
  } else {
    console.log(
      "[SKIP] Could not extract a top trader wallet address for wallet endpoint probes."
    );
  }

  const outDir = path.join(ROOT_DIR, "probe-output");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "live_schema_report.json");
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        baseUrl,
        discovered: { poolAddress, tokenAddress, walletAddress },
        results,
      },
      null,
      2
    ),
    "utf8"
  );

  const passed = results.filter((r) => r.ok).length;
  console.log(
    `\n[Parallax Probe] Done: ${passed}/${results.length} succeeded. Schema report saved to probe-output/live_schema_report.json`
  );
  if (strict && passed < results.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[Parallax Probe] Unexpected error:", err);
  process.exit(1);
});
