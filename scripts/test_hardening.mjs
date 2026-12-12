import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { PublicKey } from "@solana/web3.js";
import ts from "typescript";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const TMP_TEST_DIR = path.join(ROOT_DIR, "node_modules", ".parallax-test");
fs.mkdirSync(TMP_TEST_DIR, { recursive: true });

function transpileToTemp(relSourcePath, outName, transforms = []) {
  let code = fs.readFileSync(path.join(ROOT_DIR, relSourcePath), "utf8");
  for (const [pattern, replacement] of transforms) {
    code = code.replace(pattern, replacement);
  }
  let js = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  js = js.replace(/from "\.\/rate-limit";/g, 'from "./rate-limit.mjs";');
  const outPath = path.join(TMP_TEST_DIR, outName);
  fs.writeFileSync(outPath, js, "utf8");
  return new URL(`file:///${outPath.replace(/\\/g, "/")}`).href;
}

const nextServerStub = `
class NextResponse {
  static json(body, init = {}) {
    const headers = new Map(Object.entries(init.headers ?? {}));
    return {
      status: init.status ?? 200,
      body,
      headers: {
        get: (k) => headers.get(k) ?? null,
        set: (k, v) => headers.set(k, v),
      },
    };
  }
}
`;

const rateLimitHref = transpileToTemp("src/lib/rate-limit.ts", "rate-limit.mjs", [
  [
    /import\s+\{\s*type\s+NextRequest,\s*NextResponse\s*\}\s+from\s+"next\/server";/,
    nextServerStub,
  ],
]);
const coingeckoHref = transpileToTemp("src/lib/coingecko.ts", "coingecko.mjs", [
  [/import\s+"server-only";/, ""],
]);
const solanaHref = transpileToTemp("src/lib/solana.ts", "solana.mjs");
const jupiterHref = transpileToTemp("src/lib/jupiter.ts", "jupiter.mjs", [
  [/import\s+"server-only";/, ""],
  [/from "\.\/solana";/, 'from "./solana.mjs";'],
]);

transpileToTemp("src/lib/forensics.ts", "forensics.mjs");

const simulateHref = transpileToTemp("src/lib/simulate.ts", "simulate.mjs", [
  [/import\s+"server-only";/, ""],
  [/from "\.\/forensics";/, 'from "./forensics.mjs";'],
  [/from "\.\/jupiter";/, 'from "./jupiter.mjs";'],
  [/from "\.\/solana";/, 'from "./solana.mjs";'],
]);
const schemasHref = transpileToTemp("src/lib/schemas.ts", "schemas.mjs", [
  [/from "\.\/forensics";/, 'from "./forensics.mjs";'],
]);
const walletConnectHref = transpileToTemp(
  "src/lib/wallet-connect.ts",
  "wallet-connect.mjs",
  [[/from "\.\/forensics";/, 'from "./forensics.mjs";']]
);

const rateLimit = await import(rateLimitHref);
const coingecko = await import(coingeckoHref);
const solana = await import(solanaHref);
const jupiter = await import(jupiterHref);
const schemas = await import(schemasHref);
const walletConnect = await import(walletConnectHref);

test.after(() => {
  fs.rmSync(TMP_TEST_DIR, { recursive: true, force: true });
});

test("rate-limit enforces LRU hard cap <= 2000 buckets, shared budget, and in-flight coalescing", async () => {
  rateLimit.resetRateLimitStateForTests();

  for (let i = 0; i < 2_500; i += 1) {
    rateLimit.checkRateLimit("flood", `198.51.100.${i}`, 5, 60_000);
  }
  assert.ok(
    rateLimit.getRateLimitBucketCount() <= 2_000,
    `Expected <= 2000 buckets, got ${rateLimit.getRateLimitBucketCount()}`
  );

  const b1 = rateLimit.consumeUpstreamBudget(4, 6, 60_000);
  const b2 = rateLimit.consumeUpstreamBudget(4, 6, 60_000);
  assert.equal(b1.allowed, true);
  assert.equal(b2.allowed, false);

  const cache = new rateLimit.CoalescedCache(20);
  let runs = 0;
  const loader = async () => {
    runs += 1;
    await new Promise((r) => setTimeout(r, 15));
    return { value: { ok: true, runs }, cacheable: true, ttlMs: 5_000 };
  };
  const results = await Promise.all([
    cache.getOrRun("same-key", loader),
    cache.getOrRun("same-key", loader),
    cache.getOrRun("same-key", loader),
    cache.getOrRun("same-key", loader),
    cache.getOrRun("same-key", loader),
  ]);
  assert.equal(runs, 1);
  assert.equal(results.length, 5);

  let nonCacheRuns = 0;
  await cache.getOrRun("degraded-key", async () => {
    nonCacheRuns += 1;
    return { value: { degraded: true }, cacheable: false, ttlMs: 5_000 };
  });
  await cache.getOrRun("degraded-key", async () => {
    nonCacheRuns += 1;
    return { value: { degraded: false }, cacheable: false, ttlMs: 5_000 };
  });
  assert.equal(nonCacheRuns, 2);
});

test("egress validators reject unapproved CoinGecko hosts, credentials, http/private Solana RPC and Upstash URLs", () => {
  assert.equal(
    coingecko.validateCoinGeckoBaseUrl("https://pro-api.coingecko.com/api/v3/"),
    "https://pro-api.coingecko.com/api/v3"
  );
  assert.throws(() =>
    coingecko.validateCoinGeckoBaseUrl("https://evil.coingecko.com.attacker.tld/api/v3")
  );
  assert.throws(() =>
    coingecko.validateCoinGeckoBaseUrl("https://user:pass@pro-api.coingecko.com/api/v3")
  );
  assert.throws(() =>
    coingecko.validateCoinGeckoBaseUrl("http://pro-api.coingecko.com/api/v3")
  );

  assert.equal(
    solana.validateSolanaRpcUrl("https://api.mainnet-beta.solana.com"),
    "https://api.mainnet-beta.solana.com/"
  );
  assert.throws(() => solana.validateSolanaRpcUrl("http://api.mainnet-beta.solana.com"));
  assert.throws(() => solana.validateSolanaRpcUrl("https://127.0.0.1:8899"));
  assert.throws(() => solana.validateSolanaRpcUrl("https://localhost/rpc"));
  assert.throws(() => solana.validateSolanaRpcUrl("https://169.254.169.254/latest"));

  assert.equal(
    rateLimit.validateUpstashRestUrl("https://my-redis.upstash.io/"),
    "https://my-redis.upstash.io"
  );
  assert.throws(() => rateLimit.validateUpstashRestUrl("http://my-redis.upstash.io"));
  assert.throws(() => rateLimit.validateUpstashRestUrl("https://127.0.0.1:8080"));
});

test("cgFetch enforces redirect:error, cache:no-store, deadline skips retries, and meters physical retries", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevBase = process.env.COINGECKO_API_BASE_URL;
  const prevBudget = process.env.COINGECKO_BUDGET_PER_MIN;
  const prevUpstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevUpstashTok = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevReqShared = process.env.PARALLAX_REQUIRE_SHARED_BUDGET;
  const prevFetch = globalThis.fetch;

  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.PARALLAX_REQUIRE_SHARED_BUDGET;
  process.env.COINGECKO_API_KEY = "unit-test-dummy-key";
  process.env.COINGECKO_API_BASE_URL = "https://pro-api.coingecko.com/api/v3";
  process.env.COINGECKO_BUDGET_PER_MIN = "10";
  rateLimit.resetRateLimitStateForTests();

  let fetchCalls = 0;
  let capturedInit = null;
  globalThis.fetch = async (_url, init) => {
    fetchCalls += 1;
    capturedInit = init;
    if (fetchCalls === 1) {
      return new Response("{}", {
        status: 503,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ data: [] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  try {
    // Physical retry metering: 503 then 200 consumes 2 budget units cleanly
    const res = await coingecko.cgFetch("/onchain/pools/megafilter");
    assert.equal(fetchCalls, 2);
    assert.equal(capturedInit?.redirect, "error");
    assert.equal(capturedInit?.cache, "no-store");
    assert.equal(capturedInit?.next, undefined);
    assert.deepEqual(res.data, { data: [] });

    const remainingCheck = rateLimit.consumeUpstreamBudget(0, 10);
    assert.equal(remainingCheck.remaining, 8);

    // Budget=1 blocks the retry attempt physically with UpstreamBudgetExceededError
    rateLimit.resetRateLimitStateForTests();
    process.env.COINGECKO_BUDGET_PER_MIN = "1";
    fetchCalls = 0;
    await assert.rejects(
      () => coingecko.cgFetch("/onchain/pools/megafilter"),
      (err) => err instanceof coingecko.UpstreamBudgetExceededError
    );
    assert.equal(fetchCalls, 1);

    // Tight deadline skips retry
    rateLimit.resetRateLimitStateForTests();
    process.env.COINGECKO_BUDGET_PER_MIN = "10";
    fetchCalls = 0;
    await assert.rejects(
      () =>
        coingecko.cgFetch("/onchain/pools/megafilter", undefined, {
          deadlineMs: Date.now() + 2_000,
        }),
      (err) => err instanceof coingecko.CoinGeckoApiError && err.status === 503
    );
    assert.equal(fetchCalls, 1);

    await assert.rejects(
      () =>
        coingecko.cgFetch("/onchain/pools/megafilter", undefined, {
          deadlineMs: Date.now() + 200,
        }),
      (err) => err instanceof coingecko.RequestBudgetExceededError
    );

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({ jsonrpc: "2.0", error: { code: -32005, message: "rate limited" } }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    const rpcRes = await solana.inspectSolanaAccount(
      "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq"
    );
    assert.equal(rpcRes.rpcErrored, true);
    assert.equal(rpcRes.kind, "unknown");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = prevKey;
    if (prevBase === undefined) delete process.env.COINGECKO_API_BASE_URL;
    else process.env.COINGECKO_API_BASE_URL = prevBase;
    if (prevBudget === undefined) delete process.env.COINGECKO_BUDGET_PER_MIN;
    else process.env.COINGECKO_BUDGET_PER_MIN = prevBudget;
    if (prevUpstashUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUpstashUrl;
    if (prevUpstashTok !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevUpstashTok;
    if (prevReqShared !== undefined) process.env.PARALLAX_REQUIRE_SHARED_BUDGET = prevReqShared;
  }
});

test("consumeSharedUpstreamBudget uses Upstash REST atomic /multi-exec, checks EXPIRE result, and honors fail-closed mode", async () => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevReq = process.env.PARALLAX_REQUIRE_SHARED_BUDGET;
  const prevFetch = globalThis.fetch;

  process.env.UPSTASH_REDIS_REST_URL = "https://mock-upstash.upstash.io";
  process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";
  rateLimit.resetRateLimitStateForTests();

  let redisCount = 0;
  let capturedBody = null;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://mock-upstash.upstash.io/multi-exec");
    assert.equal(init?.redirect, "error");
    capturedBody = JSON.parse(init?.body ?? "[]");
    redisCount += Number(capturedBody?.[0]?.[2] ?? 1);
    return new Response(
      JSON.stringify([{ result: redisCount }, { result: 1 }]),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  };

  try {
    const r1 = await rateLimit.consumeSharedUpstreamBudget(1, 2);
    assert.equal(r1.backend, "redis");
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);
    assert.equal(capturedBody[0][0], "INCRBY");
    assert.equal(capturedBody[1][0], "EXPIRE");
    assert.equal(capturedBody[1][3], "NX");

    const r2 = await rateLimit.consumeSharedUpstreamBudget(1, 2);
    assert.equal(r2.allowed, true);

    const r3 = await rateLimit.consumeSharedUpstreamBudget(1, 2);
    assert.equal(r3.allowed, false);
    assert.equal(r3.backend, "redis");

    // If EXPIRE command fails inside /multi-exec, fail closed when requireShared=true
    process.env.PARALLAX_REQUIRE_SHARED_BUDGET = "true";
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify([{ result: 1 }, { error: "ERR expire failure" }]),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    const rExpireErr = await rateLimit.consumeSharedUpstreamBudget(1, 10);
    assert.equal(rExpireErr.allowed, false);
    assert.equal(rExpireErr.backend, "redis_error");

    globalThis.fetch = async () => {
      throw new Error("redis offline");
    };
    const rErr = await rateLimit.consumeSharedUpstreamBudget(1, 10);
    assert.equal(rErr.allowed, false);
    assert.equal(rErr.backend, "redis_error");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
    if (prevReq === undefined) delete process.env.PARALLAX_REQUIRE_SHARED_BUDGET;
    else process.env.PARALLAX_REQUIRE_SHARED_BUDGET = prevReq;
  }
});

test("schema validators check nested base_token.data.id and Solana RPC unmask extracts real signer", async () => {
  assert.equal(
    schemas.validateMegafilterPayload({
      data: [
        {
          id: "p1",
          type: "pool",
          attributes: { name: "BAD" },
          relationships: { base_token: { data: { id: 12345 } } },
        },
      ],
    }),
    null
  );
  assert.ok(
    schemas.validatePoolTradesPayload({
      data: [
        {
          id: "t1",
          type: "trade",
          attributes: { kind: "buy", block_timestamp: "2026-12-03T10:00:00Z", volume_in_usd: "50" },
        },
      ],
    })
  );

  assert.equal(solana.isValidSolanaSignature("not-a-valid-sig"), false);
  const validSig = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d4444444444444444444444444444444444";
  assert.equal(solana.isValidSolanaSignature(validSig), true);

  const prevFetch = globalThis.fetch;
  const relayer = "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51";
  const realUser = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const nonSignerSig = "4eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d4444444444444444444444444444444444";
  const missingErrSig = "2eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d4444444444444444444444444444444444";
  let requestedTxVersion = null;
  globalThis.fetch = async (_url, init) => {
    const parsed = init?.body ? JSON.parse(String(init.body)) : {};
    if (parsed.method === "getTransaction") {
      requestedTxVersion = parsed.params?.[1]?.maxSupportedTransactionVersion;
      if (parsed.params?.[0] === validSig) {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              blockTime: 1796255400,
              meta: { err: null },
              transaction: {
                message: {
                  accountKeys: [
                    { pubkey: relayer, signer: true },
                    { pubkey: realUser, signer: true },
                    { pubkey: "11111111111111111111111111111111", signer: false },
                  ],
                },
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (parsed.params?.[0] === nonSignerSig) {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              blockTime: 1796255402,
              meta: { err: null },
              transaction: {
                message: {
                  accountKeys: [
                    { pubkey: realUser, signer: true },
                    { pubkey: relayer, signer: false },
                  ],
                },
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (parsed.params?.[0] === missingErrSig) {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              blockTime: 1796255403,
              meta: { fee: 5000 },
              transaction: {
                message: {
                  accountKeys: [{ pubkey: relayer, signer: true }],
                },
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      // Unrelated tx where relayer never participated
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: {
            blockTime: 1796255401,
            meta: { err: null },
            transaction: {
              message: {
                accountKeys: [{ pubkey: realUser, signer: true }],
              },
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    // getAccountInfo executable program check
    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        result: { value: { owner: "BPFLoaderUpgradeab1e11111111111111111111111", executable: true } },
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  };
  try {
    const res = await solana.unmaskRelayerTransaction(validSig, relayer);
    assert.equal(requestedTxVersion, 1);
    assert.equal(res.rpcErrored, false);
    assert.equal(res.relayerInTx, true);
    assert.equal(res.relayerRole, "fee_payer");
    assert.equal(res.feePayer, relayer);
    assert.equal(res.realSigner, null);
    assert.deepEqual(res.coSigners, [realUser]);

    const nonSignerRes = await solana.unmaskRelayerTransaction(nonSignerSig, relayer);
    assert.equal(nonSignerRes.relayerRole, "account_only");
    assert.deepEqual(nonSignerRes.coSigners, []);
    assert.match(nonSignerRes.errorReason ?? "", /did not sign/i);

    const missingErrUnmask = await solana.unmaskRelayerTransaction(missingErrSig, relayer);
    assert.equal(missingErrUnmask.realSigner, null);
    assert.match(missingErrUnmask.errorReason ?? "", /outcome/i);

    const unrelatedSig = "3eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d4444444444444444444444444444444444";
    const unrelatedRes = await solana.unmaskRelayerTransaction(unrelatedSig, relayer);
    assert.equal(unrelatedRes.relayerInTx, false);
    assert.equal(unrelatedRes.relayerRole, "absent");
    assert.equal(unrelatedRes.realSigner, null);
    assert.equal(unrelatedRes.rpcErrored, false);

    const progRes = await solana.inspectSolanaAccount("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
    assert.equal(progRes.kind, "program");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("checkSameOriginRequest enforces same-origin web requests and allows localhost", () => {
  function mockReq(urlStr, headersMap = {}) {
    const url = new URL(urlStr);
    const lowerMap = new Map(
      Object.entries(headersMap).map(([k, v]) => [k.toLowerCase(), String(v)])
    );
    return {
      nextUrl: url,
      headers: {
        get: (k) => lowerMap.get(String(k).toLowerCase()) ?? null,
      },
    };
  }

  assert.deepEqual(
    rateLimit.checkSameOriginRequest(
      mockReq("https://parallax.tatthang.io/api/search?q=BONK", {
        host: "parallax.tatthang.io",
        "sec-fetch-site": "same-origin",
      }),
      { enforce: true }
    ),
    { allowed: true }
  );

  assert.deepEqual(
    rateLimit.checkSameOriginRequest(
      mockReq("https://parallax.tatthang.io/api/search?q=BONK", {
        host: "parallax.tatthang.io",
        referer: "https://parallax.tatthang.io/?token=abc",
      }),
      { enforce: true }
    ),
    { allowed: true }
  );

  assert.deepEqual(
    rateLimit.checkSameOriginRequest(
      mockReq("https://parallax.tatthang.io/api/search?q=BONK", {
        host: "parallax.tatthang.io",
        origin: "https://parallax.tatthang.io",
      }),
      { enforce: true }
    ),
    { allowed: true }
  );

  assert.deepEqual(
    rateLimit.checkSameOriginRequest(
      mockReq("http://localhost:3000/api/search?q=BONK", {
        host: "localhost:3000",
      }),
      { enforce: true }
    ),
    { allowed: true }
  );

  assert.deepEqual(
    rateLimit.checkSameOriginRequest(
      mockReq("https://parallax.tatthang.io/api/search?q=BONK", {
        host: "parallax.tatthang.io",
      }),
      { enforce: true }
    ),
    { allowed: false, reason: "missing_origin_proof" }
  );

  assert.deepEqual(
    rateLimit.checkSameOriginRequest(
      mockReq("https://parallax.tatthang.io/api/search?q=BONK", {
        host: "parallax.tatthang.io",
        origin: "https://evil.com",
      }),
      { enforce: true }
    ),
    { allowed: false, reason: "origin_mismatch" }
  );

  assert.deepEqual(
    rateLimit.checkSameOriginRequest(
      mockReq("https://parallax.tatthang.io/api/search?q=BONK", {
        host: "parallax.tatthang.io",
        origin: "null",
      }),
      { enforce: true }
    ),
    { allowed: false, reason: "origin_mismatch" }
  );

  assert.deepEqual(
    rateLimit.checkSameOriginRequest(
      mockReq("https://parallax.tatthang.io/api/search?q=BONK", {
        host: "parallax.tatthang.io",
        origin: "https://parallax.tatthang.io",
        "sec-fetch-site": "cross-site",
      }),
      { enforce: true }
    ),
    { allowed: false, reason: "sec_fetch_site_blocked" }
  );

  assert.deepEqual(
    rateLimit.checkSameOriginRequest(
      mockReq("https://parallax.tatthang.io/api/search?q=BONK", {
        host: "parallax.tatthang.io",
        referer: "https://evil.com/",
      }),
      { enforce: true }
    ),
    { allowed: false, reason: "referer_mismatch" }
  );

  const prevVercel = process.env.VERCEL;
  try {
    process.env.VERCEL = "1";
    assert.deepEqual(
      rateLimit.checkSameOriginRequest(
        mockReq("https://parallax.tatthang.io/api/search?q=BONK", {
          host: "parallax.tatthang.io",
          "x-forwarded-host": "localhost:3000",
        }),
        { enforce: true }
      ),
      { allowed: false, reason: "missing_origin_proof" }
    );
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  }
});

test("isSharedBudgetConfigured detects UPSTASH_REDIS_REST_* and KV_REST_API_* fallbacks", () => {
  const keys = [
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "KV_REST_API_URL",
    "KV_REST_API_TOKEN",
  ];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));

  try {
    for (const k of keys) delete process.env[k];
    assert.equal(rateLimit.isSharedBudgetConfigured(), false);

    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token_upstash";
    assert.equal(rateLimit.isSharedBudgetConfigured(), true);

    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    process.env.KV_REST_API_URL = "https://example.upstash.io";
    process.env.KV_REST_API_TOKEN = "token_kv";
    assert.equal(rateLimit.isSharedBudgetConfigured(), true);
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

test("CoalescedCache reads and writes Upstash Redis L2 cache while skipping non-shareable entries", async () => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevFetch = globalThis.fetch;

  process.env.UPSTASH_REDIS_REST_URL = "https://mock-upstash.upstash.io";
  process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";

  const redisStore = new Map();
  let setCalls = 0;
  globalThis.fetch = async (_url, init) => {
    const cmd = JSON.parse(String(init?.body ?? "[]"));
    if (cmd[0] === "GET") {
      return new Response(
        JSON.stringify({ result: redisStore.get(cmd[1]) ?? null }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (cmd[0] === "SET") {
      setCalls += 1;
      redisStore.set(cmd[1], cmd[2]);
      return new Response(JSON.stringify({ result: "OK" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("{}", { status: 404 });
  };

  try {
    const cacheA = new rateLimit.CoalescedCache(20, {
      sharedNamespace: "test:v1",
      sharedTtlSec: 120,
      validateShared: (v) => Boolean(v && typeof v === "object" && v.ok === true),
    });
    const cacheB = new rateLimit.CoalescedCache(20, {
      sharedNamespace: "test:v1",
      sharedTtlSec: 120,
      validateShared: (v) => Boolean(v && typeof v === "object" && v.ok === true),
    });

    let runsA = 0;
    const v1 = await cacheA.getOrRun("wallet-1", async () => {
      runsA += 1;
      return { value: { ok: true, n: 42 }, cacheable: true, ttlMs: 60_000 };
    });
    assert.equal(runsA, 1);
    assert.equal(v1.n, 42);
    assert.equal(setCalls, 1);

    // Separate cold cache instance must hit Redis L2 without running loader
    let runsB = 0;
    const v2 = await cacheB.getOrRun("wallet-1", async () => {
      runsB += 1;
      return { value: { ok: true, n: 99 }, cacheable: true, ttlMs: 60_000 };
    });
    assert.equal(runsB, 0);
    assert.equal(v2.n, 42);

    // shareInRedis: false caches locally in L1 without polluting shared Redis
    await cacheA.getOrRun("local-only-400", async () => ({
      value: { ok: false },
      cacheable: true,
      shareInRedis: false,
      ttlMs: 60_000,
    }));
    assert.equal(setCalls, 1);

    // May TKT-00877 P2: long Unicode queries sharing 80-char prefix MUST hash to distinct L2 keys
    const prefix = "a".repeat(80);
    const qAlpha = `${prefix}_α_token`;
    const qBeta = `${prefix}_β_token`;
    const rAlpha = await cacheA.getOrRun(qAlpha, async () => ({
      value: { ok: true, q: "alpha" },
      cacheable: true,
      ttlMs: 60_000,
    }));
    const rBeta = await cacheB.getOrRun(qBeta, async () => ({
      value: { ok: true, q: "beta" },
      cacheable: true,
      ttlMs: 60_000,
    }));
    assert.equal(rAlpha.q, "alpha");
    assert.equal(rBeta.q, "beta");
    assert.equal(setCalls, 3);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
  }
});

test("wallet-connect ignores chain-only Wallet Standard change events and filters Solana accounts", async () => {
  const validSol = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const evmAddr = "0x1111111111111111111111111111111111111111";

  // 1) pickSolanaStandardAccount selects Solana account even if EVM account comes first
  assert.equal(
    walletConnect.pickSolanaStandardAccount([
      { address: evmAddr, chains: ["eip155:1"] },
      { address: validSol, chains: ["solana:mainnet"] },
    ]),
    validSol
  );
  assert.equal(
    walletConnect.pickSolanaStandardAccount([
      { address: evmAddr, chains: ["eip155:1"] },
    ]),
    null
  );

  // 2) adaptStandardWallet change event without accounts does NOT disconnect; empty accounts[] DOES emit null
  let changeListener = null;
  const mockWallet = {
    name: "MockPhantom",
    chains: ["solana:mainnet"],
    features: {
      "standard:connect": {
        connect: async () => ({
          accounts: [
            { address: evmAddr, chains: ["eip155:1"] },
            { address: validSol, chains: ["solana:mainnet"] },
          ],
        }),
      },
      "standard:disconnect": {
        disconnect: async () => {},
      },
      "standard:events": {
        on: (event, cb) => {
          if (event === "change") changeListener = cb;
          return () => {
            changeListener = null;
          };
        },
      },
    },
  };

  const adapted = walletConnect.adaptStandardWallet(mockWallet, 0);
  assert.ok(adapted);
  assert.equal(await adapted.connect(), validSol);

  const seen = [];
  const unsub = adapted.subscribe((addr) => seen.push(addr));
  // Chain/feature-only change (accounts absent) must NOT fire onChange(null)
  changeListener?.({ chains: ["solana:devnet"] });
  assert.deepEqual(seen, []);
  // Account switch with mixed EVM + Solana filters to Solana account
  const validSol2 = "AEtL29wgARtujVynpgoDtUMLvM7NmZ6WALcjD2NjU8Dk";
  changeListener?.({
    accounts: [
      { address: evmAddr, chains: ["eip155:1"] },
      { address: validSol2, chains: ["solana:mainnet"] },
    ],
  });
  assert.deepEqual(seen, [validSol2]);
  // Explicit revocation (empty accounts) emits null
  changeListener?.({ accounts: [] });
  assert.deepEqual(seen, [validSol2, null]);
  unsub?.();
});

test("wallet-connect falls back to dedicated injected provider on Phantom Unexpected error, honors rejections, and formats recovery hint", async () => {
  const validSol = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";

  // 1) standard:connect throws "Unexpected error" -> falls back to dedicated injected provider
  let fallbackDisconnected = 0;
  const standardFailsFallbackWorks = walletConnect.adaptStandardWallet(
    {
      name: "Phantom",
      chains: ["solana:mainnet"],
      features: {
        "standard:connect": {
          connect: async () => {
            throw new Error("Unexpected error");
          },
        },
        "standard:disconnect": {
          disconnect: async () => {},
        },
      },
    },
    0,
    {
      isPhantom: true,
      connect: async () => ({
        publicKey: { toBase58: () => validSol },
      }),
      disconnect: async () => {
        fallbackDisconnected += 1;
      },
    }
  );
  assert.ok(standardFailsFallbackWorks);
  assert.equal(await standardFailsFallbackWorks.connect(), validSol);
  await standardFailsFallbackWorks.disconnect();
  assert.equal(fallbackDisconnected, 1);

  // 2) User rejection (code 4001) must NOT call fallback provider
  let fallbackCalledOnReject = 0;
  const rejectedStandardWallet = walletConnect.adaptStandardWallet(
    {
      name: "Phantom",
      chains: ["solana:mainnet"],
      features: {
        "standard:connect": {
          connect: async () => {
            const e = new Error("User rejected the request.");
            e.code = 4001;
            throw e;
          },
        },
      },
    },
    0,
    {
      isPhantom: true,
      connect: async () => {
        fallbackCalledOnReject += 1;
        return { publicKey: { toBase58: () => validSol } };
      },
    }
  );
  assert.ok(rejectedStandardWallet);
  await assert.rejects(() => rejectedStandardWallet.connect(), /User rejected/i);
  assert.equal(fallbackCalledOnReject, 0);

  // 3) Actionable recovery error formatting
  assert.match(
    walletConnect.formatWalletConnectError("Phantom", new Error("Unexpected error")),
    /unlock Phantom.*Active Networks.*Connected Apps/i
  );
  assert.match(
    walletConnect.formatWalletConnectError("Phantom", { code: 4001, message: "User rejected" }),
    /rejected in Phantom/i
  );
});

test("SNS .sol domain normalization, deterministic PDA derivation, and owner extraction", async () => {
  assert.equal(solana.normalizeSolDomain("  Toly.SOL "), "toly.sol");
  assert.equal(solana.normalizeSolDomain("sub.toly.sol"), null);
  assert.equal(solana.normalizeSolDomain("not-a-domain"), null);
  assert.equal(solana.normalizeSolDomain("-bad.sol"), null);
  assert.equal(solana.normalizeSolDomain("foo-.sol"), null);

  const pda = await solana.deriveSolDomainPda("toly.sol");
  assert.equal(pda, "FX1APjKbFu6M8GKb3dGXcZLXjxX4fGaYwvHqb5Vaee8q");

  const SNS_PROG = "namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX";
  const SOL_TLD = new PublicKey("58PwtjSDuFHuUkYjH9BYnnQKHfwo9reZhC2zMJv9JPkx");
  const OWNER = new PublicKey("86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY");
  const buf = Buffer.alloc(96);
  Buffer.from(SOL_TLD.toBytes()).copy(buf, 0);
  Buffer.from(OWNER.toBytes()).copy(buf, 32);
  const b64 = buf.toString("base64");

  assert.equal(solana.parseSnsAccountOwner(b64, SNS_PROG), OWNER.toBase58());
  assert.equal(
    solana.parseSnsAccountOwner(b64, "11111111111111111111111111111111"),
    null
  );

  const wrongParentBuf = Buffer.alloc(96);
  Buffer.from(OWNER.toBytes()).copy(wrongParentBuf, 0);
  Buffer.from(OWNER.toBytes()).copy(wrongParentBuf, 32);
  assert.equal(
    solana.parseSnsAccountOwner(wrongParentBuf.toString("base64"), SNS_PROG),
    null
  );

  const sysOwnerBuf = Buffer.alloc(96);
  Buffer.from(SOL_TLD.toBytes()).copy(sysOwnerBuf, 0);
  assert.equal(
    solana.parseSnsAccountOwner(sysOwnerBuf.toString("base64"), SNS_PROG),
    null
  );
});

test("Solana execution fingerprint parser enforces participation, meta.err, CPI-only Token-2022, signer role separation, and Jito thresholds", () => {
  const wallet = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const jupAttest = "sighWH8KaiT7QhtV4w29ReVF8kG6D5yG3EQP1KYyGVF";
  const realCoSigner = "AEtL29wgARtujVynpgoDtUMLvM7NmZ6WALcjD2NjU8Dk";
  const jitoTipAcct = "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5";
  const sig = "5".repeat(88);

  // 1) Jupiter v6 attestation signer separated from real co-signers; parsed transfer preferred over balance delta; Token-2022 via CPI
  const parsedJito = solana.parseSolanaExecutionFromTx(sig, wallet, {
    blockTime: 1733300000,
    meta: {
      err: null,
      fee: 215_000,
      computeUnitsConsumed: 200_000,
      preBalances: [5_000_000_000, 1_000_000, 1_000_000, 10_000_000],
      postBalances: [4_998_785_000, 1_000_000, 1_000_000, 13_000_000],
      innerInstructions: [
        {
          instructions: [
            { programId: "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc" },
            { programId: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb" },
            {
              programId: "11111111111111111111111111111111",
              parsed: {
                type: "transfer",
                info: { destination: jitoTipAcct, lamports: 2_999_999 },
              },
            },
          ],
        },
      ],
    },
    transaction: {
      message: {
        accountKeys: [
          { pubkey: wallet, signer: true },
          { pubkey: jupAttest, signer: true },
          { pubkey: realCoSigner, signer: true },
          { pubkey: jitoTipAcct, signer: false },
        ],
        instructions: [
          { programId: "ComputeBudget111111111111111111111111111111" },
          { programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" },
        ],
      },
    },
  });

  assert.equal(parsedJito.walletInTx, true);
  assert.equal(parsedJito.walletRole, "fee_payer");
  assert.equal(parsedJito.baseFeeLamports, 15_000);
  assert.equal(parsedJito.priorityFeeLamports, 200_000);
  assert.equal(parsedJito.jitoTipLamports, 2_999_999);
  assert.equal(parsedJito.jitoTipSource, "parsed_transfer");
  assert.equal(parsedJito.usesToken2022, true);
  assert.deepEqual(parsedJito.routerAttestationSigners, [jupAttest]);
  assert.deepEqual(parsedJito.coSigners, [realCoSigner]);

  const protectSummary = solana.summarizeSolanaExecutionFingerprint([parsedJito]);
  assert.equal(protectSummary.copyCompetitionTier, "jito_mev_protect");
  assert.match(protectSummary.recommendation, /0slot\/Nozomi\/bloXroute/i);

  // Jito >= 3,000,000 lamports escalates to high_jito_tip
  const highJitoRow = { ...parsedJito, jitoTipLamports: 3_000_000 };
  assert.equal(
    solana.summarizeSolanaExecutionFingerprint([highJitoRow]).copyCompetitionTier,
    "high_jito_tip"
  );

  // 2) Raydium CLMM / PumpSwap classic SPL swap with TOKEN_2022 in accountKeys ONLY -> usesToken2022 MUST be false; dust fee (26 lam / 100k uLam/CU) stays no_jito_observed
  const classicClmm = solana.parseSolanaExecutionFromTx(sig, wallet, {
    blockTime: 1733300010,
    meta: {
      err: null,
      fee: 5_026,
      computeUnitsConsumed: 50,
      loadedAddresses: {
        writable: [],
        readonly: [jitoTipAcct],
      },
      preBalances: [1_000_000_000, 0, 10_000],
      postBalances: [999_994_974, 0, 10_000],
      innerInstructions: [],
    },
    transaction: {
      message: {
        accountKeys: [
          { pubkey: wallet, signer: true },
          { pubkey: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", signer: false },
        ],
        instructions: [
          { programId: "CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK" },
        ],
      },
    },
  });
  assert.equal(classicClmm.usesToken2022, false);
  const noJitoSummary = solana.summarizeSolanaExecutionFingerprint([classicClmm]);
  assert.equal(noJitoSummary.copyCompetitionTier, "no_jito_observed");
  assert.doesNotMatch(noJitoSummary.recommendation, /can compete/i);

  // 3) Unrelated tx (walletInTx === false) & failed tx (meta.err != null) & account_only non-signer keeper fill
  const unrelated = solana.parseSolanaExecutionFromTx(sig, wallet, {
    meta: { err: null, fee: 500_000 },
    transaction: {
      message: {
        accountKeys: [{ pubkey: realCoSigner, signer: true }],
        instructions: [{ programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" }],
      },
    },
  });
  assert.equal(unrelated.walletInTx, false);
  assert.deepEqual(unrelated.coSigners, []);
  assert.match(unrelated.errorReason ?? "", /did not participate/i);

  const failed = solana.parseSolanaExecutionFromTx(sig, wallet, {
    meta: { err: { InstructionError: [0, "Custom"] }, fee: 500_000 },
    transaction: {
      message: {
        accountKeys: [{ pubkey: wallet, signer: true }],
        instructions: [],
      },
    },
  });
  assert.match(failed.errorReason ?? "", /failed on-chain/i);

  const keeperFill = solana.parseSolanaExecutionFromTx(sig, wallet, {
    meta: { err: null, fee: 500_000 },
    transaction: {
      message: {
        accountKeys: [
          { pubkey: realCoSigner, signer: true },
          { pubkey: wallet, signer: false },
        ],
        instructions: [],
      },
    },
  });
  assert.equal(keeperFill.walletRole, "account_only");
  assert.deepEqual(keeperFill.coSigners, []);

  const unknownSummary = solana.summarizeSolanaExecutionFingerprint([
    unrelated,
    failed,
    keeperFill,
  ]);
  assert.equal(unknownSummary.inspectedCount, 1);
  assert.equal(unknownSummary.signerTxCount, 0);
  assert.equal(unknownSummary.accountOnlyCount, 1);
  assert.equal(unknownSummary.copyCompetitionTier, "unknown");

  // Strict meta.err === null guard: missing err rejected
  const missingOutcome = solana.parseSolanaExecutionFromTx(sig, wallet, {
    meta: { fee: 50_000 },
    transaction: {
      message: { accountKeys: [{ pubkey: wallet, signer: true }], instructions: [] },
    },
  });
  assert.match(missingOutcome.errorReason ?? "", /outcome/i);

  // Jupiter v6 instruction with explicit accounts list excludes jupAttest when jupAttest is NOT in accounts
  const attestExcluded = solana.parseSolanaExecutionFromTx(sig, wallet, {
    meta: { err: null, fee: 15_000 },
    transaction: {
      message: {
        accountKeys: [
          { pubkey: wallet, signer: true },
          { pubkey: jupAttest, signer: true },
        ],
        instructions: [
          { programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4", accounts: [wallet] },
        ],
      },
    },
  });
  assert.deepEqual(attestExcluded.routerAttestationSigners, []);
  assert.deepEqual(attestExcluded.coSigners, [jupAttest]);
});

test("inspectSolanaAccount parses Token-2022 extensions (verified_present, verified_none, unknown)", async () => {
  const prevFetch = globalThis.fetch;
  const mint = "Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8";
  try {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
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
                    mintAuthority: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
                    freezeAuthority: null,
                    extensions: [
                      {
                        extension: "transferFeeConfig",
                        state: {
                          olderTransferFee: { transferFeeBasisPoints: 100, epoch: 0 },
                          newerTransferFee: { transferFeeBasisPoints: 250, epoch: 900 },
                        },
                      },
                      {
                        extension: "permanentDelegate",
                        state: { delegate: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq" },
                      },
                      { extension: "pausableConfig", state: {} },
                    ],
                  },
                },
              },
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    const present = await solana.inspectSolanaAccount(mint);
    assert.equal(present.tokenExtensions?.status, "verified_present");
    assert.equal(present.tokenExtensions?.transferFeeBps, null);
    assert.equal(present.tokenExtensions?.olderTransferFeeBps, 100);
    assert.equal(present.tokenExtensions?.newerTransferFeeBps, 250);
    assert.equal(present.tokenExtensions?.newerTransferFeeEpoch, 900);
    assert.equal(present.tokenExtensions?.transferFeeRatesDiffer, true);
    assert.equal(present.tokenExtensions?.permanentDelegate, true);
    assert.equal(present.tokenExtensions?.pausable, true);

    // Equal older & newer rates yield active transferFeeBps and transferFeeRatesDiffer: false
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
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
                    mintAuthority: null,
                    freezeAuthority: null,
                    extensions: [
                      {
                        extension: "transferFeeConfig",
                        state: {
                          olderTransferFee: { transferFeeBasisPoints: 100, epoch: 0 },
                          newerTransferFee: { transferFeeBasisPoints: 100, epoch: 900 },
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
    const equalRates = await solana.inspectSolanaAccount(mint);
    assert.equal(equalRates.tokenExtensions?.status, "verified_present");
    assert.equal(equalRates.tokenExtensions?.transferFeeBps, 100);
    assert.equal(equalRates.tokenExtensions?.transferFeeRatesDiffer, false);

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: {
            value: {
              owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
              executable: false,
              data: {
                parsed: {
                  type: "mint",
                  info: { mintAuthority: null, freezeAuthority: null, extensions: [] },
                },
              },
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    const none = await solana.inspectSolanaAccount(mint);
    assert.equal(none.tokenExtensions?.status, "verified_none");

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: {
            value: {
              owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
              executable: false,
              data: {
                parsed: {
                  type: "mint",
                  info: { mintAuthority: null, freezeAuthority: null },
                },
              },
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    const unk = await solana.inspectSolanaAccount(mint);
    assert.equal(unk.tokenExtensions?.status, "unknown");

    // Non-empty unreadable extensions payload must stay "unknown", never "verified_none"
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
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
                    mintAuthority: null,
                    freezeAuthority: null,
                    extensions: [{ bad: true }],
                  },
                },
              },
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    const unreadable = await solana.inspectSolanaAccount(mint);
    assert.equal(unreadable.tokenExtensions?.status, "unknown");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("validateJupiterQuoteUrl & fetchJupiterRoundTripQuote compute exact BigInt round-trip cost and cache", async () => {
  jupiter.resetJupiterQuoteCacheForTests();
  assert.throws(() => jupiter.validateJupiterQuoteUrl("http://api.jup.ag/swap/v1/quote"));
  assert.throws(() => jupiter.validateJupiterQuoteUrl("https://evil.example.com/swap/v1/quote"));
  assert.throws(() => jupiter.validateJupiterQuoteUrl("https://user@api.jup.ag/swap/v1/quote"));
  assert.throws(() => jupiter.validateJupiterQuoteUrl("https://api.jup.ag:8443/swap/v1/quote"));
  assert.throws(() => jupiter.validateJupiterQuoteUrl("https://api.jup.ag/swap/v2/quote"));
  assert.equal(
    jupiter.validateJupiterQuoteUrl("https://api.jup.ag/swap/v1/quote/"),
    "https://api.jup.ag/swap/v1/quote"
  );

  const prevFetch = globalThis.fetch;
  const nvdax = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
  const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  let calls = 0;

  globalThis.fetch = async (url) => {
    calls += 1;
    const u = String(url);
    if (u.includes(`inputMint=${usdc}`)) {
      return new Response(
        JSON.stringify({
          inAmount: "1000000000",
          outAmount: "750000000",
          priceImpactPct: null,
          contextSlot: 477600100,
          routePlan: [{ swapInfo: { label: "Raydium CLMM" } }, { swapInfo: { label: "Orca" } }],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    return new Response(
      JSON.stringify({
        inAmount: "750000000",
        outAmount: "994500000",
        priceImpactPct: "0.0018",
        contextSlot: 477600102,
        routePlan: [{ swapInfo: { label: "Orca" } }],
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  };

  try {
    const q = await jupiter.fetchJupiterRoundTripQuote({
      mint: nvdax,
      sizeUsd: 1000,
      tokenDecimals: 8,
    });
    assert.equal(calls, 2);
    assert.equal(q.roundTripReturnUsd, 994.5);
    assert.equal(q.roundTripLossUsd, 5.5);
    assert.equal(q.roundTripCostBps, 55);
    assert.equal(q.buyPriceImpactPct, null);
    assert.equal(q.sellPriceImpactPct, 0.18);
    assert.equal(q.buyContextSlot, 477600100);
    assert.equal(q.sellContextSlot, 477600102);
    assert.deepEqual(q.buyRouteLabels, ["Raydium CLMM", "Orca"]);
    assert.deepEqual(q.sellRouteLabels, ["Orca"]);
    assert.ok(q.effectiveBuyPriceUsd && Math.abs(q.effectiveBuyPriceUsd - 133.3333) < 0.01);

    // Repeat identical quote serves from 15s cache
    const q2 = await jupiter.fetchJupiterRoundTripQuote({
      mint: nvdax,
      sizeUsd: 1000,
      tokenDecimals: 8,
    });
    assert.equal(calls, 2);
    assert.equal(q2.roundTripCostBps, 55);
  } finally {
    jupiter.resetJupiterQuoteCacheForTests();
    globalThis.fetch = prevFetch;
  }
});

test("parseSolanaTxVerification & buildUnsignedMemoTransaction verify BigInt token deltas and enforce ASCII/on-curve", async () => {
  const wallet = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const absentWallet = "AEtL29wgARtujVynpgoDtUMLvM7NmZ6WALcjD2NjU8Dk";
  const mint = "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx";
  const tinyMint = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
  const jitoTip = "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5";
  const sig = "5".repeat(88);

  const verified = solana.parseSolanaTxVerification(sig, wallet, {
    slot: 477_600_222,
    blockTime: 1_796_255_500,
    meta: {
      err: null,
      fee: 25_000,
      preBalances: [2_000_000_000, 1_000_000],
      postBalances: [1_998_975_000, 2_000_000],
      preTokenBalances: [
        { owner: wallet, mint, uiTokenAmount: { amount: "100500000", decimals: 6, uiAmountString: "100.5" } },
        { owner: wallet, mint: tinyMint, uiTokenAmount: { amount: "1000000000", decimals: 9, uiAmountString: "1.0" } },
        { owner: wallet, mint: jitoTip, uiTokenAmount: { amount: "0", decimals: 19, uiAmountString: "0" } },
      ],
      postTokenBalances: [
        { owner: wallet, mint, uiTokenAmount: { amount: "350750000", decimals: 6, uiAmountString: "350.75" } },
        { owner: wallet, mint: tinyMint, uiTokenAmount: { amount: "1000000001", decimals: 9, uiAmountString: "1.000000001" } },
        { owner: wallet, mint: jitoTip, uiTokenAmount: { amount: "1", decimals: 19, uiAmountString: "0.0000000000000000001" } },
      ],
    },
    transaction: {
      message: {
        accountKeys: [
          { pubkey: wallet, signer: true },
          { pubkey: jitoTip, signer: false },
        ],
        instructions: [],
      },
    },
  });

  assert.equal(verified.verified, true);
  assert.equal(verified.slot, 477_600_222);
  assert.equal(verified.walletRole, "fee_payer");
  assert.equal(verified.jitoTipLamports, 1_000_000);
  assert.equal(verified.solDeltaLamports, -1_025_000);
  assert.equal(verified.tokenBalanceMetadataIncomplete, false);
  assert.equal(verified.tokenChanges.length, 3);
  assert.equal(verified.tokenChanges[0].deltaUiString, "250.25");
  assert.equal(verified.tokenChanges[0].deltaRaw, "250250000");
  assert.equal(verified.tokenChanges[1].deltaRaw, "1");
  assert.equal(verified.tokenChanges[1].deltaUiString, "0.000000001");
  const u8Delta = verified.tokenChanges.find((c) => c.mint === jitoTip);
  assert.equal(u8Delta?.deltaRaw, "1");
  assert.equal(u8Delta?.deltaUiString, "0.0000000000000000001");

  const absentRes = solana.parseSolanaTxVerification(sig, absentWallet, {
    slot: 477_600_223,
    blockTime: 1_796_255_505,
    meta: {
      err: null,
      fee: 5_000,
      preBalances: [1_000_000],
      postBalances: [995_000],
      postTokenBalances: [
        { owner: wallet, mint, uiTokenAmount: { amount: "5000000", decimals: 6 } },
      ],
    },
    transaction: {
      message: {
        accountKeys: [{ pubkey: wallet, signer: true }],
        instructions: [],
      },
    },
  });
  assert.equal(absentRes.verified, true);
  assert.equal(absentRes.walletRole, "absent");
  assert.equal(absentRes.tokenBalanceMetadataIncomplete, true);
  assert.equal(absentRes.tokenChanges.length, 0);

  // Missing BOTH preTokenBalances & postTokenBalances must still flag incomplete, while empty [] arrays mean 0 deltas cleanly
  const missingBothRes = solana.parseSolanaTxVerification(sig, wallet, {
    slot: 477_600_224,
    blockTime: 1_796_255_510,
    meta: {
      err: null,
      fee: 5_000,
      preBalances: [1_000_000],
      postBalances: [995_000],
    },
    transaction: {
      message: { accountKeys: [{ pubkey: wallet, signer: true }], instructions: [] },
    },
  });
  assert.equal(missingBothRes.verified, true);
  assert.equal(missingBothRes.tokenBalanceMetadataIncomplete, true);
  assert.equal(missingBothRes.tokenChanges.length, 0);

  const presentEmptyRes = solana.parseSolanaTxVerification(sig, wallet, {
    slot: 477_600_225,
    blockTime: 1_796_255_515,
    meta: {
      err: null,
      fee: 5_000,
      preBalances: [1_000_000],
      postBalances: [995_000],
      preTokenBalances: [],
      postTokenBalances: [],
    },
    transaction: {
      message: { accountKeys: [{ pubkey: wallet, signer: true }], instructions: [] },
    },
  });
  assert.equal(presentEmptyRes.verified, true);
  assert.equal(presentEmptyRes.tokenBalanceMetadataIncomplete, false);
  assert.equal(presentEmptyRes.tokenChanges.length, 0);

  const [offCurvePda] = await PublicKey.findProgramAddress(
    [Buffer.from("offcurve")],
    new PublicKey("nftD3vbNkNqfj2Sd3HZwbpw4BxxKWr4AjGb9X38JeZk")
  );
  await assert.rejects(
    () => solana.buildUnsignedMemoTransaction(offCurvePda.toBase58(), "PARALLAX|test"),
    /on-curve/i
  );
  await assert.rejects(
    () => solana.buildUnsignedMemoTransaction(wallet, "non-ascii-\u2603"),
    /ASCII/i
  );

  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        result: {
          value: {
            blockhash: "11111111111111111111111111111111",
            lastValidBlockHeight: 350_000_000,
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  try {
    const built = await solana.buildUnsignedMemoTransaction(
      wallet,
      "PARALLAX|v1|w=GZet|score=75/100"
    );
    assert.equal(built.blockhash, "11111111111111111111111111111111");
    assert.ok(Buffer.from(built.transactionBase64, "base64").length > 80);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("recordUsageMetric skips when unconfigured, hashes IPs, strips control chars, and never throws", async () => {
  const savedEnv = {
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    KV_REST_API_URL: process.env.KV_REST_API_URL,
    KV_REST_API_TOKEN: process.env.KV_REST_API_TOKEN,
  };
  const prevFetch = globalThis.fetch;

  try {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;

    let fetchCount = 0;
    const calls = [];
    globalThis.fetch = async (url, init) => {
      fetchCount += 1;
      calls.push({ url: String(url), body: String(init?.body ?? "") });
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const fakeReq = {
      headers: new Headers({
        "x-vercel-forwarded-for": "203.0.113.42",
        "x-vercel-ip-country": "us",
      }),
    };

    await rateLimit.recordUsageMetric(fakeReq, {
      route: "audit_wallet",
      outcome: "ok",
      target: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
    });
    assert.equal(fetchCount, 0);

    process.env.UPSTASH_REDIS_REST_URL = "https://example-redis.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";

    await rateLimit.recordUsageMetric(fakeReq, {
      route: "audit_wallet",
      outcome: "ok",
      target: "GZetT3iR\nmhuzu\t1234",
    });
    assert.equal(fetchCount, 1);
    assert.equal(calls[0].url, "https://example-redis.upstash.io/pipeline");
    assert.equal(calls[0].body.includes("203.0.113.42"), false);

    const parsedOk = JSON.parse(calls[0].body);
    assert.ok(parsedOk.some((c) => c[0] === "HINCRBY" && c[2] === "total"));
    assert.ok(
      parsedOk.some((c) => c[0] === "HINCRBY" && c[2] === "route:audit_wallet")
    );
    assert.ok(parsedOk.some((c) => c[0] === "HINCRBY" && c[2] === "outcome:ok"));
    assert.ok(parsedOk.some((c) => c[0] === "HINCRBY" && c[2] === "country:US"));
    assert.ok(parsedOk.some((c) => c[0] === "PFADD"));
    const pfaddVisitor1 = parsedOk.find((c) => c[0] === "PFADD")[2];
    assert.ok(
      parsedOk.some(
        (c) =>
          c[0] === "ZINCRBY" && c[3] === "audit_wallet:GZetT3iR mhuzu 1234"
      )
    );
    const lpushCmd = parsedOk.find(
      (c) => c[0] === "LPUSH" && c[1] === "parallax:stats:recent"
    );
    assert.ok(lpushCmd);
    // recent stream never persists raw target strings
    assert.equal(JSON.parse(lpushCmd[2]).target, undefined);
    assert.ok(
      parsedOk.some(
        (c) =>
          c[0] === "LTRIM" &&
          c[1] === "parallax:stats:recent" &&
          c[2] === 0 &&
          c[3] === 99
      )
    );

    // Custom USAGE_METRIC_SALT changes HMAC visitor hash
    process.env.USAGE_METRIC_SALT = "custom-hmac-salt";
    await rateLimit.recordUsageMetric(fakeReq, {
      route: "audit_wallet",
      outcome: "ok",
      target: "different_salt",
    });
    const parsedSalted = JSON.parse(calls[1].body);
    const pfaddVisitor2 = parsedSalted.find((c) => c[0] === "PFADD")[2];
    assert.notEqual(pfaddVisitor2, pfaddVisitor1);

    await rateLimit.recordUsageMetric(fakeReq, {
      route: "audit_wallet",
      outcome: "blocked_403",
      target: "should_not_appear",
    });
    assert.equal(fetchCount, 3);
    const parsedBlocked = JSON.parse(calls[2].body);
    assert.equal(
      parsedBlocked.some((c) => c[0] === "ZINCRBY"),
      false
    );
    assert.equal(calls[2].body.includes("should_not_appear"), false);

    // Token-2022 scaledUiAmountConfig parsing selects newMultiplier after effective timestamp
    const solAccountInspect = await (async () => {
      const rpcFetch = globalThis.fetch;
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
      try {
        return await solana.inspectSolanaAccount(
          "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh"
        );
      } finally {
        globalThis.fetch = rpcFetch;
      }
    })();
    assert.equal(solAccountInspect.tokenExtensions?.scaledUiAmount, true);
    assert.equal(
      solAccountInspect.tokenExtensions?.scaledUiAmountMultiplier,
      1.00282
    );

    globalThis.fetch = async () => new Response("error", { status: 500 });
    await rateLimit.recordUsageMetric(fakeReq, {
      route: "trending",
      outcome: "ok",
    });

    globalThis.fetch = async () => {
      throw new Error("network down");
    };
    await rateLimit.recordUsageMetric(fakeReq, {
      route: "trending",
      outcome: "ok",
    });
  } finally {
    delete process.env.USAGE_METRIC_SALT;
    globalThis.fetch = prevFetch;
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("F4 + TKT-01022 P1: System Program 1111...1111 & null revoke authority while missing/empty/bad-type stay undefined", async () => {
  const prevFetch = globalThis.fetch;
  const makeMintFetch = (info) => async () =>
    new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        result: {
          value: {
            executable: false,
            owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
            data: {
              parsed: {
                type: "mint",
                info,
              },
            },
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  const mint = "5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC";
  try {
    globalThis.fetch = makeMintFetch({
      decimals: 9,
      mintAuthority: "11111111111111111111111111111111",
      freezeAuthority: "11111111111111111111111111111111",
    });
    const sysBurned = await solana.inspectSolanaAccount(mint);
    assert.equal(sysBurned.kind, "mint");
    assert.equal(sysBurned.mintAuthorityPresent, false);
    assert.equal(sysBurned.freezeAuthorityPresent, false);

    globalThis.fetch = makeMintFetch({
      decimals: 9,
      mintAuthority: null,
      freezeAuthority: null,
    });
    const nullRevoked = await solana.inspectSolanaAccount(mint);
    assert.equal(nullRevoked.mintAuthorityPresent, false);
    assert.equal(nullRevoked.freezeAuthorityPresent, false);

    globalThis.fetch = makeMintFetch({
      decimals: 9,
      mintAuthority: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
      freezeAuthority: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
    });
    const activeAuth = await solana.inspectSolanaAccount(mint);
    assert.equal(activeAuth.mintAuthorityPresent, true);
    assert.equal(activeAuth.freezeAuthorityPresent, true);

    globalThis.fetch = makeMintFetch({ decimals: 9 });
    const missingAuth = await solana.inspectSolanaAccount(mint);
    assert.equal(missingAuth.kind, "mint");
    assert.equal(missingAuth.mintAuthorityPresent, undefined);
    assert.equal(missingAuth.freezeAuthorityPresent, undefined);

    globalThis.fetch = makeMintFetch({
      decimals: 9,
      mintAuthority: "",
      freezeAuthority: 123,
    });
    const malformedAuth = await solana.inspectSolanaAccount(mint);
    assert.equal(malformedAuth.mintAuthorityPresent, undefined);
    assert.equal(malformedAuth.freezeAuthorityPresent, undefined);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("simulate hardening: SSRF Jupiter swap URL validation, SPL Token u64 offset decoder, and base64 log redaction", async () => {
  const simulate = await import(simulateHref);

  assert.equal(
    simulate.validateJupiterSwapUrl("https://api.jup.ag/swap/v1/swap"),
    "https://api.jup.ag/swap/v1/swap"
  );
  assert.equal(
    simulate.validateJupiterSwapUrl("https://lite-api.jup.ag/swap/v1/swap"),
    "https://lite-api.jup.ag/swap/v1/swap"
  );
  assert.throws(() => simulate.validateJupiterSwapUrl("http://api.jup.ag/swap/v1/swap"));
  assert.throws(() => simulate.validateJupiterSwapUrl("https://evil.example/swap/v1/swap"));
  assert.throws(() => simulate.validateJupiterSwapUrl("https://user:pass@api.jup.ag/swap/v1/swap"));
  assert.throws(() => simulate.validateJupiterSwapUrl("https://api.jup.ag/swap/v1/swap?x=1"));
  assert.throws(() => simulate.validateJupiterSwapUrl("https://api.jup.ag/swap/v1/other"));

  // u64 LE at byte offset 64..72
  const buf72 = Buffer.alloc(72);
  buf72.writeBigUInt64LE(987_654_321_012n, 64);
  assert.equal(simulate.decodeSplTokenAccountAmount(buf72.toString("base64")), "987654321012");
  assert.equal(simulate.decodeSplTokenAccountAmount(Buffer.alloc(63).toString("base64")), null);
  assert.equal(simulate.decodeSplTokenAccountAmount(""), null);

  // Sanitized log excerpt: max 3 lines & redacts >=64-char base64 blobs
  const bigBlob = "A".repeat(72);
  const classified = simulate.classifySimulationOutcome(
    { InstructionError: [0, { Custom: 6001 }] },
    [
      `Program log: error SlippageToleranceExceeded ${bigBlob}`,
      "Program log: failed instruction 1",
      "Program log: custom program error: 0x1771",
      "Program log: error line 4 should be truncated",
    ]
  );
  assert.equal(classified.verdict, "REVERT");
  assert.equal(classified.errorCode, "6001");
  assert.equal(classified.logExcerpt.length, 3);
  assert.equal(classified.logExcerpt[0].includes(bigBlob), false);
  assert.equal(classified.logExcerpt[0].includes("[redacted]"), true);

  // undefined err MUST never be classified as PASS
  const missingErr = simulate.classifySimulationOutcome(undefined, []);
  assert.equal(missingErr.verdict, "NOT_SIMULATED");
  assert.equal(missingErr.reason, "INCOMPLETE_RPC_RESPONSE");
});
