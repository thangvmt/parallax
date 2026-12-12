#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const DEFAULT_INPUT = path.join(ROOT_DIR, "retest", "calibration_raw.jsonl");
const DEFAULT_OUT = path.join(ROOT_DIR, "retest", "calibration_ohlcv.json");
const DEFAULT_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const ALLOWED_CG_HOSTS = new Set(["pro-api.coingecko.com", "api.coingecko.com"]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function loadEnvLocal(rootDir = ROOT_DIR) {
  const envPath = path.join(rootDir, ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

export function validateCoinGeckoBaseUrl(rawUrl) {
  const parsed = new URL((rawUrl || DEFAULT_BASE_URL).trim());
  if (parsed.protocol !== "https:") {
    throw new Error("COINGECKO_API_BASE_URL must use https://");
  }
  if (!ALLOWED_CG_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error("COINGECKO_API_BASE_URL host is not allowlisted");
  }
  if (parsed.port !== "" || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("COINGECKO_API_BASE_URL contains forbidden URL components");
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
}

export function parseRawEventsFromJsonl(rawText) {
  const events = [];
  for (const line of String(rawText || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (
        obj &&
        obj.type === "swap_event" &&
        typeof obj.poolAddress === "string" &&
        obj.poolAddress.length > 0 &&
        typeof obj.blockTime === "number" &&
        Number.isFinite(obj.blockTime)
      ) {
        events.push(obj);
      }
    } catch {
      // Ignore malformed trailing lines; verify_calibration checks strict chain integrity.
    }
  }
  return events;
}

/**
 * Post-hoc CoinGecko 1m OHLCV fetcher capped at `maxCalls` across active pools.
 * Never sends both x-cg-pro-api-key and x-cg-demo-api-key headers together.
 */
export async function fetchCalibrationOhlcv({
  events,
  maxCalls = 50,
  maxPagesPerPool = 3,
  fetchImpl = fetch,
  baseUrl = DEFAULT_BASE_URL,
  apiKey = "",
  delayMs = 250,
} = {}) {
  const cleanBaseUrl = validateCoinGeckoBaseUrl(baseUrl);
  const safeMaxCalls = Math.max(0, Math.min(50, Math.floor(Number(maxCalls) || 0)));
  if (!apiKey || typeof apiKey !== "string" || apiKey.trim().length === 0) {
    throw new Error("COINGECKO_API_KEY is required for post-hoc OHLCV fetch.");
  }
  const cleanApiKey = apiKey.trim();

  const poolSpans = new Map();
  for (const ev of Array.isArray(events) ? events : []) {
    if (
      !ev ||
      ev.type !== "swap_event" ||
      typeof ev.poolAddress !== "string" ||
      !Number.isFinite(ev.blockTime)
    ) {
      continue;
    }
    const existing = poolSpans.get(ev.poolAddress);
    if (!existing) {
      poolSpans.set(ev.poolAddress, {
        poolAddress: ev.poolAddress,
        eventCount: 1,
        minBlockTime: ev.blockTime,
        maxBlockTime: ev.blockTime,
      });
    } else {
      existing.eventCount += 1;
      if (ev.blockTime < existing.minBlockTime) existing.minBlockTime = ev.blockTime;
      if (ev.blockTime > existing.maxBlockTime) existing.maxBlockTime = ev.blockTime;
    }
  }

  const orderedPools = [...poolSpans.values()].sort(
    (a, b) => b.eventCount - a.eventCount || a.poolAddress.localeCompare(b.poolAddress)
  );

  let callsUsed = 0;
  let budgetExhausted = false;
  const pools = {};
  const errors = [];

  for (const span of orderedPools) {
    if (callsUsed >= safeMaxCalls) {
      budgetExhausted = true;
      break;
    }

    const minNeedTs = Math.floor(span.minBlockTime) - 120;
    const maxNeedTs = Math.ceil(span.maxBlockTime) + 300;
    let cursorTs = maxNeedTs;
    let pagesFetched = 0;
    const candleByTs = new Map();

    for (let page = 0; page < maxPagesPerPool; page += 1) {
      if (callsUsed >= safeMaxCalls) {
        budgetExhausted = true;
        break;
      }

      if (callsUsed > 0 && delayMs > 0) {
        await sleep(delayMs);
      }

      callsUsed += 1;
      pagesFetched += 1;
      const url = `${cleanBaseUrl}/onchain/networks/solana/pools/${encodeURIComponent(
        span.poolAddress
      )}/ohlcv/minute?aggregate=1&limit=1000&before_timestamp=${cursorTs}`;

      let res;
      try {
        res = await fetchImpl(url, {
          method: "GET",
          redirect: "error",
          headers: {
            accept: "application/json",
            "x-cg-pro-api-key": cleanApiKey,
          },
          signal: AbortSignal.timeout(12_000),
        });
      } catch (err) {
        errors.push({
          poolAddress: span.poolAddress,
          page,
          error: err instanceof Error ? err.message : String(err),
        });
        break;
      }

      if (!res.ok) {
        errors.push({
          poolAddress: span.poolAddress,
          page,
          status: res.status,
          error: `HTTP ${res.status}`,
        });
        break;
      }

      const json = await res.json();
      const list = json?.data?.attributes?.ohlcv_list;
      if (!Array.isArray(list) || list.length === 0) {
        break;
      }

      let earliestTs = Infinity;
      for (const row of list) {
        if (!Array.isArray(row) || row.length < 6) continue;
        const ts = Number(row[0]);
        const o = Number(row[1]);
        const h = Number(row[2]);
        const l = Number(row[3]);
        const c = Number(row[4]);
        const v = Number(row[5]);
        if (
          !Number.isFinite(ts) ||
          !Number.isFinite(o) ||
          !Number.isFinite(h) ||
          !Number.isFinite(l) ||
          !Number.isFinite(c) ||
          !Number.isFinite(v)
        ) {
          continue;
        }
        candleByTs.set(ts, [ts, o, h, l, c, v]);
        if (ts < earliestTs) earliestTs = ts;
      }

      if (!Number.isFinite(earliestTs) || earliestTs <= minNeedTs || earliestTs >= cursorTs) {
        break;
      }
      cursorTs = earliestTs;
    }

    const candles = [...candleByTs.values()].sort((a, b) => a[0] - b[0]);
    pools[span.poolAddress] = {
      eventCount: span.eventCount,
      minBlockTime: span.minBlockTime,
      maxBlockTime: span.maxBlockTime,
      pagesFetched,
      candleCount: candles.length,
      candles,
    };
  }

  return {
    version: "1.0.0",
    generatedAt: new Date().toISOString(),
    callsUsed,
    maxCalls: safeMaxCalls,
    budgetExhausted,
    poolCount: Object.keys(pools).length,
    errors,
    pools,
  };
}

function parseArgs(argv) {
  const opts = {
    input: DEFAULT_INPUT,
    out: DEFAULT_OUT,
    maxCalls: 50,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--input" && argv[i + 1]) opts.input = path.resolve(argv[++i]);
    else if (a === "--out" && argv[i + 1]) opts.out = path.resolve(argv[++i]);
    else if (a === "--max-calls" && argv[i + 1]) opts.maxCalls = Number(argv[++i]);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(opts.input)) {
    throw new Error(`Input raw calibration JSONL not found: ${opts.input}`);
  }
  const envLocal = loadEnvLocal(ROOT_DIR);
  const apiKey = process.env.COINGECKO_API_KEY || envLocal.COINGECKO_API_KEY || "";
  const baseUrl =
    process.env.COINGECKO_API_BASE_URL || envLocal.COINGECKO_API_BASE_URL || DEFAULT_BASE_URL;

  const rawText = fs.readFileSync(opts.input, "utf8");
  const events = parseRawEventsFromJsonl(rawText);
  const result = await fetchCalibrationOhlcv({
    events,
    maxCalls: opts.maxCalls,
    baseUrl,
    apiKey,
  });

  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, JSON.stringify(result, null, 2) + "\n", "utf8");
  console.log(
    `Fetched calibration OHLCV: pools=${result.poolCount}, callsUsed=${result.callsUsed}/${result.maxCalls}, budgetExhausted=${result.budgetExhausted}, errors=${result.errors.length} -> ${opts.out}`
  );
}

const isMain =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main().catch((err) => {
    console.error("fetch_calibration_ohlcv failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
