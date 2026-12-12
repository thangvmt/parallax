import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { PublicKey } from "@solana/web3.js";
import ts from "typescript";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const TMP_ROUTES_DIR = path.join(ROOT_DIR, "node_modules", ".parallax-test-routes");
fs.mkdirSync(TMP_ROUTES_DIR, { recursive: true });

const nextServerStub = `
export class NextResponse {
  constructor(body, status, headers) {
    this._body = body;
    this.status = status;
    this.headers = headers;
  }
  async json() {
    return this._body;
  }
  static json(body, init = {}) {
    const map = new Map();
    for (const [k, v] of Object.entries(init.headers ?? {})) {
      map.set(k.toLowerCase(), String(v));
    }
    const headers = {
      get: (k) => map.get(String(k).toLowerCase()) ?? null,
      set: (k, v) => map.set(String(k).toLowerCase(), String(v)),
    };
    return new NextResponse(body, init.status ?? 200, headers);
  }
}
`;

fs.writeFileSync(path.join(TMP_ROUTES_DIR, "next-server-stub.mjs"), nextServerStub, "utf8");

function transpileFile(relSrc, outRel) {
  let code = fs.readFileSync(path.join(ROOT_DIR, relSrc), "utf8");
  code = code.replace(/import\s+"server-only";/g, "");
  let js = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  const snapPath = path.join(ROOT_DIR, "src", "data", "reality-index-snapshot.json").replace(/\\/g, "/");
  const demoWalletsPath = path.join(ROOT_DIR, "src", "data", "demo-wallets.json").replace(/\\/g, "/");
  const demoTokenChecksPath = path.join(ROOT_DIR, "src", "data", "demo-token-checks.json").replace(/\\/g, "/");
  const verificationsPath = path.join(ROOT_DIR, "src", "data", "snapshot-wallet-verifications.json").replace(/\\/g, "/");

  js = js
    .replace(
      /import rawDemoTokenChecks from "\.\.\/data\/demo-token-checks\.json";/,
      `import fs from "node:fs";\nconst rawDemoTokenChecks = JSON.parse(fs.readFileSync(${JSON.stringify(demoTokenChecksPath)}, "utf8"));`
    )
    .replace(
      /import rawDemoWallets from "\.\.\/data\/demo-wallets\.json";/,
      `const rawDemoWallets = JSON.parse(fs.readFileSync(${JSON.stringify(demoWalletsPath)}, "utf8"));`
    )
    .replace(
      /import rawSnapshot from "\.\.\/data\/reality-index-snapshot\.json";/,
      `const rawSnapshot = JSON.parse(fs.readFileSync(${JSON.stringify(snapPath)}, "utf8"));`
    )
    .replace(
      /import rawVerifications from "\.\.\/data\/snapshot-wallet-verifications\.json";/,
      `const rawVerifications = JSON.parse(fs.readFileSync(${JSON.stringify(verificationsPath)}, "utf8"));`
    )
    .replace(/from\s+"next\/server";/g, 'from "./next-server-stub.mjs";')
    .replace(/from\s+"@\/lib\/coingecko";/g, 'from "./coingecko.mjs";')
    .replace(/from\s+"@\/lib\/forensics";/g, 'from "./forensics.mjs";')
    .replace(/from\s+"@\/lib\/jupiter";/g, 'from "./jupiter.mjs";')
    .replace(/from\s+"@\/lib\/rate-limit";/g, 'from "./rate-limit.mjs";')
    .replace(/from\s+"@\/lib\/reality-index";/g, 'from "./reality-index.mjs";')
    .replace(/from\s+"@\/lib\/schemas";/g, 'from "./schemas.mjs";')
    .replace(/from\s+"@\/lib\/simulate";/g, 'from "./simulate.mjs";')
    .replace(/from\s+"@\/lib\/solana";/g, 'from "./solana.mjs";')
    .replace(/from\s+"\.\/rate-limit";/g, 'from "./rate-limit.mjs";')
    .replace(/from\s+"\.\/jupiter";/g, 'from "./jupiter.mjs";')
    .replace(/from\s+"\.\/solana";/g, 'from "./solana.mjs";')
    .replace(/from\s+"\.\/forensics";/g, 'from "./forensics.mjs";');

  const outPath = path.join(TMP_ROUTES_DIR, outRel);
  fs.writeFileSync(outPath, js, "utf8");
  return new URL(`file:///${outPath.replace(/\\/g, "/")}`).href;
}

transpileFile("src/lib/rate-limit.ts", "rate-limit.mjs");
transpileFile("src/lib/forensics.ts", "forensics.mjs");
transpileFile("src/lib/schemas.ts", "schemas.mjs");
const solanaLibHref = transpileFile("src/lib/solana.ts", "solana.mjs");
const jupiterLibHref = transpileFile("src/lib/jupiter.ts", "jupiter.mjs");
const simulateLibHref = transpileFile("src/lib/simulate.ts", "simulate.mjs");
const coingeckoLibHref = transpileFile("src/lib/coingecko.ts", "coingecko.mjs");
const realityIndexHref = transpileFile("src/lib/reality-index.ts", "reality-index.mjs");
const walletRouteHref = transpileFile("src/app/api/audit/wallet/route.ts", "wallet-route.mjs");
const tokenRouteHref = transpileFile("src/app/api/audit/token/route.ts", "token-route.mjs");
const trendingRouteHref = transpileFile("src/app/api/trending/route.ts", "trending-route.mjs");
const searchRouteHref = transpileFile("src/app/api/search/route.ts", "search-route.mjs");
const resolveRouteHref = transpileFile("src/app/api/resolve/route.ts", "resolve-route.mjs");
const unmaskRouteHref = transpileFile("src/app/api/unmask/route.ts", "unmask-route.mjs");
const solanaExecRouteHref = transpileFile(
  "src/app/api/solana-execution/route.ts",
  "solana-exec-route.mjs"
);
const quoteRouteHref = transpileFile("src/app/api/quote/route.ts", "quote-route.mjs");
const simulateRouteHref = transpileFile("src/app/api/simulate/route.ts", "simulate-route.mjs");
const tickReplayRouteHref = transpileFile("src/app/api/tick-replay/route.ts", "tick-replay-route.mjs");
const txVerifyRouteHref = transpileFile("src/app/api/tx-verify/route.ts", "tx-verify-route.mjs");
const actionsJsonRouteHref = transpileFile("src/app/actions.json/route.ts", "actions-json-route.mjs");
const actionsAuditRouteHref = transpileFile("src/app/api/actions/audit/route.ts", "actions-audit-route.mjs");

const solanaLib = await import(solanaLibHref);
const jupiterLib = await import(jupiterLibHref);
const simulateLib = await import(simulateLibHref);
const coingeckoLib = await import(coingeckoLibHref);
const realityIndex = await import(realityIndexHref);
const walletRoute = await import(walletRouteHref);
const tokenRoute = await import(tokenRouteHref);
const trendingRoute = await import(trendingRouteHref);
const searchRoute = await import(searchRouteHref);
const resolveRoute = await import(resolveRouteHref);
const unmaskRoute = await import(unmaskRouteHref);
const solanaExecRoute = await import(solanaExecRouteHref);
const quoteRoute = await import(quoteRouteHref);
const simulateRoute = await import(simulateRouteHref);
const tickReplayRoute = await import(tickReplayRouteHref);
const txVerifyRoute = await import(txVerifyRouteHref);
const actionsJsonRoute = await import(actionsJsonRouteHref);
const actionsAuditRoute = await import(actionsAuditRouteHref);

test.after(() => {
  fs.rmSync(TMP_ROUTES_DIR, { recursive: true, force: true });
});

function makeMockRequest(urlStr, ip = "203.0.113.10", extraHeaders = {}) {
  const url = new URL(urlStr);
  const headerMap = new Map(
    Object.entries(extraHeaders).map(([k, v]) => [k.toLowerCase(), String(v)])
  );
  if (!headerMap.has("x-vercel-forwarded-for")) {
    headerMap.set("x-vercel-forwarded-for", ip);
  }
  return {
    nextUrl: url,
    headers: {
      get: (k) => headerMap.get(String(k).toLowerCase()) ?? null,
    },
  };
}

function jsonRes(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const VALID_WALLET_1 = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
const VALID_WALLET_2 = "AEtL29wgARtujVynpgoDtUMLvM7NmZ6WALcjD2NjU8Dk";
const VALID_WALLET_3 = new PublicKey(new Uint8Array(32).fill(21)).toBase58();
const EXCLUDED_BOT_WALLET = "GgbCFRHHAPv5i1fqt1D1buf8FPNA31oKrkZvXDyZymsT";
const UNINDEXED_ADDRESS = "2xGeHfqdPPNhg6ehu1TjtgJFUePySZNmSwzrZsc59RPp";
const TOKEN_MINT = "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx";
const SOL_MINT = "So11111111111111111111111111111111111111112";
const POOL_ADDR = "Cek7ZofJtYcgTMhXWxQcFhFEW6TMfMdUUjEja1nmbEyF";

test("reality-index cohorts match clean 4-way partition (17 memes, 5 protocol, 8 majors/equities, 30 all)", () => {
  const summary = realityIndex.getRealityIndexSummary();
  assert.equal(summary.tokens.length, 30);
  assert.equal(summary.cohorts.all_30.tokenCount, 30);
  assert.equal(summary.cohorts.all_30.totalSlots, 600);
  assert.equal(summary.cohorts.all_30.humanSlots, 92);

  assert.equal(summary.cohorts.memes_17.tokenCount, 17);
  assert.equal(summary.cohorts.memes_17.totalSlots, 340);
  assert.equal(summary.cohorts.memes_17.humanSlots, 91);

  assert.equal(summary.cohorts.protocol_5.tokenCount, 5);
  assert.equal(summary.cohorts.protocol_5.totalSlots, 100);
  assert.equal(summary.cohorts.protocol_5.humanSlots, 1);

  assert.equal(summary.cohorts.majors_equities_8.tokenCount, 8);
  assert.equal(summary.cohorts.majors_equities_8.totalSlots, 160);
  assert.equal(summary.cohorts.majors_equities_8.humanSlots, 0);

  const hypeRow = summary.tokens.find((t) => t.symbol === "HYPE");
  const antRow = summary.tokens.find((t) => t.symbol === "ANT");
  const metRow = summary.tokens.find((t) => t.symbol === "MET");
  assert.equal(hypeRow?.cohort, "major_stable");
  assert.equal(antRow?.cohort, "tokenized_equity");
  assert.equal(metRow?.cohort, "protocol_alt");

  const hypeDemo = realityIndex.getDemoTokenAudit("98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g");
  assert.equal(hypeDemo?.audit.preBuyChecks.verdict.tone, "neutral");
  const metDemo = realityIndex.getDemoTokenAudit("METvsvVRapdj9cFLzq4Tr43xK4tAjQfwX76z3n6mWQL");
  assert.notEqual(metDemo?.audit.preBuyChecks.verdict.tone, "red");

  assert.equal(
    realityIndex.classifyTokenCohort(
      "HYPE",
      "D9U424Wi8QQJukgppJqJ8FybbgJnvzaS1GzTH2BHWGLT"
    ),
    "memecoin"
  );

  assert.equal(summary.cleanHumanWallets.length, 70);
  assert.equal(
    summary.cleanHumanWallets.some((w) => w.address === EXCLUDED_BOT_WALLET),
    false
  );
  assert.equal(
    summary.cleanHumanWallets.some(
      (w) => w.address === "257NW6dpsweSLuWuCzn2NhYmwRKkZ152me9h7hxZwqJr"
    ),
    false
  );
  assert.ok(summary.verifiedTransferDumpers[0].matchedInboundTransferCount > 0);
});

test("Zero-Key Demo Mode works offline when API key unset, and NEVER triggers when key IS set", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;

  delete process.env.COINGECKO_API_KEY;
  let fetchCalled = 0;
  globalThis.fetch = async () => {
    fetchCalled += 1;
    return jsonRes({ error: "network blocked" }, 502);
  };

  try {
    const tokDemo = await tokenRoute.GET(
      makeMockRequest(`http://localhost/api/audit/token?address=${TOKEN_MINT}`, "203.0.113.31")
    );
    assert.equal(tokDemo.status, 200);
    assert.equal(tokDemo.headers.get("cache-control"), "no-store");
    const tokJson = await tokDemo.json();
    assert.equal(tokJson.mode, "demo");
    assert.equal(tokJson.demoMode, true);
    assert.equal(tokJson.audit.symbol, "STONK");
    assert.equal(tokJson.audit.degraded, false);

    // Offline resolve miss MUST NOT call RPC (0 fetch calls)
    const resolveMiss = await resolveRoute.GET(
      makeMockRequest(`http://localhost/api/resolve?address=${UNINDEXED_ADDRESS}`, "203.0.113.35")
    );
    assert.equal(resolveMiss.status, 503);
    assert.equal(resolveMiss.headers.get("cache-control"), "no-store");
    assert.equal(fetchCalled, 0);

    const walDemo = await walletRoute.GET(
      makeMockRequest(`http://localhost/api/audit/wallet?address=${VALID_WALLET_1}`, "203.0.113.32")
    );
    assert.equal(walDemo.status, 200);
    const walJson = await walDemo.json();
    assert.equal(walJson.demoMode, true);
    assert.equal(walJson.audit.walletAddress, VALID_WALLET_1);

    const unindexedTok = await tokenRoute.GET(
      makeMockRequest(`http://localhost/api/audit/token?address=${UNINDEXED_ADDRESS}`, "203.0.113.33")
    );
    assert.equal(unindexedTok.status, 503);
    assert.equal(unindexedTok.headers.get("cache-control"), "no-store");
    assert.equal(fetchCalled, 0);

    // Now set an API key and simulate live upstream 502 failure: MUST fail closed (502), NOT fall back to demo!
    process.env.COINGECKO_API_KEY = "live-mode-test-key";
    const liveFail = await tokenRoute.GET(
      makeMockRequest(`http://localhost/api/audit/token?address=${TOKEN_MINT}`, "203.0.113.34")
    );
    assert.equal(liveFail.status, 502);
    assert.equal(liveFail.headers.get("cache-control"), "no-store");
    assert.ok(fetchCalled > 0);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("wallet route returns Insufficient Data + no-store when HTTP 200 omits realized PnL", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.COINGECKO_API_KEY = "route-test-key";

  const t0 = 1796255400;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/pnl")) {
      return jsonRes({
        data: {
          id: VALID_WALLET_1,
          type: "wallet_pnl",
          attributes: { wallet_address: VALID_WALLET_1, token_stats: [] },
        },
      });
    }
    if (u.includes("/trades")) {
      return jsonRes({
        data: [
          {
            id: "tr-1",
            type: "trade",
            attributes: {
              pool_address: POOL_ADDR,
              pool_dex: "meteora",
              block_number: 1,
              block_timestamp: new Date((t0 + 10) * 1000).toISOString(),
              tx_hash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
              tx_from_address: VALID_WALLET_1,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: TOKEN_MINT,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.10",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
        ],
      });
    }
    if (u.includes("/transfers")) {
      return jsonRes({ data: [] });
    }
    if (u.includes("/balances")) {
      return jsonRes({
        data: {
          id: VALID_WALLET_1,
          type: "wallet_balance",
          attributes: { wallet_address: VALID_WALLET_1, total_value_usd: "0", total_holdings: 0, balances: [] },
        },
      });
    }
    if (u.includes("/ohlcv/")) {
      return jsonRes({
        data: { id: POOL_ADDR, type: "ohlcv", attributes: { ohlcv_list: [[t0, 0.1, 0.101, 0.099, 0.1005, 1000]] } },
        meta: { base: { address: TOKEN_MINT, symbol: "STONK" } },
      });
    }
    return jsonRes({}, 404);
  };

  try {
    const res = await walletRoute.GET(
      makeMockRequest(`http://localhost/api/audit/wallet?address=${VALID_WALLET_1}`, "203.0.113.11")
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const payload = await res.json();
    assert.equal(payload.audit.copyabilityScore, null);
    assert.equal(payload.audit.verdictLabel, "Insufficient Data");
    assert.equal(payload.audit.verdictTone, "neutral");
    assert.equal(payload.audit.coverage.pnl, "invalid_schema");
    assert.equal(payload.audit.coverage.degraded, true);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("wallet route withholds green & cache when OHLCV has wrong orientation / no usable candles", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.COINGECKO_API_KEY = "route-test-key";

  const t0 = 1796255400;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/pnl")) {
      return jsonRes({
        data: {
          id: VALID_WALLET_2,
          type: "wallet_pnl",
          attributes: {
            wallet_address: VALID_WALLET_2,
            total_realized_pnl_usd: "12000",
            total_unrealized_pnl_usd: "0",
            total_tokens: 1,
            networks: [],
            token_stats: [],
          },
        },
      });
    }
    if (u.includes("/trades")) {
      return jsonRes({
        data: [
          {
            id: "tr-2",
            type: "trade",
            attributes: {
              pool_address: POOL_ADDR,
              pool_dex: "meteora",
              block_number: 2,
              block_timestamp: new Date((t0 + 10) * 1000).toISOString(),
              tx_hash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
              tx_from_address: VALID_WALLET_2,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: TOKEN_MINT,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.10",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
        ],
      });
    }
    if (u.includes("/transfers")) return jsonRes({ data: [] });
    if (u.includes("/balances")) {
      return jsonRes({
        data: {
          id: VALID_WALLET_2,
          type: "wallet_balance",
          attributes: { wallet_address: VALID_WALLET_2, total_value_usd: "0", total_holdings: 0, balances: [] },
        },
      });
    }
    if (u.includes("/ohlcv/")) {
      return jsonRes({
        data: { id: POOL_ADDR, type: "ohlcv", attributes: { ohlcv_list: [[t0, 0.1, 0.101, 0.099, 0.1005, 1000]] } },
        meta: { base: { address: SOL_MINT, symbol: "SOL" } },
      });
    }
    return jsonRes({}, 404);
  };

  try {
    const res = await walletRoute.GET(
      makeMockRequest(`http://localhost/api/audit/wallet?address=${VALID_WALLET_2}`, "203.0.113.12")
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const payload = await res.json();
    assert.notEqual(payload.audit.verdictTone, "green");
    assert.ok(payload.audit.copyabilityScore !== null && payload.audit.copyabilityScore <= 69);
    assert.equal(payload.audit.ohlcvMatchedTrades, 0);
    assert.equal(payload.audit.coverage.ohlcvUsablePools, 0);
    assert.equal(payload.audit.coverage.degraded, true);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("wallet route accepts valid-empty transfers/balances + aligned OHLCV as clean green + shared cache", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.COINGECKO_API_KEY = "route-test-key";

  const TOKEN_MINT_2 = "SecondTok11111111111111111111111111111111111";
  const POOL_ADDR_2 = "SecondPool1111111111111111111111111111111111";
  const t0 = 1796255400;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/pnl")) {
      return jsonRes({
        data: {
          id: VALID_WALLET_3,
          type: "wallet_pnl",
          attributes: {
            wallet_address: VALID_WALLET_3,
            total_realized_pnl_usd: "45000",
            total_unrealized_pnl_usd: "100",
            total_tokens: 2,
            networks: [],
            token_stats: [
              {
                network: "solana",
                address: TOKEN_MINT,
                name: "STONK",
                symbol: "STONK",
                decimals: 6,
                realized_pnl_usd: "25000",
                unrealized_pnl_usd: "0",
                average_buy_price_usd: "0.10",
                average_sell_price_usd: "0.20",
                total_buy_count: 2,
                total_sell_count: 1,
                total_buy_token_amount: "100",
                total_sell_token_amount: "100",
                total_buy_usd: "100",
                total_sell_usd: "200",
              },
              {
                network: "solana",
                address: TOKEN_MINT_2,
                name: "TOK2",
                symbol: "TOK2",
                decimals: 6,
                realized_pnl_usd: "20000",
                unrealized_pnl_usd: "100",
                average_buy_price_usd: "0.20",
                average_sell_price_usd: "0.40",
                total_buy_count: 2,
                total_sell_count: 1,
                total_buy_token_amount: "100",
                total_sell_token_amount: "100",
                total_buy_usd: "100",
                total_sell_usd: "200",
              },
            ],
          },
        },
      });
    }
    if (u.includes("/trades")) {
      return jsonRes({
        data: [
          {
            id: "tr-3a",
            type: "trade",
            attributes: {
              pool_address: POOL_ADDR,
              pool_dex: "meteora",
              block_number: 3,
              block_timestamp: new Date((t0 + 10) * 1000).toISOString(),
              tx_hash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
              tx_from_address: VALID_WALLET_3,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: TOKEN_MINT,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.10",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
          {
            id: "tr-3b",
            type: "trade",
            attributes: {
              pool_address: POOL_ADDR_2,
              pool_dex: "raydium",
              block_number: 2,
              block_timestamp: new Date((t0 - 3600 + 10) * 1000).toISOString(),
              tx_hash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9e",
              tx_from_address: VALID_WALLET_3,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: TOKEN_MINT_2,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.20",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
          {
            id: "tr-3c",
            type: "trade",
            attributes: {
              pool_address: POOL_ADDR,
              pool_dex: "meteora",
              block_number: 1,
              block_timestamp: new Date((t0 - 7200 + 10) * 1000).toISOString(),
              tx_hash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9f",
              tx_from_address: VALID_WALLET_3,
              kind: "sell",
              from_token_address: TOKEN_MINT,
              to_token_address: SOL_MINT,
              from_token_amount: "100",
              to_token_amount: "1",
              price_from_in_usd: "0.10",
              price_to_in_usd: "100",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
          {
            id: "tr-3d",
            type: "trade",
            attributes: {
              pool_address: POOL_ADDR_2,
              pool_dex: "raydium",
              block_number: 0,
              block_timestamp: new Date((t0 - 10800 + 10) * 1000).toISOString(),
              tx_hash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9g",
              tx_from_address: VALID_WALLET_3,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: TOKEN_MINT_2,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.20",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
          {
            id: "tr-3e",
            type: "trade",
            attributes: {
              pool_address: POOL_ADDR,
              pool_dex: "meteora",
              block_number: 0,
              block_timestamp: new Date((t0 - 14400 + 10) * 1000).toISOString(),
              tx_hash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9h",
              tx_from_address: VALID_WALLET_3,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: TOKEN_MINT,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.10",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
        ],
      });
    }
    if (u.includes("/transfers")) return jsonRes({ data: [] });
    if (u.includes("/balances")) {
      return jsonRes({
        data: {
          id: VALID_WALLET_3,
          type: "wallet_balance",
          attributes: { wallet_address: VALID_WALLET_3, total_value_usd: "0", total_holdings: 0, balances: [] },
        },
      });
    }
    if (u.includes("/ohlcv/")) {
      if (u.includes(POOL_ADDR_2)) {
        return jsonRes({
          data: {
            id: POOL_ADDR_2,
            type: "ohlcv",
            attributes: {
              ohlcv_list: [
                [t0 - 10800, 0.199, 0.201, 0.198, 0.2005, 5000],
                [t0 - 10740, 0.2005, 0.2015, 0.200, 0.201, 6000],
                [t0 - 3600, 0.199, 0.201, 0.198, 0.2005, 5000],
                [t0 - 3540, 0.2005, 0.2015, 0.200, 0.201, 6000],
              ],
            },
          },
          meta: { base: { address: TOKEN_MINT_2, symbol: "TOK2" } },
        });
      }
      return jsonRes({
        data: {
          id: POOL_ADDR,
          type: "ohlcv",
          attributes: {
            ohlcv_list: [
              [t0 - 14400, 0.0998, 0.101, 0.0995, 0.1005, 5000],
              [t0 - 14340, 0.1005, 0.1015, 0.1002, 0.101, 6000],
              [t0 - 7200, 0.0998, 0.101, 0.0995, 0.1005, 5000],
              [t0 - 7140, 0.1005, 0.1015, 0.1002, 0.101, 6000],
              [t0, 0.0998, 0.101, 0.0995, 0.1005, 5000],
              [t0 + 60, 0.1005, 0.1015, 0.1002, 0.101, 6000],
            ],
          },
        },
        meta: { base: { address: TOKEN_MINT, symbol: "STONK" } },
      });
    }
    return jsonRes({}, 404);
  };

  try {
    const res = await walletRoute.GET(
      makeMockRequest(`http://localhost/api/audit/wallet?address=${VALID_WALLET_3}`, "203.0.113.13")
    );
    assert.equal(res.status, 200);
    const cacheCtrl = res.headers.get("cache-control") ?? "";
    assert.match(cacheCtrl, /private, max-age=60/);
    assert.doesNotMatch(cacheCtrl, /public|s-maxage/i);
    assert.match(res.headers.get("vary") ?? "", /Origin/i);
    const payload = await res.json();
    assert.equal(payload.audit.verdictTone, "green");
    assert.equal(payload.audit.coverage.degraded, false);
    assert.equal(payload.audit.coverage.ohlcvUsablePools, 2);
    assert.equal(payload.audit.ohlcvMatchedTrades, 5);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("trending route returns 502 no-store on invalid schema and 200 no-store on empty list", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.COINGECKO_API_KEY = "route-test-key";

  try {
    globalThis.fetch = async () => jsonRes({ unexpected: true });
    const badRes = await trendingRoute.GET(
      makeMockRequest("http://localhost/api/trending", "203.0.113.21")
    );
    assert.equal(badRes.status, 502);
    assert.equal(badRes.headers.get("cache-control"), "no-store");

    globalThis.fetch = async () => jsonRes({ data: [], included: [] });
    const emptyRes = await trendingRoute.GET(
      makeMockRequest("http://localhost/api/trending", "203.0.113.22")
    );
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyRes.headers.get("cache-control"), "no-store");
    const emptyJson = await emptyRes.json();
    assert.equal(emptyJson.items.length, 0);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("mixed OHLCV pool coverage (1 matched, 1 empty) fails closed with <=69 and no-store; unmask validates & extracts signer", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.COINGECKO_API_KEY = "route-test-key";

  const pool2 = new PublicKey(new Uint8Array(32).fill(7)).toBase58();
  const tokenMint2 = new PublicKey(new Uint8Array(32).fill(8)).toBase58();
  const walletMixed = new PublicKey(new Uint8Array(32).fill(9)).toBase58();
  const walletMalformedResolve = new PublicKey(new Uint8Array(32).fill(11)).toBase58();
  const t0 = 1796255400;

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/pnl")) {
      return jsonRes({
        data: {
          id: walletMixed,
          type: "wallet_pnl",
          attributes: {
            wallet_address: walletMixed,
            total_realized_pnl_usd: "45000",
            total_unrealized_pnl_usd: "0",
            total_tokens: 2,
            networks: [],
            token_stats: [
              {
                network: "solana",
                address: TOKEN_MINT,
                name: "STONK",
                symbol: "STONK",
                decimals: 6,
                realized_pnl_usd: "25000",
                unrealized_pnl_usd: "0",
                average_buy_price_usd: "0.1",
                average_sell_price_usd: "0.2",
                total_buy_count: 3,
                total_sell_count: 3,
                total_buy_token_amount: "100",
                total_sell_token_amount: "100",
                total_buy_usd: "100",
                total_sell_usd: "200",
              },
              {
                network: "solana",
                address: tokenMint2,
                name: "TOK2",
                symbol: "TOK2",
                decimals: 6,
                realized_pnl_usd: "20000",
                unrealized_pnl_usd: "0",
                average_buy_price_usd: "0.2",
                average_sell_price_usd: "0.4",
                total_buy_count: 3,
                total_sell_count: 3,
                total_buy_token_amount: "100",
                total_sell_token_amount: "100",
                total_buy_usd: "100",
                total_sell_usd: "200",
              },
            ],
          },
        },
      });
    }
    if (u.includes("/trades")) {
      return jsonRes({
        data: [
          {
            id: "mix-1",
            type: "trade",
            attributes: {
              pool_address: POOL_ADDR,
              pool_dex: "meteora",
              block_number: 10,
              block_timestamp: new Date((t0 + 10) * 1000).toISOString(),
              tx_hash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
              tx_from_address: walletMixed,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: TOKEN_MINT,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.10",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
          {
            id: "mix-2",
            type: "trade",
            attributes: {
              pool_address: pool2,
              pool_dex: "raydium",
              block_number: 11,
              block_timestamp: new Date((t0 + 20) * 1000).toISOString(),
              tx_hash: "4eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
              tx_from_address: walletMixed,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: tokenMint2,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.20",
              volume_in_usd: "200",
              is_anomalous: false,
            },
          },
        ],
      });
    }
    if (u.includes("/transfers")) return jsonRes({ data: [] });
    if (u.includes("/balances")) {
      return jsonRes({
        data: {
          id: walletMixed,
          type: "wallet_balance",
          attributes: { wallet_address: walletMixed, total_value_usd: "0", total_holdings: 0, balances: [] },
        },
      });
    }
    if (u.includes(POOL_ADDR)) {
      return jsonRes({
        data: {
          id: POOL_ADDR,
          type: "ohlcv",
          attributes: { ohlcv_list: [[t0, 0.0998, 0.101, 0.0995, 0.1005, 5000]] },
        },
        meta: { base: { address: TOKEN_MINT, symbol: "STONK" } },
      });
    }
    if (u.includes(pool2)) {
      return jsonRes({
        data: { id: pool2, type: "ohlcv", attributes: { ohlcv_list: [] } },
        meta: { base: { address: tokenMint2, symbol: "TOK2" } },
      });
    }
    return jsonRes({ error: "unexpected" }, 404);
  };

  try {
    const res = await walletRoute.GET(
      makeMockRequest(`http://localhost/api/audit/wallet?address=${walletMixed}`, "203.0.113.41")
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const payload = await res.json();
    assert.equal(payload.audit.coverage.ohlcvUsablePools, 1);
    assert.equal(payload.audit.coverage.degraded, true);
    assert.notEqual(payload.audit.verdictTone, "green");
    assert.ok(payload.audit.copyabilityScore !== null && payload.audit.copyabilityScore <= 69);

    const badUnmask = await unmaskRoute.GET(
      makeMockRequest("http://localhost/api/unmask?relayer=bad&txs=bad", "203.0.113.42")
    );
    assert.equal(badUnmask.status, 400);

    // /api/resolve HTTP 200 invalid schema from CoinGecko -> degraded + no-store
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes("getAccountInfo") || u.includes("solana.com")) {
        return jsonRes({ jsonrpc: "2.0", id: 1, result: { value: null } });
      }
      return jsonRes({ data: { unexpected: true } }, 200);
    };
    const degradedResolve = await resolveRoute.GET(
      makeMockRequest(`http://localhost/api/resolve?address=${walletMalformedResolve}`, "203.0.113.43")
    );
    assert.equal(degradedResolve.status, 200);
    assert.equal(degradedResolve.headers.get("cache-control"), "no-store");
    const degradedJson = await degradedResolve.json();
    assert.equal(degradedJson.degraded, true);

    // /api/resolve executable SPL Token Program -> HTTP 400 rejection
    globalThis.fetch = async () =>
      jsonRes({
        jsonrpc: "2.0",
        id: 1,
        result: {
          value: {
            owner: "NativeLoader1111111111111111111111111111111",
            executable: true,
          },
        },
      });
    const programResolve = await resolveRoute.GET(
      makeMockRequest(
        "http://localhost/api/resolve?address=TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        "203.0.113.44"
      )
    );
    assert.equal(programResolve.status, 400);

    // /api/search in Demo Mode (offline, 0 upstream calls)
    delete process.env.COINGECKO_API_KEY;
    let demoFetchCalls = 0;
    globalThis.fetch = async () => {
      demoFetchCalls += 1;
      return jsonRes({ error: "unexpected" }, 502);
    };
    const demoSearch = await searchRoute.GET(
      makeMockRequest("http://localhost/api/search?q=$STONK", "203.0.113.45")
    );
    assert.equal(demoSearch.status, 200);
    assert.equal(demoSearch.headers.get("cache-control"), "no-store");
    assert.equal(demoFetchCalls, 0);
    const demoSearchJson = await demoSearch.json();
    assert.equal(demoSearchJson.demoMode, true);
    assert.equal(demoSearchJson.items[0].symbol, "STONK");

    // /api/search in Live Mode (deduplicates same mint, preserves highest LP pool)
    process.env.COINGECKO_API_KEY = "route-test-key";
    const bonkMint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
    const bonkCloneMint = new PublicKey(new Uint8Array(32).fill(42)).toBase58();
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes("/onchain/search/pools")) {
        return jsonRes({
          data: [
            {
              id: "solana_pool1",
              type: "pool",
              attributes: {
                address: "PoolLow111111111111111111111111111111111111",
                name: "BONK / SOL",
                base_token_price_usd: "0.00002",
                reserve_in_usd: "100000",
                volume_usd: { h24: "50000" },
                pool_created_at: "2024-01-01T00:00:00Z",
              },
              relationships: {
                base_token: { data: { id: `solana_${bonkMint}`, type: "token" } },
                dex: { data: { id: "raydium", type: "dex" } },
              },
            },
            {
              id: "solana_pool2",
              type: "pool",
              attributes: {
                address: "PoolHigh11111111111111111111111111111111111",
                name: "BONK / USDC",
                base_token_price_usd: "0.00002",
                reserve_in_usd: "4500000",
                volume_usd: { h24: "1200000" },
                pool_created_at: "2023-06-01T00:00:00Z",
              },
              relationships: {
                base_token: { data: { id: `solana_${bonkMint}`, type: "token" } },
                dex: { data: { id: "orca", type: "dex" } },
              },
            },
            {
              id: "solana_pool3",
              type: "pool",
              attributes: {
                address: "PoolClone1111111111111111111111111111111111",
                name: "BONK2 / SOL",
                base_token_price_usd: "0.00001",
                reserve_in_usd: "12000",
                volume_usd: { h24: "8000" },
                pool_created_at: "2026-12-01T00:00:00Z",
              },
              relationships: {
                base_token: { data: { id: `solana_${bonkCloneMint}`, type: "token" } },
                dex: { data: { id: "pumpswap", type: "dex" } },
              },
            },
          ],
          included: [
            {
              id: `solana_${bonkMint}`,
              type: "token",
              attributes: { symbol: "BONK", name: "Bonk" },
            },
          ],
        });
      }
      return jsonRes({ error: "unexpected" }, 404);
    };
    const liveSearch = await searchRoute.GET(
      makeMockRequest("http://localhost/api/search?q=BONK", "203.0.113.46")
    );
    assert.equal(liveSearch.status, 200);
    const liveSearchJson = await liveSearch.json();
    assert.equal(liveSearchJson.items.length, 2);
    assert.equal(liveSearchJson.items[0].tokenAddress, bonkMint);
    assert.equal(liveSearchJson.items[0].dex, "orca");
    assert.equal(liveSearchJson.items[0].matchingPoolCount, 2);
    assert.equal(liveSearchJson.items[0].reserveUsd, 4500000);

    // /api/search rejects EVM 0x address with HTTP 400
    const evmSearch = await searchRoute.GET(
      makeMockRequest(
        "http://localhost/api/search?q=0x6982508145454ce325ddbe47a25d4ec3d2311933",
        "203.0.113.47"
      )
    );
    assert.equal(evmSearch.status, 400);

    // /api/search ranks canonical HYPE ahead of $1.98B spoof LP clones and never stamps verifiedAssetLabel onto clones
    const canonicalHypeMint = "98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g";
    const fakeHypeMint = "D9U424Wi8QQJukgppJqJ8FybbgJnvzaS1GzTH2BHWGLT";
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes("/onchain/search/pools")) {
        return jsonRes({
          data: [
            {
              id: "solana_fake_hype_pool",
              type: "pool",
              attributes: {
                address: "FakeHypePool1111111111111111111111111111111",
                name: "HYPE / USDC",
                base_token_price_usd: "60.0",
                reserve_in_usd: "1982305769",
                volume_usd: { h24: "53.96" },
                pool_created_at: "2025-12-01T00:00:00Z",
              },
              relationships: {
                base_token: { data: { id: `solana_${fakeHypeMint}`, type: "token" } },
                dex: { data: { id: "raydium-clmm", type: "dex" } },
              },
            },
          ],
          included: [
            {
              id: `solana_${fakeHypeMint}`,
              type: "token",
              attributes: { symbol: "HYPE", name: "HYPE" },
            },
          ],
        });
      }
      if (u.includes(`/tokens/${canonicalHypeMint}`)) {
        return jsonRes({
          data: {
            id: `solana_${canonicalHypeMint}`,
            type: "token",
            attributes: {
              address: canonicalHypeMint,
              name: "HYPE",
              symbol: "HYPE",
              price_usd: "59.8",
              total_reserve_in_usd: "5470000",
              volume_usd: { h24: "38290000" },
            },
          },
          included: [
            {
              id: "solana_canonical_hype_pool",
              type: "pool",
              attributes: {
                address: "CanonHypePool111111111111111111111111111111",
                name: "HYPE / SOL",
                reserve_in_usd: "5470000",
                volume_usd: { h24: "38290000" },
              },
              relationships: { dex: { data: { id: "orca", type: "dex" } } },
            },
          ],
        });
      }
      return jsonRes({ error: "not found" }, 404);
    };
    const hypeSearch = await searchRoute.GET(
      makeMockRequest("http://localhost/api/search?q=HYPE", "203.0.113.48")
    );
    assert.equal(hypeSearch.status, 200);
    const hypeSearchJson = await hypeSearch.json();
    assert.equal(hypeSearchJson.items[0].tokenAddress, canonicalHypeMint);
    assert.equal(hypeSearchJson.items[0].verifiedAssetLabel, "Verified Major");
    assert.equal(hypeSearchJson.items[1].tokenAddress, fakeHypeMint);
    assert.equal(hypeSearchJson.items[1].verifiedAssetLabel, null);
    assert.equal(hypeSearchJson.items[1].skewedLiquidity, true);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("searchRoute enforces Same-Origin on Vercel and returns 403 no-store to bare requests", async () => {
  const prevVercel = process.env.VERCEL;
  const prevKey = process.env.COINGECKO_API_KEY;
  process.env.VERCEL = "1";
  delete process.env.COINGECKO_API_KEY;

  try {
    const bareRes = await searchRoute.GET(
      makeMockRequest("https://parallax.tatthang.io/api/search?q=BONK", "203.0.113.99", {
        host: "parallax.tatthang.io",
      })
    );
    assert.equal(bareRes.status, 403);
    assert.equal(bareRes.headers.get("cache-control"), "no-store");

    const sameOriginRes = await searchRoute.GET(
      makeMockRequest("https://parallax.tatthang.io/api/search?q=BONK", "203.0.113.99", {
        host: "parallax.tatthang.io",
        "sec-fetch-site": "same-origin",
        referer: "https://parallax.tatthang.io/",
      })
    );
    assert.equal(sameOriginRes.status, 200);
    const sameOriginJson = await sameOriginRes.json();
    assert.ok(Array.isArray(sameOriginJson.items));
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("walletRoute deduplicates multi-hop legs and fetches limit=1000 OHLCV across all 4 unique txs for full green coverage", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.COINGECKO_API_KEY = "route-test-key";

  const walletMulti = new PublicKey(new Uint8Array(32).fill(31)).toBase58();
  const benchPool = new PublicKey(new Uint8Array(32).fill(32)).toBase58();
  const pool1 = new PublicKey(new Uint8Array(32).fill(33)).toBase58();
  const pool2 = new PublicKey(new Uint8Array(32).fill(34)).toBase58();
  const pool3 = new PublicKey(new Uint8Array(32).fill(35)).toBase58();
  const pool4 = new PublicKey(new Uint8Array(32).fill(36)).toBase58();
  const tok1 = new PublicKey(new Uint8Array(32).fill(37)).toBase58();
  const tok2 = new PublicKey(new Uint8Array(32).fill(38)).toBase58();
  const tok3 = new PublicKey(new Uint8Array(32).fill(39)).toBase58();
  const tok4 = new PublicKey(new Uint8Array(32).fill(40)).toBase58();
  const t0 = 1796255400;
  const seenOhlcvUrls = [];

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/pnl")) {
      return jsonRes({
        data: {
          id: walletMulti,
          type: "wallet_pnl",
          attributes: {
            wallet_address: walletMulti,
            total_realized_pnl_usd: "65000",
            total_unrealized_pnl_usd: "0",
            total_tokens: 2,
            networks: [],
            token_stats: [
              {
                network: "solana",
                address: tok1,
                name: "TOK1",
                symbol: "TOK1",
                decimals: 6,
                realized_pnl_usd: "35000",
                unrealized_pnl_usd: "0",
                average_buy_price_usd: "0.1",
                average_sell_price_usd: "0.2",
                total_buy_count: 2,
                total_sell_count: 2,
                total_buy_token_amount: "100",
                total_sell_token_amount: "100",
                total_buy_usd: "100",
                total_sell_usd: "200",
              },
              {
                network: "solana",
                address: tok2,
                name: "TOK2",
                symbol: "TOK2",
                decimals: 6,
                realized_pnl_usd: "30000",
                unrealized_pnl_usd: "0",
                average_buy_price_usd: "0.2",
                average_sell_price_usd: "0.4",
                total_buy_count: 2,
                total_sell_count: 2,
                total_buy_token_amount: "100",
                total_sell_token_amount: "100",
                total_buy_usd: "100",
                total_sell_usd: "200",
              },
            ],
          },
        },
      });
    }
    if (u.includes("/trades")) {
      return jsonRes({
        data: [
          {
            id: "mh-1",
            type: "trade",
            attributes: {
              pool_address: benchPool,
              pool_dex: "orca",
              block_number: 10,
              block_timestamp: new Date((t0 + 10) * 1000).toISOString(),
              tx_hash: "tx_multihop_1",
              tx_from_address: walletMulti,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: SOL_MINT,
              from_token_amount: "1",
              to_token_amount: "1",
              price_from_in_usd: "100",
              price_to_in_usd: "100",
              volume_in_usd: "500",
              is_anomalous: false,
            },
          },
          {
            id: "mh-2",
            type: "trade",
            attributes: {
              pool_address: pool1,
              pool_dex: "meteora",
              block_number: 10,
              block_timestamp: new Date((t0 + 10) * 1000).toISOString(),
              tx_hash: "tx_multihop_1",
              tx_from_address: walletMulti,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: tok1,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.10",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
          {
            id: "s-2",
            type: "trade",
            attributes: {
              pool_address: pool2,
              pool_dex: "raydium",
              block_number: 9,
              block_timestamp: new Date((t0 - 3600 + 10) * 1000).toISOString(),
              tx_hash: "tx_single_2",
              tx_from_address: walletMulti,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: tok2,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.10",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
          {
            id: "s-3",
            type: "trade",
            attributes: {
              pool_address: pool3,
              pool_dex: "pumpswap",
              block_number: 8,
              block_timestamp: new Date((t0 - 7200 + 10) * 1000).toISOString(),
              tx_hash: "tx_single_3",
              tx_from_address: walletMulti,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: tok3,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.10",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
          {
            id: "s-4",
            type: "trade",
            attributes: {
              pool_address: pool4,
              pool_dex: "meteora",
              block_number: 7,
              block_timestamp: new Date((t0 - 10800 + 10) * 1000).toISOString(),
              tx_hash: "tx_single_4",
              tx_from_address: walletMulti,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: tok4,
              from_token_amount: "1",
              to_token_amount: "100",
              price_from_in_usd: "100",
              price_to_in_usd: "0.10",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
          {
            id: "s-5",
            type: "trade",
            attributes: {
              pool_address: pool1,
              pool_dex: "meteora",
              block_number: 6,
              block_timestamp: new Date((t0 - 14400 + 10) * 1000).toISOString(),
              tx_hash: "tx_single_5",
              tx_from_address: walletMulti,
              kind: "sell",
              from_token_address: tok1,
              to_token_address: SOL_MINT,
              from_token_amount: "100",
              to_token_amount: "1",
              price_from_in_usd: "0.10",
              price_to_in_usd: "100",
              volume_in_usd: "100",
              is_anomalous: false,
            },
          },
        ],
      });
    }
    if (u.includes("/transfers")) return jsonRes({ data: [] });
    if (u.includes("/balances")) {
      return jsonRes({
        data: {
          id: walletMulti,
          type: "wallet_balance",
          attributes: { wallet_address: walletMulti, total_value_usd: "0", total_holdings: 0, balances: [] },
        },
      });
    }
    if (u.includes("/ohlcv/")) {
      seenOhlcvUrls.push(u);
      const map = {
        [pool1]: { base: tok1, sym: "TOK1", ts: t0, extraTs: t0 - 14400 },
        [pool2]: { base: tok2, sym: "TOK2", ts: t0 - 3600 },
        [pool3]: { base: tok3, sym: "TOK3", ts: t0 - 7200 },
        [pool4]: { base: tok4, sym: "TOK4", ts: t0 - 10800 },
      };
      const matchedPool = Object.keys(map).find((p) => u.includes(p));
      if (matchedPool) {
        const { base, sym, ts, extraTs } = map[matchedPool];
        const list = [
          [ts, 0.0998, 0.101, 0.0995, 0.1005, 5000],
          [ts + 60, 0.1005, 0.1015, 0.1002, 0.101, 6000],
        ];
        if (extraTs !== undefined) {
          list.unshift(
            [extraTs, 0.0998, 0.101, 0.0995, 0.1005, 5000],
            [extraTs + 60, 0.1005, 0.1015, 0.1002, 0.101, 6000]
          );
        }
        return jsonRes({
          data: {
            id: matchedPool,
            type: "ohlcv",
            attributes: {
              ohlcv_list: list,
            },
          },
          meta: { base: { address: base, symbol: sym } },
        });
      }
      return jsonRes({ error: "unexpected pool" }, 404);
    }
    return jsonRes({}, 404);
  };

  try {
    const res = await walletRoute.GET(
      makeMockRequest(`http://localhost/api/audit/wallet?address=${walletMulti}`, "203.0.113.77")
    );
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(seenOhlcvUrls.length, 4);
    assert.ok(seenOhlcvUrls.every((u) => u.includes("limit=1000")));
    assert.equal(seenOhlcvUrls.some((u) => u.includes(benchPool)), false);
    assert.equal(json.audit.uniqueMeasuredTxCount, 5);
    assert.equal(json.audit.uniqueRecentTxCount, 5);
    assert.equal(json.audit.coverage.degraded, false);
    assert.equal(json.audit.verdictTone, "green");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("August B10: walletRoute rejects known or RPC-detected mints with 400 before burning CoinGecko quota", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.COINGECKO_API_KEY = "route-test-key";

  let cgCalls = 0;
  let rpcCalls = 0;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("coingecko.com")) {
      cgCalls += 1;
      return jsonRes({}, 500);
    }
    rpcCalls += 1;
    return jsonRes({
      jsonrpc: "2.0",
      id: 1,
      result: {
        value: {
          owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
          executable: false,
          data: {
            parsed: {
              type: "mint",
              info: { mintAuthority: null, freezeAuthority: null },
            },
          },
        },
      },
    });
  };

  try {
    // 1) Known protocol/managed mint fails closed immediately (0 RPC, 0 CoinGecko)
    const solMintRes = await walletRoute.GET(
      makeMockRequest(`http://localhost/api/audit/wallet?address=${SOL_MINT}`, "203.0.113.88")
    );
    assert.equal(solMintRes.status, 400);
    assert.equal(solMintRes.headers.get("cache-control"), "no-store");
    assert.equal(cgCalls, 0);
    assert.equal(rpcCalls, 0);

    // 2) Arbitrary pump/memecoin mint detected via RPC rejects with 400 and 0 CoinGecko calls
    const memecoinMintRes = await walletRoute.GET(
      makeMockRequest(`http://localhost/api/audit/wallet?address=${TOKEN_MINT}`, "203.0.113.89")
    );
    assert.equal(memecoinMintRes.status, 400);
    assert.equal(memecoinMintRes.headers.get("cache-control"), "no-store");
    assert.equal(cgCalls, 0);
    assert.equal(rpcCalls, 1);

    // 3) Repeat probe hits L1 negative cache with 0 RPC and 0 CoinGecko calls
    const repeatMintRes = await walletRoute.GET(
      makeMockRequest(`http://localhost/api/audit/wallet?address=${TOKEN_MINT}`, "203.0.113.90")
    );
    assert.equal(repeatMintRes.status, 400);
    assert.equal(cgCalls, 0);
    assert.equal(rpcCalls, 1);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("/api/solana-execution & /api/unmask deduplicate, cache confirmed txs, reject unrelated/failed txs, and sanitize RPC errors", async () => {
  const prevFetch = globalThis.fetch;
  solanaLib.resetSolanaTxCacheForTests();
  let cgCalls = 0;
  let rpcCalls = 0;
  const sigOk = "4".repeat(88);
  const sigUnrelated = "6".repeat(88);
  const sigFailed = "7".repeat(88);
  const sigAttestOnly = "8".repeat(88);
  const sigCoSigned = "9".repeat(88);
  const jupAttest = "sighWH8KaiT7QhtV4w29ReVF8kG6D5yG3EQP1KYyGVF";

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("coingecko.com")) {
      cgCalls += 1;
      return jsonRes({}, 500);
    }
    rpcCalls += 1;
    const body = String(init?.body ?? "");
    if (body.includes(sigUnrelated)) {
      return jsonRes({
        jsonrpc: "2.0",
        id: 1,
        result: {
          blockTime: 1733300001,
          meta: { err: null, fee: 50_000 },
          transaction: {
            message: {
              accountKeys: [{ pubkey: VALID_WALLET_2, signer: true }],
              instructions: [{ programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" }],
            },
          },
        },
      });
    }
    if (body.includes(sigFailed)) {
      return jsonRes({
        jsonrpc: "2.0",
        id: 1,
        result: {
          blockTime: 1733300002,
          meta: { err: { InstructionError: [0, "Custom"] }, fee: 50_000 },
          transaction: {
            message: {
              accountKeys: [{ pubkey: VALID_WALLET_1, signer: true }],
              instructions: [],
            },
          },
        },
      });
    }
    if (body.includes(sigAttestOnly)) {
      return jsonRes({
        jsonrpc: "2.0",
        id: 1,
        result: {
          blockTime: 1733300003,
          meta: { err: null, fee: 15_000 },
          transaction: {
            message: {
              accountKeys: [
                { pubkey: VALID_WALLET_1, signer: true },
                { pubkey: jupAttest, signer: true },
              ],
              instructions: [{ programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" }],
            },
          },
        },
      });
    }
    if (body.includes(sigCoSigned)) {
      return jsonRes({
        jsonrpc: "2.0",
        id: 1,
        result: {
          blockTime: 1733300004,
          meta: { err: null, fee: 15_000 },
          transaction: {
            message: {
              accountKeys: [
                { pubkey: VALID_WALLET_1, signer: true },
                { pubkey: VALID_WALLET_2, signer: true },
              ],
              instructions: [{ programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" }],
            },
          },
        },
      });
    }
    return jsonRes({
      jsonrpc: "2.0",
      id: 1,
      result: {
        blockTime: 1733300000,
        meta: {
          err: null,
          fee: 105_000,
          computeUnitsConsumed: 100_000,
          preBalances: [1_000_000_000, 1_000_000],
          postBalances: [999_395_000, 1_500_000],
          innerInstructions: [
            {
              instructions: [
                { programId: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb" },
              ],
            },
          ],
        },
        transaction: {
          message: {
            accountKeys: [
              { pubkey: VALID_WALLET_1, signer: true },
              {
                pubkey: "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5",
                signer: false,
              },
            ],
            instructions: [
              { programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" },
            ],
          },
        },
      },
    });
  };

  try {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const forbidden = await solanaExecRoute.GET(
        makeMockRequest(
          `https://parallax.tatthang.io/api/solana-execution?wallet=${VALID_WALLET_1}&txs=${sigOk}`,
          "203.0.113.101",
          { host: "parallax.tatthang.io" }
        )
      );
      assert.equal(forbidden.status, 403);
      assert.equal(forbidden.headers.get("cache-control"), "no-store");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }

    const badWallet = await solanaExecRoute.GET(
      makeMockRequest(
        `http://localhost/api/solana-execution?wallet=bad&txs=${sigOk}`,
        "203.0.113.102"
      )
    );
    assert.equal(badWallet.status, 400);

    const badTx = await solanaExecRoute.GET(
      makeMockRequest(
        `http://localhost/api/solana-execution?wallet=${VALID_WALLET_1}&txs=bad`,
        "203.0.113.103"
      )
    );
    assert.equal(badTx.status, 400);

    // Duplicate signatures deduped to 1 RPC call
    const dedupOk = await solanaExecRoute.GET(
      makeMockRequest(
        `http://localhost/api/solana-execution?wallet=${VALID_WALLET_1}&txs=${sigOk},${sigOk},${sigOk}`,
        "203.0.113.104"
      )
    );
    assert.equal(dedupOk.status, 200);
    assert.equal(dedupOk.headers.get("cache-control"), "no-store");
    const json = await dedupOk.json();
    assert.equal(cgCalls, 0);
    assert.equal(rpcCalls, 1);
    assert.equal(json.results.length, 1);
    assert.equal(json.summary.inspectedCount, 1);
    assert.equal(json.summary.jitoTxCount, 1);
    assert.equal(json.summary.usesToken2022, true);
    assert.deepEqual(json.summary.dexPrograms, ["Jupiter v6"]);
    assert.equal(json.summary.copyCompetitionTier, "jito_mev_protect");

    // Repeat call hits confirmedTxCache (0 additional RPC calls)
    const cachedOk = await solanaExecRoute.GET(
      makeMockRequest(
        `http://localhost/api/solana-execution?wallet=${VALID_WALLET_1}&txs=${sigOk}`,
        "203.0.113.105"
      )
    );
    assert.equal(cachedOk.status, 200);
    assert.equal(rpcCalls, 1);

    // Unrelated + failed txs produce inspectedCount=0, xray.ok=false
    const rpcCallsBeforeBad = rpcCalls;
    const badCombo = await solanaExecRoute.GET(
      makeMockRequest(
        `http://localhost/api/solana-execution?wallet=${VALID_WALLET_1}&txs=${sigUnrelated},${sigFailed}`,
        "203.0.113.106"
      )
    );
    assert.equal(badCombo.status, 200);
    const badComboJson = await badCombo.json();
    assert.equal(badComboJson.summary.inspectedCount, 0);
    assert.equal(badComboJson.xray.ok, false);
    assert.equal(rpcCalls, rpcCallsBeforeBad + 2);

    // Failed tx is NOT cached in confirmedTxCache (second query triggers a fresh RPC call)
    const failedAgain = await solanaExecRoute.GET(
      makeMockRequest(
        `http://localhost/api/solana-execution?wallet=${VALID_WALLET_1}&txs=${sigFailed}`,
        "203.0.113.116"
      )
    );
    assert.equal(failedAgain.status, 200);
    assert.equal(rpcCalls, rpcCallsBeforeBad + 3);

    // /api/unmask with observed external co-signer keeps realSigner=null while surfacing coSigners and xray.ok=true
    const unmaskCo = await unmaskRoute.GET(
      makeMockRequest(
        `http://localhost/api/unmask?relayer=${VALID_WALLET_1}&txs=${sigCoSigned}`,
        "203.0.113.117"
      )
    );
    assert.equal(unmaskCo.status, 200);
    const unmaskCoJson = await unmaskCo.json();
    assert.equal(unmaskCoJson.results[0].realSigner, null);
    assert.deepEqual(unmaskCoJson.results[0].coSigners, [VALID_WALLET_2]);
    assert.equal(unmaskCoJson.results[0].relayerRole, "fee_payer");
    assert.equal(unmaskCoJson.xray.ok, true);

    // /api/unmask excludes Jupiter attestation signer and sets xray.ok=false when 0 external signers
    const unmaskAttest = await unmaskRoute.GET(
      makeMockRequest(
        `http://localhost/api/unmask?relayer=${VALID_WALLET_1}&txs=${sigAttestOnly},${sigAttestOnly}`,
        "203.0.113.107"
      )
    );
    assert.equal(unmaskAttest.status, 200);
    const unmaskJson = await unmaskAttest.json();
    assert.equal(unmaskJson.results.length, 1);
    assert.equal(unmaskJson.results[0].realSigner, null);
    assert.deepEqual(unmaskJson.results[0].attestationSigners, [jupAttest]);
    assert.equal(unmaskJson.xray.ok, false);

    // Sanitized RPC error does not leak raw upstream text
    solanaLib.resetSolanaTxCacheForTests();
    globalThis.fetch = async () =>
      jsonRes({ jsonrpc: "2.0", id: 1, error: { code: -32005, message: "secret internal node stacktrace" } });
    const errRes = await solanaExecRoute.GET(
      makeMockRequest(
        `http://localhost/api/solana-execution?wallet=${VALID_WALLET_1}&txs=${sigOk}`,
        "203.0.113.108"
      )
    );
    const errJson = await errRes.json();
    assert.equal(errJson.results[0].rpcErrored, true);
    assert.doesNotMatch(errJson.results[0].errorReason, /secret internal/i);
  } finally {
    solanaLib.resetSolanaTxCacheForTests();
    globalThis.fetch = prevFetch;
  }
});

test("/api/resolve supports classic .sol SNS domains, rejects off-curve/mint targets (422), enforces 403 & 0-fetch demo", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;

  let fetchCalls = 0;
  delete process.env.COINGECKO_API_KEY;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return jsonRes({}, 500);
  };

  try {
    const offlineDomain = await resolveRoute.GET(
      makeMockRequest("http://localhost/api/resolve?address=toly.sol", "203.0.113.110")
    );
    assert.equal(offlineDomain.status, 503);
    assert.equal(offlineDomain.headers.get("cache-control"), "no-store");
    assert.equal(fetchCalls, 0);

    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const bareForbidden = await resolveRoute.GET(
        makeMockRequest("https://parallax.tatthang.io/api/resolve?address=toly.sol", "203.0.113.109", {
          host: "parallax.tatthang.io",
        })
      );
      assert.equal(bareForbidden.status, 403);
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }

    process.env.COINGECKO_API_KEY = "live-sns-test";
    const SOL_TLD = new PublicKey("58PwtjSDuFHuUkYjH9BYnnQKHfwo9reZhC2zMJv9JPkx");
    const TOLY_OWNER = new PublicKey("86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY");
    const [OFF_CURVE_PDA] = await PublicKey.findProgramAddress(
      [Buffer.from("nft_record")],
      new PublicKey("nftD3vbNkNqfj2Sd3HZwbpw4BxxKWr4AjGb9X38JeZk")
    );
    const snsBuf = Buffer.alloc(96);
    Buffer.from(SOL_TLD.toBytes()).copy(snsBuf, 0);
    Buffer.from(TOLY_OWNER.toBytes()).copy(snsBuf, 32);

    const offCurveBuf = Buffer.alloc(96);
    Buffer.from(SOL_TLD.toBytes()).copy(offCurveBuf, 0);
    Buffer.from(OFF_CURVE_PDA.toBytes()).copy(offCurveBuf, 32);

    const EMPTY_OWNER = new PublicKey("GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq");
    const UNKNOWN_OWNER = new PublicKey("AEtL29wgARtujVynpgoDtUMLvM7NmZ6WALcjD2NjU8Dk");
    const ERR_OWNER = new PublicKey("AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51");

    const emptyOwnerBuf = Buffer.alloc(96);
    Buffer.from(SOL_TLD.toBytes()).copy(emptyOwnerBuf, 0);
    Buffer.from(EMPTY_OWNER.toBytes()).copy(emptyOwnerBuf, 32);

    const unknownOwnerBuf = Buffer.alloc(96);
    Buffer.from(SOL_TLD.toBytes()).copy(unknownOwnerBuf, 0);
    Buffer.from(UNKNOWN_OWNER.toBytes()).copy(unknownOwnerBuf, 32);

    const errOwnerBuf = Buffer.alloc(96);
    Buffer.from(SOL_TLD.toBytes()).copy(errOwnerBuf, 0);
    Buffer.from(ERR_OWNER.toBytes()).copy(errOwnerBuf, 32);

    const offCurvePda = await solanaLib.deriveSolDomainPda("tokenized-domain.sol");
    const rpcErrPda = await solanaLib.deriveSolDomainPda("rpc-fail-domain.sol");
    const emptyOwnerPda = await solanaLib.deriveSolDomainPda("empty-owner.sol");
    const unknownOwnerPda = await solanaLib.deriveSolDomainPda("unknown-owner.sol");
    const ownerErrPda = await solanaLib.deriveSolDomainPda("owner-rpc-err.sol");

    globalThis.fetch = async (url, init) => {
      fetchCalls += 1;
      const bodyStr = String(init?.body ?? "");
      if (bodyStr.includes("FX1APjKbFu6M8GKb3dGXcZLXjxX4fGaYwvHqb5Vaee8q")) {
        return jsonRes({
          jsonrpc: "2.0",
          id: 1,
          result: {
            value: {
              owner: "namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX",
              data: [snsBuf.toString("base64"), "base64"],
            },
          },
        });
      }
      if (bodyStr.includes(TOLY_OWNER.toBase58())) {
        return jsonRes({
          jsonrpc: "2.0",
          id: 1,
          result: {
            value: {
              owner: "11111111111111111111111111111111",
              executable: false,
            },
          },
        });
      }
      if (offCurvePda && bodyStr.includes(offCurvePda)) {
        return jsonRes({
          jsonrpc: "2.0",
          id: 1,
          result: {
            value: {
              owner: "namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX",
              data: [offCurveBuf.toString("base64"), "base64"],
            },
          },
        });
      }
      if (emptyOwnerPda && bodyStr.includes(emptyOwnerPda)) {
        return jsonRes({
          jsonrpc: "2.0",
          id: 1,
          result: {
            value: {
              owner: "namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX",
              data: [emptyOwnerBuf.toString("base64"), "base64"],
            },
          },
        });
      }
      if (bodyStr.includes(EMPTY_OWNER.toBase58())) {
        return jsonRes({ jsonrpc: "2.0", id: 1, result: { value: null } });
      }
      if (unknownOwnerPda && bodyStr.includes(unknownOwnerPda)) {
        return jsonRes({
          jsonrpc: "2.0",
          id: 1,
          result: {
            value: {
              owner: "namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX",
              data: [unknownOwnerBuf.toString("base64"), "base64"],
            },
          },
        });
      }
      if (bodyStr.includes(UNKNOWN_OWNER.toBase58())) {
        return jsonRes({
          jsonrpc: "2.0",
          id: 1,
          result: {
            value: {
              owner: "BPFLoader2111111111111111111111111111111111",
              executable: false,
            },
          },
        });
      }
      if (ownerErrPda && bodyStr.includes(ownerErrPda)) {
        return jsonRes({
          jsonrpc: "2.0",
          id: 1,
          result: {
            value: {
              owner: "namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX",
              data: [errOwnerBuf.toString("base64"), "base64"],
            },
          },
        });
      }
      if (bodyStr.includes(ERR_OWNER.toBase58())) {
        return jsonRes({}, 503);
      }
      if (rpcErrPda && bodyStr.includes(rpcErrPda)) {
        return jsonRes({}, 503);
      }
      return jsonRes({ jsonrpc: "2.0", id: 1, result: { value: null } });
    };

    const liveResolved = await resolveRoute.GET(
      makeMockRequest("http://localhost/api/resolve?address=toly.sol", "203.0.113.111")
    );
    assert.equal(liveResolved.status, 200);
    assert.match(liveResolved.headers.get("cache-control") ?? "", /private/);
    const liveJson = await liveResolved.json();
    assert.equal(liveJson.address, TOLY_OWNER.toBase58());
    assert.equal(liveJson.resolvedFromDomain, "toly.sol");
    assert.equal(liveJson.resolutionScope, "classic_registry_owner");
    assert.equal(liveJson.ownerVerified, true);
    assert.equal(liveJson.kind, "wallet");

    const emptyOwnerRes = await resolveRoute.GET(
      makeMockRequest("http://localhost/api/resolve?address=empty-owner.sol", "203.0.113.118")
    );
    assert.equal(emptyOwnerRes.status, 422);
    assert.equal(emptyOwnerRes.headers.get("cache-control"), "no-store");

    const unknownOwnerRes = await resolveRoute.GET(
      makeMockRequest("http://localhost/api/resolve?address=unknown-owner.sol", "203.0.113.119")
    );
    assert.equal(unknownOwnerRes.status, 422);
    assert.equal(unknownOwnerRes.headers.get("cache-control"), "no-store");

    const ownerRpcErrRes = await resolveRoute.GET(
      makeMockRequest("http://localhost/api/resolve?address=owner-rpc-err.sol", "203.0.113.120")
    );
    assert.equal(ownerRpcErrRes.status, 503);
    assert.equal(ownerRpcErrRes.headers.get("cache-control"), "no-store");

    const offCurveRes = await resolveRoute.GET(
      makeMockRequest("http://localhost/api/resolve?address=tokenized-domain.sol", "203.0.113.112")
    );
    assert.equal(offCurveRes.status, 422);
    assert.equal(offCurveRes.headers.get("cache-control"), "no-store");

    const rpcErrRes = await resolveRoute.GET(
      makeMockRequest("http://localhost/api/resolve?address=rpc-fail-domain.sol", "203.0.113.113")
    );
    assert.equal(rpcErrRes.status, 503);
    assert.equal(rpcErrRes.headers.get("cache-control"), "no-store");

    const notFoundDomain = await resolveRoute.GET(
      makeMockRequest(
        "http://localhost/api/resolve?address=unregistered-domain-xyz99.sol",
        "203.0.113.114"
      )
    );
    assert.equal(notFoundDomain.status, 404);
    assert.equal(notFoundDomain.headers.get("cache-control"), "no-store");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("/api/audit/token propagates Token-2022 extensions and snapshot equity extensions accurately", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.COINGECKO_API_KEY = "token-2022-test";

  const token2022Mint = new PublicKey(new Uint8Array(32).fill(41)).toBase58();
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("coingecko.com")) {
      if (u.includes("/top_holders")) {
        return jsonRes({ data: { attributes: { holders: [] } } });
      }
      if (u.includes("/top_traders")) {
        return jsonRes({ data: { attributes: { traders: [] } } });
      }
      if (u.includes("/info")) {
        return jsonRes({
          data: {
            attributes: {
              symbol: "NVDAX",
              name: "NVIDIA xStock",
              gt_score: 82,
            },
          },
        });
      }
      if (u.includes(`/tokens/${token2022Mint}`)) {
        return jsonRes({
          data: {
            attributes: {
              address: token2022Mint,
              symbol: "NVDAX",
              name: "NVIDIA xStock",
              price_usd: "142.5",
              volume_usd: { h24: "250000" },
              total_reserve_in_usd: "500000",
            },
          },
          included: [
            {
              attributes: {
                address: POOL_ADDR,
                name: "NVDAX / USDC",
                reserve_in_usd: "500000",
                base_token_price_usd: "142.5",
                volume_usd: { h24: "250000" },
              },
              relationships: {
                base_token: { data: { id: `solana_${token2022Mint}` } },
                quote_token: { data: { id: "solana_EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" } },
                dex: { data: { id: "raydium" } },
              },
            },
          ],
        });
      }
      if (u.includes("/trades")) {
        return jsonRes({ data: [] });
      }
      if (u.includes("/search/pools")) {
        return jsonRes({ data: [], included: [] });
      }
    }
    return jsonRes({
      jsonrpc: "2.0",
      id: 1,
      result: {
        value: {
          owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
          executable: false,
          data: {
            parsed: {
              type: "mint",
              info: {
                mintAuthority: VALID_WALLET_1,
                freezeAuthority: null,
                extensions: [
                  { extension: "permanentDelegate", state: { delegate: VALID_WALLET_1 } },
                  { extension: "pausableConfig", state: {} },
                ],
              },
            },
          },
        },
      },
    });
  };

  try {
    const res = await tokenRoute.GET(
      makeMockRequest(
        `http://localhost/api/audit/token?address=${token2022Mint}`,
        "203.0.113.115"
      )
    );
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.audit.safety.tokenProgramStandard, "token-2022");
    assert.equal(json.audit.safety.tokenExtensions?.status, "verified_present");
    assert.equal(json.audit.safety.tokenExtensions?.permanentDelegate, true);
    assert.equal(json.audit.safety.tokenExtensions?.pausable, true);

    const stonkSnap = realityIndex.getDemoTokenAudit(TOKEN_MINT);
    assert.equal(stonkSnap?.audit.safety.tokenProgramStandard, "spl-token");
    const spcxSnap = realityIndex.getDemoTokenAudit("Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8");
    assert.equal(spcxSnap?.audit.safety.tokenProgramStandard, "token-2022");
    assert.equal(spcxSnap?.audit.safety.tokenExtensions?.permanentDelegate, true);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("/api/quote returns Jupiter v1 round-trip cost with 0 CoinGecko calls and enforces 400/403", async () => {
  const prevFetch = globalThis.fetch;
  jupiterLib.resetJupiterQuoteCacheForTests();
  solanaLib.resetMintDecimalsCacheForTests();
  let cgCalls = 0;

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("coingecko.com")) {
      cgCalls += 1;
      return jsonRes({}, 500);
    }
    if (u.includes("inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v")) {
      return jsonRes({
        inAmount: "1000000000",
        outAmount: "700000000",
        priceImpactPct: "0.001",
        contextSlot: 477601000,
        routePlan: [{ swapInfo: { label: "Raydium" } }],
      });
    }
    if (u.includes("api.jup.ag") || u.includes("lite-api.jup.ag")) {
      return jsonRes({
        inAmount: "700000000",
        outAmount: "995000000",
        priceImpactPct: "0.001",
        contextSlot: 477601001,
        routePlan: [{ swapInfo: { label: "Orca" } }],
      });
    }
    return jsonRes({}, 404);
  };

  try {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const forbidden = await quoteRoute.GET(
        makeMockRequest(`https://parallax.tatthang.io/api/quote?mint=${TOKEN_MINT}&sizeUsd=1000`, "203.0.113.130", {
          host: "parallax.tatthang.io",
        })
      );
      assert.equal(forbidden.status, 403);
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }

    const badUsdc = await quoteRoute.GET(
      makeMockRequest(
        "http://localhost/api/quote?mint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&sizeUsd=1000",
        "203.0.113.131"
      )
    );
    assert.equal(badUsdc.status, 400);

    const badSize = await quoteRoute.GET(
      makeMockRequest(`http://localhost/api/quote?mint=${TOKEN_MINT}&sizeUsd=999`, "203.0.113.132")
    );
    assert.equal(badSize.status, 400);

    const ok = await quoteRoute.GET(
      makeMockRequest(`http://localhost/api/quote?mint=${TOKEN_MINT}&sizeUsd=1000&decimals=8`, "203.0.113.133")
    );
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("cache-control"), "no-store");
    const json = await ok.json();
    assert.equal(cgCalls, 0);
    assert.equal(json.quote.roundTripCostBps, 50);
    assert.equal(json.quote.roundTripLossUsd, 5);
    assert.equal(json.quote.buyContextSlot, 477601000);
    assert.equal(json.quote.sellContextSlot, 477601001);
    assert.equal(json.xray.ok, true);
  } finally {
    jupiterLib.resetJupiterQuoteCacheForTests();
    globalThis.fetch = prevFetch;
  }
});

test("/api/tick-replay enforces demo 503, 403 same-origin, cursor pagination, truncated non-caching, and wallet-isolated tape cache", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevFetch = globalThis.fetch;
  coingeckoLib.resetTickTapeCacheForTests();
  delete process.env.COINGECKO_API_KEY;
  let fetchCalls = 0;

  const swapTs = Math.floor(Date.now() / 1000) - 3600;
  const targetTx = "4".repeat(88);
  const seenUrls = [];
  let simulateTruncated = false;

  globalThis.fetch = async (url) => {
    fetchCalls += 1;
    const u = String(url);
    seenUrls.push(u);
    if (simulateTruncated) {
      const pageNum = u.includes("cursor=c") ? Number(u.match(/cursor=c(\d+)/)?.[1] ?? 1) : 1;
      return jsonRes({
        data: [],
        meta: { next_cursor: `c${pageNum + 1}` },
      });
    }
    if (!u.includes("cursor=page2cursor")) {
      return jsonRes({
        data: [
          {
            id: "self-swap",
            type: "trade",
            attributes: {
              block_number: 477_600_005,
              block_timestamp: new Date(swapTs * 1000).toISOString(),
              tx_hash: targetTx,
              tx_from_address: VALID_WALLET_1,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: TOKEN_MINT,
              price_to_in_usd: "1.00",
              volume_in_usd: "300",
              is_anomalous: false,
            },
          },
          {
            id: "wallet2-only-buy",
            type: "trade",
            attributes: {
              block_number: 477_600_009,
              block_timestamp: new Date((swapTs + 2) * 1000).toISOString(),
              tx_hash: "8".repeat(88),
              tx_from_address: VALID_WALLET_2,
              kind: "buy",
              from_token_address: SOL_MINT,
              to_token_address: TOKEN_MINT,
              price_to_in_usd: "1.03",
              volume_in_usd: "250",
              is_anomalous: false,
            },
          },
        ],
        meta: { next_cursor: "page2cursor" },
      });
    }
    return jsonRes({
      data: [
        {
          id: "other-buy",
          type: "trade",
          attributes: {
            block_number: 477_600_010,
            block_timestamp: new Date((swapTs + 3) * 1000).toISOString(),
            tx_hash: "5".repeat(88),
            tx_from_address: VALID_WALLET_3,
            kind: "buy",
            from_token_address: SOL_MINT,
            to_token_address: TOKEN_MINT,
            price_to_in_usd: "1.05",
            volume_in_usd: "400",
            is_anomalous: false,
          },
        },
      ],
      meta: { next_cursor: null },
    });
  };

  try {
    const qs = `wallet=${VALID_WALLET_1}&pool=${POOL_ADDR}&token=${TOKEN_MINT}&txHash=${targetTx}&ts=${swapTs}&kind=buy&walletPrice=1.0`;
    const demoRes = await tickReplayRoute.GET(
      makeMockRequest(`http://localhost/api/tick-replay?${qs}`, "203.0.113.135")
    );
    assert.equal(demoRes.status, 503);
    assert.equal(fetchCalls, 0);

    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const forbidden = await tickReplayRoute.GET(
        makeMockRequest(`https://parallax.tatthang.io/api/tick-replay?${qs}`, "203.0.113.136", {
          host: "parallax.tatthang.io",
        })
      );
      assert.equal(forbidden.status, 403);
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }

    process.env.COINGECKO_API_KEY = "live-tick-test";
    const ok1 = await tickReplayRoute.GET(
      makeMockRequest(`http://localhost/api/tick-replay?${qs}`, "203.0.113.137")
    );
    assert.equal(ok1.status, 200);
    assert.equal(fetchCalls, 2);
    assert.match(seenUrls[0], /per_page=300/);
    assert.match(seenUrls[1], /cursor=page2cursor/);
    const j1 = await ok1.json();
    assert.equal(j1.replay.pagesFetched, 2);
    assert.equal(j1.replay.partial, false);
    assert.equal(j1.replay.horizons[2].refPriceUsd, 1.03);
    assert.equal(j1.replay.horizons[2].dragBps, 300);

    // Same window + DIFFERENT wallet reuses raw tape (0 extra CG calls) without cross-polluting self-trade exclusion!
    const qsWallet2 = `wallet=${VALID_WALLET_2}&pool=${POOL_ADDR}&token=${TOKEN_MINT}&txHash=${targetTx}&ts=${swapTs}&kind=buy&walletPrice=1.0`;
    const ok2 = await tickReplayRoute.GET(
      makeMockRequest(`http://localhost/api/tick-replay?${qsWallet2}`, "203.0.113.138")
    );
    assert.equal(ok2.status, 200);
    assert.equal(fetchCalls, 2);
    const j2 = await ok2.json();
    assert.equal(j2.replay.horizons[2].refPriceUsd, 1.05);
    assert.equal(j2.replay.horizons[2].dragBps, 500);

    // Truncated tape (>5 pages) marks partial=true, incomplete_tape, and is NEVER cached
    coingeckoLib.resetTickTapeCacheForTests();
    simulateTruncated = true;
    const partialRes = await tickReplayRoute.GET(
      makeMockRequest(`http://localhost/api/tick-replay?${qs}`, "203.0.113.139")
    );
    assert.equal(partialRes.status, 200);
    assert.equal(fetchCalls, 7);
    const jPart = await partialRes.json();
    assert.equal(jPart.replay.truncated, true);
    assert.equal(jPart.replay.partial, true);
    assert.equal(jPart.replay.horizons[2].matchType, "incomplete_tape");

    await tickReplayRoute.GET(
      makeMockRequest(`http://localhost/api/tick-replay?${qs}`, "203.0.113.149")
    );
    assert.equal(fetchCalls, 12);
  } finally {
    coingeckoLib.resetTickTapeCacheForTests();
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("/api/tx-verify verifies confirmed slot, BigInt token deltas, and absent wallet role with 0 CoinGecko calls", async () => {
  const prevFetch = globalThis.fetch;
  solanaLib.resetSolanaTxCacheForTests();
  const txSig = "6".repeat(88);
  let cgCalls = 0;

  globalThis.fetch = async (url) => {
    if (String(url).includes("coingecko.com")) {
      cgCalls += 1;
      return jsonRes({}, 500);
    }
    return jsonRes({
      jsonrpc: "2.0",
      id: 1,
      result: {
        slot: 477_600_999,
        blockTime: 1_796_255_600,
        meta: {
          err: null,
          fee: 15_000,
          preBalances: [1_000_000_000],
          postBalances: [999_985_000],
          preTokenBalances: [
            { owner: VALID_WALLET_1, mint: TOKEN_MINT, uiTokenAmount: { amount: "10000000", decimals: 6, uiAmountString: "10" } },
          ],
          postTokenBalances: [
            { owner: VALID_WALLET_1, mint: TOKEN_MINT, uiTokenAmount: { amount: "55500000", decimals: 6, uiAmountString: "55.5" } },
          ],
        },
        transaction: {
          message: {
            accountKeys: [{ pubkey: VALID_WALLET_1, signer: true }],
            instructions: [],
          },
        },
      },
    });
  };

  try {
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const forbidden = await txVerifyRoute.GET(
        makeMockRequest(`https://parallax.tatthang.io/api/tx-verify?tx=${txSig}`, "203.0.113.140", {
          host: "parallax.tatthang.io",
        })
      );
      assert.equal(forbidden.status, 403);
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }

    const badSig = await txVerifyRoute.GET(
      makeMockRequest("http://localhost/api/tx-verify?tx=bad", "203.0.113.141")
    );
    assert.equal(badSig.status, 400);

    const ok = await txVerifyRoute.GET(
      makeMockRequest(`http://localhost/api/tx-verify?tx=${txSig}&wallet=${VALID_WALLET_1}`, "203.0.113.142")
    );
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("cache-control"), "no-store");
    const json = await ok.json();
    assert.equal(cgCalls, 0);
    assert.equal(json.verification.verified, true);
    assert.equal(json.verification.slot, 477_600_999);
    assert.equal(json.verification.walletRole, "fee_payer");
    assert.equal(json.verification.tokenChanges[0].deltaRaw, "45500000");
    assert.equal(json.verification.tokenChanges[0].deltaUiString, "45.5");

    const absentRes = await txVerifyRoute.GET(
      makeMockRequest(`http://localhost/api/tx-verify?tx=${txSig}&wallet=${VALID_WALLET_2}`, "203.0.113.152")
    );
    assert.equal(absentRes.status, 200);
    const absentJson = await absentRes.json();
    assert.equal(absentJson.verification.verified, true);
    assert.equal(absentJson.verification.walletRole, "absent");
  } finally {
    solanaLib.resetSolanaTxCacheForTests();
    globalThis.fetch = prevFetch;
  }
});

test("/actions.json & /api/actions/audit restrict Blink Memo tx strictly to verified snapshot verdicts with fixed origin", async () => {
  const prevFetch = globalThis.fetch;
  let cgCalls = 0;
  const SNAPSHOT_WALLET = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";

  globalThis.fetch = async (url) => {
    if (String(url).includes("coingecko.com")) {
      cgCalls += 1;
      return jsonRes({}, 500);
    }
    return jsonRes({
      jsonrpc: "2.0",
      id: 1,
      result: {
        value: {
          blockhash: "11111111111111111111111111111111",
          lastValidBlockHeight: 350_000_000,
        },
      },
    });
  };

  try {
    const rulesRes = await actionsJsonRoute.GET();
    assert.equal(rulesRes.status, 200);
    assert.equal(rulesRes.headers.get("x-action-version"), "2.4");
    const rulesJson = await rulesRes.json();
    assert.equal(rulesJson.rules[0].pathPattern, "/w/**");

    // Spoofed x-forwarded-host must NEVER alter Blink links; only verified snapshot wallets offer transaction action
    const getSnapRes = await actionsAuditRoute.GET(
      makeMockRequest(`https://parallax.tatthang.io/api/actions/audit?wallet=${SNAPSHOT_WALLET}`, "203.0.113.145", {
        host: "parallax.tatthang.io",
        "x-forwarded-host": "evil.vercel.app",
      })
    );
    assert.equal(getSnapRes.status, 200);
    assert.equal(getSnapRes.headers.get("x-action-version"), "2.4");
    assert.equal(cgCalls, 0);
    const snapJson = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, "src", "data", "demo-wallets.json"), "utf8")
    );
    const expectedSnapDate = String(snapJson.snapshotAt || "").slice(0, 10);
    assert.match(expectedSnapDate, /^\d{4}-\d{2}-\d{2}$/);
    const getSnapJson = await getSnapRes.json();
    assert.equal(getSnapJson.type, "action");
    assert.equal(getSnapJson.disabled, undefined);
    assert.ok(getSnapJson.description.includes(expectedSnapDate));
    assert.equal(getSnapJson.links.actions[0].type, "transaction");
    assert.ok(getSnapJson.links.actions[0].href.startsWith("https://parallax.tatthang.io/"));
    assert.doesNotMatch(getSnapJson.icon, /evil\.vercel\.app/);

    // Non-snapshot address (even wSOL mint) must NOT expose a transaction action or claim score=LIVE
    const getUnscoredRes = await actionsAuditRoute.GET(
      makeMockRequest(`https://parallax.tatthang.io/api/actions/audit?wallet=${SOL_MINT}`, "203.0.113.148", {
        host: "parallax.tatthang.io",
      })
    );
    assert.equal(getUnscoredRes.status, 200);
    const getUnscoredJson = await getUnscoredRes.json();
    assert.equal(getUnscoredJson.disabled, undefined);
    assert.equal(getUnscoredJson.links.actions[0].type, "external-link");
    assert.equal(
      getUnscoredJson.links.actions.some((a) => a.type === "transaction"),
      false
    );
    assert.doesNotMatch(JSON.stringify(getUnscoredJson), /score=LIVE|LIVE Pre-Copy/i);

    const postBad = await actionsAuditRoute.POST(
      makeMockRequest(`https://parallax.tatthang.io/api/actions/audit?wallet=${SNAPSHOT_WALLET}`, "203.0.113.146", {
        host: "parallax.tatthang.io",
      })
    );
    assert.equal(postBad.status, 400);

    const postUnscored = await actionsAuditRoute.POST({
      ...makeMockRequest(`https://parallax.tatthang.io/api/actions/audit?wallet=${SOL_MINT}`, "203.0.113.149", {
        host: "parallax.tatthang.io",
      }),
      json: async () => ({ account: VALID_WALLET_2 }),
    });
    assert.equal(postUnscored.status, 422);

    const postOk = await actionsAuditRoute.POST({
      ...makeMockRequest(`https://parallax.tatthang.io/api/actions/audit?wallet=${SNAPSHOT_WALLET}`, "203.0.113.147", {
        host: "parallax.tatthang.io",
      }),
      json: async () => ({ account: VALID_WALLET_2 }),
    });
    assert.equal(postOk.status, 200);
    assert.equal(cgCalls, 0);
    const postJson = await postOk.json();
    assert.equal(postJson.type, "transaction");
    const rawTxBuf = Buffer.from(postJson.transaction, "base64");
    assert.ok(rawTxBuf.length > 80);
    const memoStr = rawTxBuf.toString("latin1");
    assert.ok(
      memoStr.includes(`PARALLAX|v1|src=snapshot|asof=${expectedSnapDate}|w=GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq`)
    );
    assert.doesNotMatch(memoStr, /ref=/);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("NVDAx audit applies scaledUiAmountConfig, deduplicates RWA issuers, fails open on 503 /rwas, and skips Redis telemetry on 403/429", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevRedisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevRedisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevVercel = process.env.VERCEL;
  const prevFetch = globalThis.fetch;

  const NVDAX_MINT = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
  const NVDAX_FAILOPEN_MINT = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB";
  const redisPipelineCalls = [];
  let failOpenRwa = false;

  process.env.COINGECKO_API_KEY = "rwa-route-test-key";
  process.env.UPSTASH_REDIS_REST_URL = "https://example-redis.upstash.io";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-redis-token";
  process.env.VERCEL = "1";

  const mockAuditFetch = async (url, init) => {
    const u = String(url);
    if (u.startsWith("https://example-redis.upstash.io")) {
      redisPipelineCalls.push({ url: u, body: String(init?.body ?? "") });
      return jsonRes([]);
    }
    if (u.includes("/onchain/networks/solana/tokens/") && !u.includes("/info") && !u.includes("/top_")) {
      return jsonRes({
        data: {
          id: "solana_nvdax",
          type: "token",
          attributes: {
            address: NVDAX_MINT,
            name: "NVIDIA xStock",
            symbol: "NVDAx",
            decimals: 8,
            price_usd: "134.59",
            market_cap_usd: "24000000",
            total_reserve_in_usd: "2200000",
            volume_usd: { h24: "4100000" },
          },
        },
        included: [
          {
            id: "solana_pool_1",
            type: "pool",
            attributes: {
              address: POOL_ADDR,
              name: "NVDAx / USDC",
              reserve_in_usd: "2200000",
              volume_usd: { h24: "4100000" },
              base_token_price_usd: "134.59",
              pool_created_at: "2026-06-01T00:00:00Z",
            },
            relationships: {
              dex: { data: { id: "raydium" } },
              base_token: { data: { id: `solana_${NVDAX_MINT}` } },
              quote_token: { data: { id: "solana_EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" } },
            },
          },
        ],
      });
    }
    if (u.includes("/info")) {
      return jsonRes({
        data: {
          id: "info_1",
          type: "token_info",
          attributes: { symbol: "NVDAx", name: "NVIDIA xStock", gt_score: 91 },
        },
      });
    }
    if (u.includes("/top_holders")) {
      return jsonRes({
        data: { id: "h1", type: "top_holders", attributes: { holders: [] } },
      });
    }
    if (u.includes("/top_traders")) {
      return jsonRes({
        data: { id: "t1", type: "top_traders", attributes: { traders: [] } },
      });
    }
    if (u.includes("/trades")) {
      return jsonRes({ data: [] });
    }
    if (u.includes("/search/pools")) {
      return jsonRes({ data: [], included: [] });
    }
    if (u.includes("/rwas/")) {
      if (failOpenRwa) {
        return jsonRes({ error: "upstream outage" }, 503);
      }
      return jsonRes({
        id: "nvidia",
        name: "NVIDIA",
        symbol: "NVDA",
        asset_type: "stock",
        tokenized_market_data: {
          current_price: 134.2116,
          market_cap: 350000000,
          total_volume: 95000000,
          last_updated: "2026-12-06T09:15:00Z",
        },
        perps_market_data: { volume_24h: 1900000000, open_interest_24h: 840000000 },
        tokens: [
          { id: "nvda-xstock", issuer_details: { id: "xstocks", name: "xStocks" } },
          { id: "nvda-ondo", issuer_details: { id: "ondo", name: "Ondo Finance" } },
          { id: "nvda-dup", issuer_details: { id: "xstocks", name: "xStocks" } },
        ],
      });
    }
    // Solana RPC getAccountInfo returning scaledUiAmountConfig
    const reqBody = JSON.parse(String(init?.body ?? "{}"));
    if (reqBody.method === "getAccountInfo") {
      return jsonRes({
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
      });
    }
    return jsonRes({ jsonrpc: "2.0", id: 1, result: { value: [] } });
  };

  globalThis.fetch = mockAuditFetch;

  try {
    // 1. Blocked 403 and rate-limited 429 must NEVER write telemetry to Redis /pipeline
    const blockedRes = await tokenRoute.GET(
      makeMockRequest(`https://parallax.tatthang.io/api/audit/token?address=${NVDAX_MINT}`, "203.0.113.210", {
        origin: "https://evil.example.com",
        host: "parallax.tatthang.io",
      })
    );
    assert.equal(blockedRes.status, 403);
    assert.equal(redisPipelineCalls.filter((c) => c.url.includes("/pipeline")).length, 0);

    // Trigger per-IP rate limit on 21st request to trending from fresh IP without writing rate_limited telemetry
    for (let i = 0; i < 60; i += 1) {
      const r = await trendingRoute.GET(
        makeMockRequest("https://parallax.tatthang.io/api/trending", "203.0.113.211", {
          origin: "https://parallax.tatthang.io",
          host: "parallax.tatthang.io",
        })
      );
      if (r.status === 429) break;
    }
    const callsBefore429 = redisPipelineCalls.filter((c) => c.url.includes("/pipeline")).length;
    const rlRes = await trendingRoute.GET(
      makeMockRequest("https://parallax.tatthang.io/api/trending", "203.0.113.211", {
        origin: "https://parallax.tatthang.io",
        host: "parallax.tatthang.io",
      })
    );
    assert.equal(rlRes.status, 429);
    const callsAfter429 = redisPipelineCalls.filter((c) => c.url.includes("/pipeline")).length;
    assert.equal(callsAfter429, callsBefore429);

    // 2. NVDAx success with scaledUiAmountConfig + deduplicated issuers + rwas-id docs URL
    failOpenRwa = false;
    const okRes = await tokenRoute.GET(
      makeMockRequest(`https://parallax.tatthang.io/api/audit/token?address=${NVDAX_MINT}`, "203.0.113.212", {
        origin: "https://parallax.tatthang.io",
        host: "parallax.tatthang.io",
      })
    );
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.audit.rwaBenchmark.issuerCount, 2);
    assert.equal(okJson.audit.rwaBenchmark.tokenListingsCount, 3);
    assert.equal(okJson.audit.rwaBenchmark.scaledUiAmountMultiplier, 1.00282);
    assert.equal(okJson.audit.rwaBenchmark.premiumVsGlobalPct, 0);
    assert.equal(okJson.audit.rwaBenchmark.rawPremiumVsGlobalPct, 0.28);
    assert.equal(okJson.audit.rwaBenchmarkUnavailable, false);
    const rwaTrace = okJson.xray.find((t) => String(t.label).includes("RWA Global Benchmark"));
    assert.equal(rwaTrace?.docsUrl, "https://docs.coingecko.com/reference/rwas-id");

    // 3. RWA 503 fail-open returns HTTP 200 with rwaBenchmarkUnavailable=true and Cache-Control: no-store
    failOpenRwa = true;
    const foRes = await tokenRoute.GET(
      makeMockRequest(`https://parallax.tatthang.io/api/audit/token?address=${NVDAX_FAILOPEN_MINT}`, "203.0.113.213", {
        origin: "https://parallax.tatthang.io",
        host: "parallax.tatthang.io",
      })
    );
    assert.equal(foRes.status, 200);
    assert.equal(foRes.headers.get("cache-control"), "no-store");
    const foJson = await foRes.json();
    assert.equal(foJson.audit.rwaBenchmark, null);
    assert.equal(foJson.audit.rwaBenchmarkUnavailable, true);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
    if (prevRedisUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevRedisUrl;
    if (prevRedisToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevRedisToken;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  }
});

test("Path 2 route checks: wallet/trades cursor pagination merges unique swaps and /api/audit/token?source=snapshot uses 0 CG calls", async () => {
  const prevFetch = globalThis.fetch;
  const prevKey = process.env.COINGECKO_API_KEY;
  process.env.COINGECKO_API_KEY = "CG-TEST-LIVE-KEY-PAGE";

  const PAGE_WALLET = new PublicKey(new Uint8Array(32).fill(42)).toBase58();
  const MINT_A = "PageMintA11111111111111111111111111111111111";
  const POOL_A = "PagePoolA11111111111111111111111111111111111";
  const SOL_MINT = "So11111111111111111111111111111111111111112";
  const STONK_MINT = "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx";
  const baseSec = 1_796_255_400;

  let cgCallsOnSnapshotToken = 0;
  const walletTradeUrls = [];

  globalThis.fetch = async (input) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.includes("api.mainnet-beta.solana.com")) {
      return jsonRes({
        jsonrpc: "2.0",
        id: 1,
        result: { value: { owner: "11111111111111111111111111111111", executable: false } },
      });
    }
    if (url.includes("pro-api.coingecko.com")) {
      if (url.includes(STONK_MINT)) {
        cgCallsOnSnapshotToken += 1;
      }
      if (url.includes("/pnl")) {
        return jsonRes({
          data: {
            id: PAGE_WALLET,
            type: "wallet_pnl",
            attributes: {
              wallet_address: PAGE_WALLET,
              total_realized_pnl_usd: "12000",
              total_unrealized_pnl_usd: "0",
              win_rate: 60,
              total_tokens: 2,
              networks: [],
              token_stats: [
                {
                  network: "solana",
                  address: MINT_A,
                  name: "PA",
                  symbol: "PA",
                  decimals: 6,
                  realized_pnl_usd: "12000",
                  unrealized_pnl_usd: "0",
                  average_buy_price_usd: "0.10",
                  average_sell_price_usd: "0.15",
                  total_buy_count: 6,
                  total_sell_count: 6,
                  total_buy_token_amount: "1000",
                  total_sell_token_amount: "1000",
                  total_buy_usd: "100",
                  total_sell_usd: "150",
                },
              ],
            },
          },
        });
      }
      if (url.includes("/trades")) {
        walletTradeUrls.push(url);
        const u = new URL(url);
        const cur = u.searchParams.get("cursor");
        const mk = (id, txHash, mOffset, kind) => ({
          id,
          type: "trade",
          attributes: {
            pool_address: POOL_A,
            pool_dex: "meteora",
            block_number: 500 + mOffset,
            block_timestamp: new Date((baseSec + mOffset * 60 + 5) * 1_000).toISOString(),
            tx_hash: txHash,
            tx_from_address: PAGE_WALLET,
            kind,
            from_token_address: kind === "buy" ? SOL_MINT : MINT_A,
            to_token_address: kind === "buy" ? MINT_A : SOL_MINT,
            from_token_amount: "1",
            to_token_amount: "100",
            price_from_in_usd: kind === "buy" ? "100" : "0.10",
            price_to_in_usd: kind === "buy" ? "0.10" : "100",
            volume_in_usd: "100",
            is_anomalous: false,
          },
        });
        if (!cur) {
          return jsonRes({
            data: Array.from({ length: 8 }, (_, i) =>
              mk(`p1-${i}`, `tx-p1-${i}`, 60 + i * 20, i % 2 === 0 ? "buy" : "sell")
            ),
            meta: { next_cursor: "cursor-page-2" },
          });
        }
        if (cur === "cursor-page-2") {
          return jsonRes({
            data: [
              // Duplicate item id from page 1 must be deduplicated
              mk("p1-0", "tx-p1-0", 60, "buy"),
              ...Array.from({ length: 6 }, (_, i) =>
                mk(`p2-${i}`, `tx-p2-${i}`, i * 8, i % 2 === 0 ? "buy" : "sell")
              ),
            ],
            meta: { next_cursor: "cursor-page-3" },
          });
        }
        if (cur === "cursor-page-3") {
          // Simulate upstream 500 on page 3: fail-open preserves pages 1 + 2!
          return jsonRes({ error: "transient" }, 500);
        }
      }
      if (url.includes("/transfers")) {
        return jsonRes({ data: [] });
      }
      if (url.includes("/balances")) {
        return jsonRes({
          data: {
            id: PAGE_WALLET,
            type: "wallet_balance",
            attributes: { wallet_address: PAGE_WALLET, total_value_usd: "0", total_holdings: 0, balances: [] },
          },
        });
      }
      if (url.includes("/ohlcv/minute")) {
        return jsonRes({
          data: {
            attributes: {
              ohlcv_list: Array.from({ length: 240 }, (_, m) => [
                baseSec + m * 60,
                0.1,
                0.1003,
                0.0998,
                0.1001,
                20_000,
              ]),
            },
          },
          meta: { base: { address: MINT_A, symbol: "PA" }, quote: { address: SOL_MINT, symbol: "SOL" } },
        });
      }
    }
    return jsonRes({}, 404);
  };

  try {
    // 1. Token snapshot query parameter returns demo snapshot with 0 CoinGecko calls even when API key is configured
    const snapTokenRes = await tokenRoute.GET(
      makeMockRequest(
        `https://parallax.tatthang.io/api/audit/token?address=${STONK_MINT}&source=snapshot`,
        "203.0.113.220",
        { origin: "https://parallax.tatthang.io", host: "parallax.tatthang.io" }
      )
    );
    assert.equal(snapTokenRes.status, 200);
    const snapTokenJson = await snapTokenRes.json();
    assert.equal(snapTokenJson.demoMode, true);
    assert.equal(cgCallsOnSnapshotToken, 0);

    // 1b. Unknown mint with ?source=snapshot returns 404 snapshot_unavailable with 0 live CoinGecko calls
    const missingSnapMint = new PublicKey(new Uint8Array(32).fill(77)).toBase58();
    const missingSnapRes = await tokenRoute.GET(
      makeMockRequest(
        `https://parallax.tatthang.io/api/audit/token?address=${missingSnapMint}&source=snapshot`,
        "203.0.113.220",
        { origin: "https://parallax.tatthang.io", host: "parallax.tatthang.io" }
      )
    );
    assert.equal(missingSnapRes.status, 404);
    const missingSnapJson = await missingSnapRes.json();
    assert.equal(missingSnapJson.code, "snapshot_unavailable");
    assert.equal(cgCallsOnSnapshotToken, 0);

    // 2. Wallet audit merges paginated trades (page 1: 8 + page 2: 6 unique = 14 unique swaps) and survives page 3 fail-open
    const walletRes = await walletRoute.GET(
      makeMockRequest(
        `https://parallax.tatthang.io/api/audit/wallet?address=${PAGE_WALLET}`,
        "203.0.113.221",
        { origin: "https://parallax.tatthang.io", host: "parallax.tatthang.io" }
      )
    );
    assert.equal(walletRes.status, 200);
    const walletJson = await walletRes.json();
    assert.equal(walletJson.audit.cadence.uniqueTxCount, 14);
    assert.ok(walletTradeUrls.some((u) => u.includes("cursor=cursor-page-2")));
    assert.ok(walletJson.xray.some((t) => String(t.label).includes("(p2)")));
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
  }
});

test("POST /api/simulate enforces size-gate-first 0-fetch, decodes Token-2022 ATA PASS, never leaks swapTransaction, classifies 6001 & unfunded, and enforces 403/400/429", async () => {
  const prevFetch = globalThis.fetch;
  const MINT = new PublicKey(new Uint8Array(32).fill(21)).toBase58();
  const PAYER = new PublicKey(new Uint8Array(32).fill(22)).toBase58();
  const RAW_TX_SENTINEL = "AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";

  const makePostReq = (urlStr, bodyObj, ip = "203.0.113.240", extraHeaders = {}) => {
    const base = makeMockRequest(urlStr, ip, {
      origin: "https://parallax.tatthang.io",
      host: "parallax.tatthang.io",
      "content-type": "application/json",
      ...extraHeaders,
    });
    return {
      ...base,
      json: async () => bodyObj,
    };
  };

  function assertNoSwapTxLeak(obj, rawSentinel) {
    const serialized = JSON.stringify(obj);
    assert.equal(serialized.includes("swapTransaction"), false);
    assert.equal(serialized.includes(rawSentinel), false);
  }

  let fetchCalls = 0;
  let simOutcomeMode = "pass";
  globalThis.fetch = async (url, init) => {
    fetchCalls += 1;
    const u = String(url);
    assert.equal(init?.redirect, "error");
    if (u.includes("/swap/v1/quote")) {
      return new Response(
        JSON.stringify({
          outAmount: "450000000",
          priceImpactPct: "0.0085",
          routePlan: [{ swapInfo: { label: "PumpSwap" } }],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (u.includes("/swap/v1/swap")) {
      return new Response(
        JSON.stringify({ swapTransaction: RAW_TX_SENTINEL }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (u.includes("mainnet-beta")) {
      const rpcBody = JSON.parse(String(init?.body ?? "{}"));
      if (rpcBody.method === "getAccountInfo") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              value: {
                owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (rpcBody.method === "simulateTransaction") {
        assert.equal(rpcBody.params?.[1]?.sigVerify, false);
        assert.equal(rpcBody.params?.[1]?.replaceRecentBlockhash, true);

        const inBuf = Buffer.alloc(72);
        inBuf.writeBigUInt64LE(125_000_000n, 64);
        const outBuf = Buffer.alloc(72);
        outBuf.writeBigUInt64LE(450_000_000n, 64);

        if (simOutcomeMode === "pass") {
          return new Response(
            JSON.stringify({
              jsonrpc: "2.0",
              id: 2,
              result: {
                context: { slot: 389_001_234 },
                value: {
                  err: null,
                  unitsConsumed: 142_500,
                  logs: ["Program log: Instruction: Swap", "Program success"],
                  accounts: [
                    { data: [inBuf.toString("base64"), "base64"] },
                    { data: [outBuf.toString("base64"), "base64"] },
                  ],
                },
              },
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          );
        }
        if (simOutcomeMode === "revert6001") {
          return new Response(
            JSON.stringify({
              jsonrpc: "2.0",
              id: 2,
              result: {
                context: { slot: 389_001_235 },
                value: {
                  err: { InstructionError: [2, { Custom: 6001 }] },
                  unitsConsumed: 68_200,
                  logs: ["Program JUP6 log: AnchorError occurred. Error Code: SlippageToleranceExceeded. Error Number: 6001"],
                  accounts: [null, null],
                },
              },
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          );
        }
        if (simOutcomeMode === "emptyValue") {
          return new Response(
            JSON.stringify({
              jsonrpc: "2.0",
              id: 2,
              result: {
                context: {},
                value: {},
              },
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          );
        }
        if (simOutcomeMode === "rpcErrSentinel") {
          return new Response(
            JSON.stringify({
              jsonrpc: "2.0",
              id: 2,
              error: {
                code: -32002,
                message: `Transaction simulation failed on ${RAW_TX_SENTINEL}`,
              },
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 2,
            result: {
              context: { slot: 389_001_236 },
              value: {
                err: { InstructionError: [1, { Custom: 1 }] },
                unitsConsumed: 19_000,
                logs: ["Transfer: insufficient funds", "Attempt to debit an account but found no record of a prior credit"],
                accounts: [null, null],
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
    }
    return new Response("{}", { status: 404 });
  };

  try {
    simulateLib.resetSimulateCacheForTests();

    // 0. Guarded mode WITHOUT flow => NOT_SIMULATED (FLOW_DATA_REQUIRED) with 0 upstream fetches
    const missingFlowRes = await simulateRoute.POST(
      makePostReq(
        "https://parallax.tatthang.io/api/simulate",
        { mint: MINT, sizeUsd: 25, mode: "guarded", payerAddress: PAYER },
        "203.0.113.241"
      )
    );
    assert.equal(missingFlowRes.status, 200);
    const missingFlowJson = await missingFlowRes.json();
    assert.equal(missingFlowJson.simulation.verdict, "NOT_SIMULATED");
    assert.equal(missingFlowJson.simulation.reason, "FLOW_DATA_REQUIRED");
    assert.equal(missingFlowJson.simulation.flowSource, "missing");
    assert.equal(missingFlowJson.simulation.upstreamCalls, 0);
    assert.equal(fetchCalls, 0);

    // 1. Guarded mode on $1,000 when 1m pool flow is $350 => BLOCKED_BY_SIZE_GATE with 0 fetches
    const blockedRes = await simulateRoute.POST(
      makePostReq(
        "https://parallax.tatthang.io/api/simulate",
        { mint: MINT, sizeUsd: 1000, medianPoolFlowUsd1m: 350, mode: "guarded", payerAddress: PAYER },
        "203.0.113.241"
      )
    );
    assert.equal(blockedRes.status, 200);
    const blockedJson = await blockedRes.json();
    assert.equal(blockedJson.simulation.verdict, "BLOCKED_BY_SIZE_GATE");
    assert.equal(blockedJson.simulation.upstreamCalls, 0);
    assert.equal(fetchCalls, 0);
    assertNoSwapTxLeak(blockedJson, RAW_TX_SENTINEL);

    // 2. Guarded PASS path ($25 on $350/min pool flow => 7.1% <= 10%)
    const passRes = await simulateRoute.POST(
      makePostReq(
        "https://parallax.tatthang.io/api/simulate",
        { mint: MINT, sizeUsd: 25, medianPoolFlowUsd1m: 350, mode: "guarded", payerAddress: PAYER },
        "203.0.113.241"
      )
    );
    assert.equal(passRes.status, 200);
    const passJson = await passRes.json();
    assert.equal(passJson.simulation.verdict, "PASS");
    assert.equal(passJson.simulation.outputTokenProgramId, "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
    assert.equal(passJson.simulation.simulatedOutputAtaBalanceRaw, "450000000");
    assert.equal(passJson.simulation.simulatedInputAtaBalanceRaw, "125000000");
    assert.equal(passJson.simulation.unitsConsumed, 142_500);
    assert.equal(passJson.simulation.slot, 389_001_234);
    assert.deepEqual(passJson.simulation.routeLabels, ["PumpSwap"]);
    assert.equal(passJson.simulation.readOnly, true);
    assert.equal(passJson.simulation.nothingSigned, true);
    assert.equal(passJson.xray.coingeckoCalls, 0);
    assert.ok(fetchCalls >= 4);
    assertNoSwapTxLeak(passJson, RAW_TX_SENTINEL);

    // 3. REVERT (6001 SlippageToleranceExceeded)
    simOutcomeMode = "revert6001";
    const revertRes = await simulateLib.simulateGuardedSwap({
      mint: MINT,
      sizeUsd: 1000,
      medianPoolFlowUsd1m: 350,
      mode: "stress_compare",
      payerAddress: PAYER,
    });
    assert.equal(revertRes.verdict, "REVERT");
    assert.equal(revertRes.reason, "SLIPPAGE_REVERT");
    assert.equal(revertRes.errorCode, "6001");
    assert.equal(revertRes.sizeGateBypassedForStressTest, true);
    assertNoSwapTxLeak(revertRes, RAW_TX_SENTINEL);

    // 4. NOT_SIMULATED (UNFUNDED_PAYER)
    simOutcomeMode = "unfunded";
    const unfundedRes = await simulateLib.simulateGuardedSwap({
      mint: MINT,
      sizeUsd: 25,
      medianPoolFlowUsd1m: 350,
      payerAddress: PAYER,
    });
    assert.equal(unfundedRes.verdict, "NOT_SIMULATED");
    assert.equal(unfundedRes.reason, "UNFUNDED_PAYER");
    assertNoSwapTxLeak(unfundedRes, RAW_TX_SENTINEL);

    // 4b. Empty RPC result.value ({}) MUST NOT produce PASS => NOT_SIMULATED (INCOMPLETE_RPC_RESPONSE)
    simOutcomeMode = "emptyValue";
    const emptyValRes = await simulateLib.simulateGuardedSwap({
      mint: MINT,
      sizeUsd: 25,
      medianPoolFlowUsd1m: 350,
      payerAddress: PAYER,
    });
    assert.equal(emptyValRes.verdict, "NOT_SIMULATED");
    assert.equal(emptyValRes.reason, "INCOMPLETE_RPC_RESPONSE");
    assertNoSwapTxLeak(emptyValRes, RAW_TX_SENTINEL);

    // 4c. Upstream RPC error containing RAW_TX_SENTINEL MUST NOT reflect sentinel anywhere in body
    simOutcomeMode = "rpcErrSentinel";
    const errSentinelRes = await simulateLib.simulateGuardedSwap({
      mint: MINT,
      sizeUsd: 25,
      medianPoolFlowUsd1m: 350,
      payerAddress: PAYER,
    });
    assert.equal(errSentinelRes.verdict, "NOT_SIMULATED");
    assert.equal(errSentinelRes.reason, "RPC_ERROR");
    assertNoSwapTxLeak(errSentinelRes, RAW_TX_SENTINEL);

    // 4d. Cache isolation across distinct medianPoolFlowUsd1m values (unavailable vs exceeds)
    simOutcomeMode = "pass";
    simulateLib.resetSimulateCacheForTests();
    const sNoFlowRes = await simulateRoute.POST(
      makePostReq(
        "https://parallax.tatthang.io/api/simulate",
        { mint: MINT, sizeUsd: 500, mode: "stress_compare", payerAddress: PAYER },
        "203.0.113.244"
      )
    );
    assert.equal(sNoFlowRes.status, 200);
    const sNoFlowJson = await sNoFlowRes.json();
    assert.equal(sNoFlowJson.simulation.sizeGateStatus, "unavailable");
    assert.equal(sNoFlowJson.simulation.flowSource, "missing");

    const sWithFlowRes = await simulateRoute.POST(
      makePostReq(
        "https://parallax.tatthang.io/api/simulate",
        { mint: MINT, sizeUsd: 500, medianPoolFlowUsd1m: 350, mode: "stress_compare", payerAddress: PAYER },
        "203.0.113.244"
      )
    );
    assert.equal(sWithFlowRes.status, 200);
    const sWithFlowJson = await sWithFlowRes.json();
    assert.equal(sWithFlowJson.simulation.sizeGateStatus, "exceeds");
    assert.equal(sWithFlowJson.simulation.flowSource, "client_supplied");
    assert.equal(sWithFlowJson.xray.cacheHit, false);

    // 5. Cross-origin => 403 (with VERCEL=1)
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const crossOriginRes = await simulateRoute.POST(
        makePostReq(
          "https://parallax.tatthang.io/api/simulate",
          { mint: MINT, sizeUsd: 25 },
          "203.0.113.242",
          { origin: "https://evil.example", host: "parallax.tatthang.io" }
        )
      );
      assert.equal(crossOriginRes.status, 403);
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }

    // 6. Invalid mint/size => 400
    const badRes = await simulateRoute.POST(
      makePostReq(
        "https://parallax.tatthang.io/api/simulate",
        { mint: "not-a-mint", sizeUsd: 25 },
        "203.0.113.242"
      )
    );
    assert.equal(badRes.status, 400);

    // 7. 4th request/min from same IP => 429
    const rlIp = "203.0.113.243";
    for (let i = 0; i < 3; i += 1) {
      const okR = await simulateRoute.POST(
        makePostReq(
          "https://parallax.tatthang.io/api/simulate",
          { mint: MINT, sizeUsd: 1000, medianPoolFlowUsd1m: 350, mode: "guarded" },
          rlIp
        )
      );
      assert.equal(okR.status, 200);
    }
    const limitedRes = await simulateRoute.POST(
      makePostReq(
        "https://parallax.tatthang.io/api/simulate",
        { mint: MINT, sizeUsd: 1000, medianPoolFlowUsd1m: 350, mode: "guarded" },
        rlIp
      )
    );
    assert.equal(limitedRes.status, 429);
  } finally {
    globalThis.fetch = prevFetch;
  }
});
