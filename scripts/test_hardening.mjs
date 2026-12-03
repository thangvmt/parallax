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
  const js = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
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

test("egress validators reject unapproved CoinGecko hosts, credentials, http/private Solana RPC", () => {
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
});

test("cgFetch enforces redirect:error, tight deadline skips retries, and JSON-RPC error marks rpcErrored", async () => {
  const prevKey = process.env.COINGECKO_API_KEY;
  const prevBase = process.env.COINGECKO_API_BASE_URL;
  const prevFetch = globalThis.fetch;

  process.env.COINGECKO_API_KEY = "unit-test-dummy-key";
  process.env.COINGECKO_API_BASE_URL = "https://pro-api.coingecko.com/api/v3";

  let fetchCalls = 0;
  let capturedRedirect = "";
  globalThis.fetch = async (_url, init) => {
    fetchCalls += 1;
    capturedRedirect = init?.redirect ?? "";
    return new Response("{}", {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  };

  try {
    await assert.rejects(
      () =>
        coingecko.cgFetch("/onchain/pools/megafilter", undefined, {
          deadlineMs: Date.now() + 2_000, // insufficient remaining time for a second attempt
        }),
      (err) => err instanceof coingecko.CoinGeckoApiError && err.status === 503
    );
    assert.equal(capturedRedirect, "error");
    assert.equal(fetchCalls, 1);

    await assert.rejects(
      () =>
        coingecko.cgFetch("/onchain/pools/megafilter", undefined, {
          deadlineMs: Date.now() + 200,
        }),
      (err) => err instanceof coingecko.RequestBudgetExceededError
    );

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32005, message: "rate limited" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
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
  }
});
