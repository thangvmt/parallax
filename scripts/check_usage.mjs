import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  let envFile = ".env.local";
  let days = 7;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--env-file" && argv[i + 1]) {
      envFile = argv[++i];
    } else if (arg.startsWith("--env-file=")) {
      envFile = arg.slice("--env-file=".length);
    } else if (arg === "--days" && argv[i + 1]) {
      days = Number(argv[++i]);
    } else if (arg.startsWith("--days=")) {
      days = Number(arg.slice("--days=".length));
    }
  }

  const cleanDays = Number.isFinite(days)
    ? Math.min(30, Math.max(1, Math.floor(days)))
    : 7;
  return { envFile, days: cleanDays };
}

function loadEnvMap(envFilePath) {
  const abs = path.resolve(process.cwd(), envFilePath);
  const map = new Map();
  if (!fs.existsSync(abs)) {
    return { map, exists: false, abs };
  }
  const raw = fs.readFileSync(abs, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    val = val.replace(/\\r|\\n/g, "").trim();
    map.set(key, val);
  }
  return { map, exists: true, abs };
}

function getEnv(map, ...keys) {
  for (const k of keys) {
    const v = map.get(k) || process.env[k];
    if (v && v.trim()) return v.trim();
  }
  return "";
}

function getUtcDays(count) {
  const days = [];
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    days.push(new Date(now - i * 86_400_000).toISOString().slice(0, 10));
  }
  return days;
}

function pairsToObject(arr) {
  const obj = {};
  if (!Array.isArray(arr)) return obj;
  for (let i = 0; i + 1 < arr.length; i += 2) {
    obj[String(arr[i])] = arr[i + 1];
  }
  return obj;
}

function pickPrefixed(hashObj, prefix) {
  const out = [];
  for (const [k, v] of Object.entries(hashObj)) {
    if (k.startsWith(prefix)) {
      out.push([k.slice(prefix.length), Number(v) || 0]);
    }
  }
  return out.sort((a, b) => b[1] - a[1]);
}

async function main() {
  const { envFile, days } = parseArgs(process.argv.slice(2));
  const { map } = loadEnvMap(envFile);

  const cgKey = getEnv(map, "COINGECKO_API_KEY");
  const upstashUrl = getEnv(map, "UPSTASH_REDIS_REST_URL", "KV_REST_API_URL").replace(
    /\/+$/,
    ""
  );
  const upstashToken = getEnv(
    map,
    "KV_REST_API_READ_ONLY_TOKEN",
    "KV_REST_API_TOKEN",
    "UPSTASH_REDIS_REST_TOKEN"
  );

  console.log("=== Parallax Live Usage Inspector ===");

  if (cgKey) {
    try {
      const cgRes = await fetch("https://pro-api.coingecko.com/api/v3/key", {
        headers: { "x-cg-pro-api-key": cgKey },
        signal: AbortSignal.timeout(8_000),
      });
      if (cgRes.ok) {
        const cg = await cgRes.json();
        console.log(
          `CoinGecko Quota: plan=${cg.plan ?? "unknown"} | used=${cg.current_total_monthly_calls ?? "?"} | remaining=${cg.current_remaining_monthly_calls ?? "?"}`
        );
      } else {
        console.log(`CoinGecko Quota: HTTP ${cgRes.status}`);
      }
    } catch (err) {
      console.log(
        `CoinGecko Quota: unavailable (${err instanceof Error ? err.message : "error"})`
      );
    }
  } else {
    console.log("CoinGecko Quota: COINGECKO_API_KEY not set.");
  }

  if (!upstashUrl || !upstashToken) {
    console.log(
      "\nUpstash Redis credentials not found in environment or env file."
    );
    console.log(
      "To inspect live telemetry from Vercel KV/Upstash, copy KV_REST_API_URL and\n" +
        "KV_REST_API_READ_ONLY_TOKEN from Vercel Dashboard (Settings -> Environment Variables)\n" +
        "or Upstash Console into .env.local (Vercel CLI blocks `vercel env pull` from\n" +
        "exporting integration KV secrets), then run: npm run usage"
    );
    return;
  }

  const utcDays = getUtcDays(days);
  const today = utcDays[0];
  const commands = [];
  for (const d of utcDays) {
    commands.push(["HGETALL", `parallax:stats:daily:${d}`]);
    commands.push(["PFCOUNT", `parallax:stats:visitors:${d}`]);
  }
  commands.push(["ZREVRANGE", `parallax:stats:targets:${today}`, 0, 14, "WITHSCORES"]);
  commands.push(["LRANGE", "parallax:stats:recent", 0, 19]);

  const res = await fetch(`${upstashUrl}/pipeline`, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: {
      authorization: `Bearer ${upstashToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(8_000),
  });

  if (!res.ok) {
    console.error(`Upstash Redis pipeline failed with HTTP ${res.status}.`);
    process.exitCode = 1;
    return;
  }

  const results = await res.json();
  if (!Array.isArray(results)) {
    console.error("Unexpected Upstash Redis response format.");
    process.exitCode = 1;
    return;
  }

  console.log(`\nDaily API & Tester Activity (last ${days} UTC day(s)):`);
  for (let i = 0; i < utcDays.length; i++) {
    const day = utcDays[i];
    const dailyObj = pairsToObject(results[i * 2]?.result);
    const visitors = Number(results[i * 2 + 1]?.result ?? 0);
    const total = Number(dailyObj.total ?? 0);
    if (total === 0 && visitors === 0 && i > 0) continue;

    const ok = Number(dailyObj["outcome:ok"] ?? 0);
    const blocked = Number(dailyObj["outcome:blocked_403"] ?? 0);
    const limited = Number(dailyObj["outcome:rate_limited"] ?? 0);
    const countries = pickPrefixed(dailyObj, "country:")
      .slice(0, 5)
      .map(([c, n]) => `${c}:${n}`)
      .join(", ");
    const routes = pickPrefixed(dailyObj, "route:")
      .map(([r, n]) => `${r}=${n}`)
      .join(", ");

    console.log(
      `  ${day} | total=${total} | unique_visitors=${visitors} | ok=${ok} | blocked_403=${blocked} | rate_limited=${limited}`
    );
    if (countries) console.log(`    countries: ${countries}`);
    if (routes) console.log(`    routes:    ${routes}`);
  }

  const targetsIdx = utcDays.length * 2;
  const rawTargets = results[targetsIdx]?.result;
  const targets = pairsToObject(rawTargets);
  const targetEntries = Object.entries(targets);
  console.log(`\nTop Audited Targets Today (${today} UTC):`);
  if (targetEntries.length === 0) {
    console.log("  (none yet)");
  } else {
    for (const [k, score] of targetEntries) {
      console.log(`  ${String(score).padStart(4)}x  ${k}`);
    }
  }

  const recentRaw = results[targetsIdx + 1]?.result;
  console.log("\nRecent Events (newest first):");
  if (!Array.isArray(recentRaw) || recentRaw.length === 0) {
    console.log("  (none yet)");
  } else {
    for (const item of recentRaw) {
      try {
        const ev = typeof item === "string" ? JSON.parse(item) : item;
        const targetPart = ev.target ? ` target=${ev.target}` : "";
        console.log(
          `  ${ev.ts} | ${String(ev.outcome).padEnd(12)} | ${String(ev.route).padEnd(16)} | ${ev.country} | v:${ev.visitor}${targetPart}`
        );
      } catch {
        console.log(`  ${String(item)}`);
      }
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
