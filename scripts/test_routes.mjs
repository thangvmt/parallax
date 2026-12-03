import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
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

  js = js
    .replace(/from\s+"next\/server";/g, 'from "./next-server-stub.mjs";')
    .replace(/from\s+"@\/lib\/coingecko";/g, 'from "./coingecko.mjs";')
    .replace(/from\s+"@\/lib\/forensics";/g, 'from "./forensics.mjs";')
    .replace(/from\s+"@\/lib\/rate-limit";/g, 'from "./rate-limit.mjs";')
    .replace(/from\s+"@\/lib\/schemas";/g, 'from "./schemas.mjs";')
    .replace(/from\s+"@\/lib\/solana";/g, 'from "./solana.mjs";')
    .replace(/from\s+"\.\/rate-limit";/g, 'from "./rate-limit.mjs";')
    .replace(/from\s+"\.\/forensics";/g, 'from "./forensics.mjs";');

  const outPath = path.join(TMP_ROUTES_DIR, outRel);
  fs.writeFileSync(outPath, js, "utf8");
  return new URL(`file:///${outPath.replace(/\\/g, "/")}`).href;
}

transpileFile("src/lib/rate-limit.ts", "rate-limit.mjs");
transpileFile("src/lib/forensics.ts", "forensics.mjs");
transpileFile("src/lib/schemas.ts", "schemas.mjs");
transpileFile("src/lib/solana.ts", "solana.mjs");
transpileFile("src/lib/coingecko.ts", "coingecko.mjs");
const walletRouteHref = transpileFile("src/app/api/audit/wallet/route.ts", "wallet-route.mjs");
const trendingRouteHref = transpileFile("src/app/api/trending/route.ts", "trending-route.mjs");

const walletRoute = await import(walletRouteHref);
const trendingRoute = await import(trendingRouteHref);

test.after(() => {
  fs.rmSync(TMP_ROUTES_DIR, { recursive: true, force: true });
});

function makeMockRequest(urlStr, ip = "203.0.113.10") {
  const url = new URL(urlStr);
  return {
    nextUrl: url,
    headers: {
      get: (k) => (k.toLowerCase() === "x-vercel-forwarded-for" ? ip : null),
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
const VALID_WALLET_3 = "4GQeEya6ZTwvXre4Br6ZfDyfe2WQMkcDz2QbkJZazVqS";
const TOKEN_MINT = "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx";
const SOL_MINT = "So11111111111111111111111111111111111111112";
const POOL_ADDR = "Cek7ZofJtYcgTMhXWxQcFhFEW6TMfMdUUjEja1nmbEyF";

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
          attributes: { wallet_address: VALID_WALLET_1, token_stats: [] }, // missing total_realized_pnl_usd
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
      // Wrong base token (SOL_MINT instead of TOKEN_MINT)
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
            total_realized_pnl_usd: "25000",
            total_unrealized_pnl_usd: "100",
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
            id: "tr-3",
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
      return jsonRes({
        data: {
          id: POOL_ADDR,
          type: "ohlcv",
          attributes: {
            ohlcv_list: [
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
    assert.match(res.headers.get("cache-control") ?? "", /public, s-maxage=120/);
    const payload = await res.json();
    assert.equal(payload.audit.verdictTone, "green");
    assert.equal(payload.audit.coverage.degraded, false);
    assert.equal(payload.audit.coverage.ohlcvUsablePools, 1);
    assert.equal(payload.audit.ohlcvMatchedTrades, 1);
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
