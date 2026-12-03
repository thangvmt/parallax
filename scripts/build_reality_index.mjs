#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const SNAPSHOT_PATH = path.join(
  ROOT_DIR,
  "src",
  "data",
  "reality-index-snapshot.json"
);
const PLACEHOLDER_KEY = "your_coingecko_pro_api_key_here";
const DEFAULT_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const ALLOWED_COINGECKO_HOSTS = new Set([
  "pro-api.coingecko.com",
  "api.coingecko.com",
]);
const REQUEST_TIMEOUT_MS = 18_000;
const POLITE_DELAY_MS = 350;
const TARGET_TOKEN_COUNT = 30;
const MAX_CANDIDATE_ATTEMPTS = 55;
const KNOWN_OPERATOR_LABELS = {
  AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51: "FOMO App Relayer Co-Signer",
};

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

function getCoinGeckoConfig() {
  loadEnvFile(path.join(ROOT_DIR, ".env.local"));
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  if (!apiKey || apiKey === PLACEHOLDER_KEY) {
    throw new Error(
      "COINGECKO_API_KEY is missing. Add it to .env.local or process.env."
    );
  }

  const rawBaseUrl =
    process.env.COINGECKO_API_BASE_URL?.trim() || DEFAULT_BASE_URL;
  const parsed = new URL(rawBaseUrl);
  if (
    parsed.protocol !== "https:" ||
    !ALLOWED_COINGECKO_HOSTS.has(parsed.hostname.toLowerCase()) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error("Invalid COINGECKO_API_BASE_URL.");
  }

  return {
    apiKey,
    baseUrl: `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`,
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loadForensics() {
  const source = fs.readFileSync(
    path.join(ROOT_DIR, "src", "lib", "forensics.ts"),
    "utf8"
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  return import(
    `data:text/javascript;base64,${Buffer.from(compiled, "utf8").toString("base64")}`
  );
}

async function cgGet(config, endpointPath, searchParams = {}) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (v !== undefined && v !== null && String(v) !== "") {
      params.set(k, String(v));
    }
  }
  const qs = params.toString();
  const fullPath = qs ? `${endpointPath}?${qs}` : endpointPath;
  const url = `${config.baseUrl}${fullPath}`;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    await sleep(POLITE_DELAY_MS);
    const res = await fetch(url, {
      method: "GET",
      redirect: "error",
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": config.apiKey,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (res.ok) {
      const json = await res.json();
      return { status: res.status, data: json };
    }

    const retryable =
      res.status === 429 ||
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504;
    if (attempt < 2 && retryable) {
      const retrySec = Number(res.headers.get("retry-after") || "1");
      const delayMs =
        res.status === 429
          ? Math.min(3_000, Math.max(800, Math.round(retrySec * 1_000)))
          : 1_000;
      await sleep(delayMs);
      continue;
    }

    const err = new Error(`HTTP ${res.status} on ${fullPath}`);
    err.status = res.status;
    throw err;
  }

  const exhausted = new Error(`Exhausted retries on ${fullPath}`);
  exhausted.status = 503;
  throw exhausted;
}

function extractMegafilterCandidates(payload, forensics, seenMap, excluded) {
  const includedMap = new Map();
  for (const inc of Array.isArray(payload?.included) ? payload.included : []) {
    if (inc && typeof inc.id === "string") {
      includedMap.set(inc.id, inc.attributes ?? {});
    }
  }

  for (const pool of Array.isArray(payload?.data) ? payload.data : []) {
    const baseId = pool?.relationships?.base_token?.data?.id ?? "";
    const tokenAddress = baseId.replace(/^solana_/, "");
    if (!tokenAddress) continue;

    if (forensics.BENCHMARK_MINTS.has(tokenAddress)) {
      if (!excluded.some((e) => e.tokenAddress === tokenAddress)) {
        excluded.push({
          tokenAddress,
          symbol: forensics.sanitizeDisplayText(
            includedMap.get(baseId)?.symbol,
            "BENCHMARK",
            16
          ),
          reason: "benchmark_mint",
        });
      }
      continue;
    }

    if (seenMap.has(tokenAddress)) continue;

    const attrs = pool?.attributes ?? {};
    const tokenAttrs = includedMap.get(baseId) ?? {};
    const rawPoolName = forensics.sanitizeDisplayText(
      attrs.name,
      "TOKEN / SOL",
      48
    );
    const guessedSymbol = forensics.sanitizeDisplayText(
      rawPoolName.split("/")[0],
      "TOKEN",
      16
    );
    const symbol = forensics.sanitizeDisplayText(
      tokenAttrs.symbol,
      guessedSymbol,
      16
    );
    const name = forensics.sanitizeDisplayText(tokenAttrs.name, symbol, 48);

    seenMap.set(tokenAddress, {
      tokenAddress,
      poolAddress: typeof attrs.address === "string" ? attrs.address : "",
      poolName: rawPoolName,
      symbol,
      name,
      dex: forensics.sanitizeDisplayText(
        pool?.relationships?.dex?.data?.id,
        "solana",
        24
      ),
      spotPriceUsd: Math.max(0, forensics.parseNum(attrs.base_token_price_usd)),
      h24VolumeUsd: Math.max(0, forensics.parseNum(attrs.volume_usd?.h24)),
      reserveUsd: Math.max(0, forensics.parseNum(attrs.reserve_in_usd)),
      imageUrl: forensics.sanitizeImageUrl(tokenAttrs.image_url),
    });
  }
}

async function main() {
  const config = getCoinGeckoConfig();
  const forensics = await loadForensics();
  const startedAtIso = new Date().toISOString();

  console.log("[Parallax Index] Querying Solana megafilter cohorts...");

  const candidateMap = new Map();
  const excluded = [];

  const megafilterQueries = [
    { label: "h6_trending p1", sort: "h6_trending", page: 1 },
    { label: "h6_trending p2", sort: "h6_trending", page: 2 },
    { label: "h24_volume_usd_desc p1", sort: "h24_volume_usd_desc", page: 1 },
  ];

  for (const q of megafilterQueries) {
    try {
      const res = await cgGet(config, "/onchain/pools/megafilter", {
        networks: "solana",
        reserve_in_usd_min: 50_000,
        h24_volume_usd_min: 100_000,
        pool_created_hour_min: 24,
        tx_count_min: 500,
        checks: "good_gt_score",
        sort: q.sort,
        page: q.page,
        include: "base_token",
      });
      extractMegafilterCandidates(res.data, forensics, candidateMap, excluded);
      console.log(
        `  - ${q.label}: unique non-benchmark pool tokens accumulated = ${candidateMap.size}`
      );
      if (q.sort === "h6_trending" && q.page === 2 && candidateMap.size >= 45) {
        break;
      }
    } catch (err) {
      console.warn(`  ! Warning on ${q.label}: ${err.message}`);
    }
  }

  const candidates = Array.from(candidateMap.values()).slice(
    0,
    MAX_CANDIDATE_ATTEMPTS
  );
  const tokens = [];
  let candidateAttempts = 0;

  for (const cand of candidates) {
    if (tokens.length >= TARGET_TOKEN_COUNT) break;
    candidateAttempts += 1;

    try {
      const ttRes = await cgGet(
        config,
        `/onchain/networks/solana/tokens/${encodeURIComponent(cand.tokenAddress)}/top_traders`,
        { traders: 20, sort: "realized_pnl_usd_desc" }
      );
      const rawTraders = Array.isArray(ttRes.data?.data?.attributes?.traders)
        ? ttRes.data.data.attributes.traders
        : [];
      if (rawTraders.length < 5) {
        excluded.push({
          tokenAddress: cand.tokenAddress,
          symbol: cand.symbol,
          reason: "fewer_than_5_traders",
          traderCount: rawTraders.length,
        });
        continue;
      }

      const classified = rawTraders.map((row, idx) =>
        forensics.classifyTopTrader(row, cand.spotPriceUsd, idx + 1)
      );

      const humanCount = classified.filter((t) => t.copyable).length;
      const dumperUnboughtCount = classified.filter(
        (t) =>
          t.category === "ZERO_BUY_DUMPER" ||
          t.category === "UNBOUGHT_INVENTORY"
      ).length;
      const botRouterCount = classified.length - humanCount - dumperUnboughtCount;
      const uncopyablePct = Math.round(
        ((classified.length - humanCount) / classified.length) * 100
      );

      const headlinePnlUsd = classified.reduce(
        (sum, t) => sum + t.realizedPnlUsd,
        0
      );
      const humanCopyablePnlUsd = classified
        .filter((t) => t.copyable)
        .reduce((sum, t) => sum + t.realizedPnlUsd, 0);
      const uncopyablePnlUsd = headlinePnlUsd - humanCopyablePnlUsd;

      tokens.push({
        tokenAddress: cand.tokenAddress,
        poolAddress: cand.poolAddress,
        symbol: cand.symbol,
        name: cand.name,
        dex: cand.dex,
        spotPriceUsd: cand.spotPriceUsd,
        h24VolumeUsd: cand.h24VolumeUsd,
        reserveUsd: cand.reserveUsd,
        imageUrl: cand.imageUrl,
        totalTraders: classified.length,
        humanCount,
        botRouterCount,
        dumperUnboughtCount,
        uncopyablePct,
        headlinePnlUsd,
        humanCopyablePnlUsd,
        uncopyablePnlUsd,
        traders: classified,
      });

      console.log(
        `  [${String(tokens.length).padStart(2, "0")}/${TARGET_TOKEN_COUNT}] $${cand.symbol.padEnd(10)} | ${classified.length} traders | ${uncopyablePct}% uncopyable | Headline $${(headlinePnlUsd / 1e6).toFixed(2)}M`
      );
    } catch (err) {
      const status = err?.status || 0;
      const reason =
        status === 400 || status === 404 || status === 422
          ? "top_traders_excluded_pre_sep2023_or_404"
          : "api_error";
      excluded.push({
        tokenAddress: cand.tokenAddress,
        symbol: cand.symbol,
        reason,
        status,
      });
    }
  }

  // Cross-market aggregation
  const allSlots = [];
  const uniqueWalletSet = new Set();
  for (const tok of tokens) {
    for (const trader of tok.traders) {
      uniqueWalletSet.add(trader.address);
      allSlots.push({ tokenSymbol: tok.symbol, tokenAddress: tok.tokenAddress, trader });
    }
  }

  const totalSlots = allSlots.length;
  const totalHeadlinePnlUsd = allSlots.reduce(
    (s, x) => s + x.trader.realizedPnlUsd,
    0
  );
  const totalHumanPnlUsd = allSlots
    .filter((x) => x.trader.copyable)
    .reduce((s, x) => s + x.trader.realizedPnlUsd, 0);
  const totalUncopyablePnlUsd = totalHeadlinePnlUsd - totalHumanPnlUsd;
  const totalHumanSlots = allSlots.filter((x) => x.trader.copyable).length;
  const uncopyableSlotPct =
    totalSlots > 0
      ? Math.round(((totalSlots - totalHumanSlots) / totalSlots) * 1000) / 10
      : 0;
  const uncopyablePnlPct =
    totalHeadlinePnlUsd > 0
      ? Math.round((totalUncopyablePnlUsd / totalHeadlinePnlUsd) * 1000) / 10
      : 0;

  const categoriesOrder = [
    "HFT_BOT",
    "ZERO_BUY_DUMPER",
    "UNBOUGHT_INVENTORY",
    "PRICE_ANOMALY_ROUTER",
    "HIGH_FREQ_TRADER",
    "NO_TRADES",
    "HUMAN_COPYABLE",
  ];
  const categoryBreakdown = categoriesOrder.map((cat) => {
    const matching = allSlots.filter((x) => x.trader.category === cat);
    const pnlUsd = matching.reduce((s, x) => s + x.trader.realizedPnlUsd, 0);
    return {
      category: cat,
      slots: matching.length,
      slotPct:
        totalSlots > 0
          ? Math.round((matching.length / totalSlots) * 1000) / 10
          : 0,
      realizedPnlUsd: pnlUsd,
      pnlPct:
        totalHeadlinePnlUsd > 0
          ? Math.round((pnlUsd / totalHeadlinePnlUsd) * 1000) / 10
          : 0,
    };
  });

  // Cross-token repeat offenders (uncopyable wallets appearing across >= 2 tokens)
  const uncopyableByWallet = new Map();
  for (const slot of allSlots) {
    if (slot.trader.copyable) continue;
    const addr = slot.trader.address;
    let entry = uncopyableByWallet.get(addr);
    if (!entry) {
      entry = {
        address: addr,
        knownLabel: KNOWN_OPERATOR_LABELS[addr] || null,
        tokenCount: 0,
        tokens: [],
        totalRealizedPnlUsd: 0,
        totalTradesAcrossTokens: 0,
        categoryCounts: {},
      };
      uncopyableByWallet.set(addr, entry);
    }
    entry.tokenCount += 1;
    entry.tokens.push(slot.tokenSymbol);
    entry.totalRealizedPnlUsd += slot.trader.realizedPnlUsd;
    entry.totalTradesAcrossTokens += slot.trader.totalTrades;
    entry.categoryCounts[slot.trader.category] =
      (entry.categoryCounts[slot.trader.category] || 0) + 1;
  }

  const repeatOffendersAll = Array.from(uncopyableByWallet.values()).filter(
    (e) => e.tokenCount >= 2
  );
  const repeatOffenderSlotCount = repeatOffendersAll.reduce(
    (s, e) => s + e.tokenCount,
    0
  );
  const repeatOffenderPnlUsd = repeatOffendersAll.reduce(
    (s, e) => s + e.totalRealizedPnlUsd,
    0
  );

  const crossTokenRepeatOffenders = repeatOffendersAll
    .map((e) => {
      const dominantCategory = Object.entries(e.categoryCounts).sort(
        (a, b) => b[1] - a[1]
      )[0][0];
      return {
        address: e.address,
        knownLabel: e.knownLabel,
        tokenCount: e.tokenCount,
        tokens: e.tokens,
        totalRealizedPnlUsd: e.totalRealizedPnlUsd,
        totalTradesAcrossTokens: e.totalTradesAcrossTokens,
        dominantCategory,
      };
    })
    .sort(
      (a, b) =>
        b.tokenCount - a.tokenCount ||
        b.totalRealizedPnlUsd - a.totalRealizedPnlUsd
    )
    .slice(0, 15);

  // Verify top 8 largest ZERO_BUY_DUMPER instances via live /transfers
  const topZeroBuyCandidates = allSlots
    .filter((x) => x.trader.category === "ZERO_BUY_DUMPER")
    .sort((a, b) => b.trader.realizedPnlUsd - a.trader.realizedPnlUsd)
    .slice(0, 8);

  console.log(
    `[Parallax Index] Verifying top ${topZeroBuyCandidates.length} zero-buy dumpers via live /transfers...`
  );
  const verifiedTransferDumpers = [];
  for (const item of topZeroBuyCandidates) {
    const addr = item.trader.address;
    let inboundTransferCount = 0;
    let inboundTokenAmount = 0;
    let totalRecentTransfers = 0;
    let transferVerified = false;

    try {
      const trRes = await cgGet(
        config,
        `/onchain/networks/solana/wallets/${encodeURIComponent(addr)}/transfers`
      );
      const list = Array.isArray(trRes.data?.data) ? trRes.data.data : [];
      totalRecentTransfers = list.length;
      for (const tr of list) {
        const a = tr?.attributes;
        if (!a) continue;
        if (a.direction === "in" && a.token_address === item.tokenAddress) {
          inboundTransferCount += 1;
          inboundTokenAmount += Math.max(0, forensics.parseNum(a.amount));
        }
      }
      transferVerified = true;
    } catch {
      transferVerified = false;
    }

    verifiedTransferDumpers.push({
      address: addr,
      tokenSymbol: item.tokenSymbol,
      tokenAddress: item.tokenAddress,
      realizedPnlUsd: item.trader.realizedPnlUsd,
      buyCount: item.trader.buyCount,
      sellCount: item.trader.sellCount,
      soldTokens: item.trader.soldTokens,
      transferVerified,
      totalRecentTransfers,
      matchedInboundTransferCount: inboundTransferCount,
      matchedInboundTokenAmount: inboundTokenAmount,
    });
  }

  // Top 10 human-paced candidates (deduplicated by address, highest PnL)
  const humanBestByAddr = new Map();
  for (const slot of allSlots) {
    if (!slot.trader.copyable) continue;
    const prev = humanBestByAddr.get(slot.trader.address);
    if (!prev || slot.trader.realizedPnlUsd > prev.realizedPnlUsd) {
      humanBestByAddr.set(slot.trader.address, {
        address: slot.trader.address,
        tokenSymbol: slot.tokenSymbol,
        tokenAddress: slot.tokenAddress,
        realizedPnlUsd: slot.trader.realizedPnlUsd,
        buyCount: slot.trader.buyCount,
        sellCount: slot.trader.sellCount,
        realizedMultiple: slot.trader.realizedMultiple,
        label: slot.trader.label,
      });
    }
  }
  const topHumanCandidates = Array.from(humanBestByAddr.values())
    .sort((a, b) => b.realizedPnlUsd - a.realizedPnlUsd)
    .slice(0, 10);

  const snapshot = {
    meta: {
      snapshotAt: startedAtIso,
      completedAt: new Date().toISOString(),
      methodologyVersion: "1.0.0",
      targetTokenCount: TARGET_TOKEN_COUNT,
      tokensAnalyzed: tokens.length,
      candidatePoolsDiscovered: candidateMap.size,
      candidatePoolsProbed: candidateAttempts,
      excludedCount: excluded.length,
      filters: {
        network: "solana",
        reserveInUsdMin: 50_000,
        h24VolumeUsdMin: 100_000,
        poolCreatedHourMin: 24,
        txCountMin: 500,
        checks: "good_gt_score",
      },
    },
    aggregates: {
      totalSlots,
      uniqueWallets: uniqueWalletSet.size,
      totalHeadlinePnlUsd,
      totalHumanPnlUsd,
      totalUncopyablePnlUsd,
      totalHumanSlots,
      uncopyableSlots: totalSlots - totalHumanSlots,
      uncopyableSlotPct,
      uncopyablePnlPct,
      repeatOffenderWallets: repeatOffendersAll.length,
      repeatOffenderSlotCount,
      repeatOffenderSlotPct:
        totalSlots > 0
          ? Math.round((repeatOffenderSlotCount / totalSlots) * 1000) / 10
          : 0,
      repeatOffenderPnlUsd,
      repeatOffenderPnlPct:
        totalHeadlinePnlUsd > 0
          ? Math.round((repeatOffenderPnlUsd / totalHeadlinePnlUsd) * 1000) / 10
          : 0,
      categoryBreakdown,
    },
    crossTokenRepeatOffenders,
    verifiedTransferDumpers,
    topHumanCandidates,
    excluded,
    tokens,
  };

  fs.mkdirSync(path.dirname(SNAPSHOT_PATH), { recursive: true });
  fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2), "utf8");

  console.log("\n=== PARALLAX SOLANA REALITY INDEX SUMMARY ===");
  console.log(
    `Tokens: ${tokens.length} | Leaderboard Slots: ${totalSlots} | Unique Wallets: ${uniqueWalletSet.size}`
  );
  console.log(
    `Headline PnL: $${(totalHeadlinePnlUsd / 1e6).toFixed(2)}M | Human PnL: $${(totalHumanPnlUsd / 1e6).toFixed(2)}M | Uncopyable PnL: $${(totalUncopyablePnlUsd / 1e6).toFixed(2)}M (${uncopyablePnlPct}%)`
  );
  console.log(
    `Uncopyable Slots: ${totalSlots - totalHumanSlots}/${totalSlots} (${uncopyableSlotPct}%)`
  );
  console.log("Category Breakdown:");
  for (const row of categoryBreakdown) {
    console.log(
      `  - ${row.category.padEnd(22)} ${String(row.slots).padStart(4)} slots (${String(row.slotPct).padStart(5)}%) | $${(row.realizedPnlUsd / 1e6).toFixed(2)}M (${row.pnlPct}%)`
    );
  }
  console.log(
    `Cross-token Repeat Offenders (>=2 tokens): ${repeatOffendersAll.length} wallets occupying ${repeatOffenderSlotCount} slots (${snapshot.aggregates.repeatOffenderSlotPct}%) & $${(repeatOffenderPnlUsd / 1e6).toFixed(2)}M (${snapshot.aggregates.repeatOffenderPnlPct}%)`
  );
  console.log(`Saved snapshot -> ${SNAPSHOT_PATH}`);
}

main().catch((err) => {
  console.error("Failed to build reality index:", err.message);
  process.exitCode = 1;
});
