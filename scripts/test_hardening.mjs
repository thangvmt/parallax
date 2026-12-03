import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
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

const rateLimit = await import(rateLimitHref);
const coingecko = await import(coingeckoHref);
const solana = await import(solanaHref);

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

test("consumeSharedUpstreamBudget uses Upstash REST atomic pipeline and honors fail-closed mode", async () => {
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
    assert.equal(url, "https://mock-upstash.upstash.io/pipeline");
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

    // Fail-closed when PARALLAX_REQUIRE_SHARED_BUDGET=true and Redis fails
    process.env.PARALLAX_REQUIRE_SHARED_BUDGET = "true";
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
