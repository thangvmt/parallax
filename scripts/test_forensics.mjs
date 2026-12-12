import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const forensicsPath = path.join(ROOT_DIR, "src", "lib", "forensics.ts");
const source = fs.readFileSync(forensicsPath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

const forensicsUrl = `data:text/javascript;base64,${Buffer.from(compiled, "utf8").toString("base64")}`;
const forensics = await import(forensicsUrl);

const {
  buildRwaBenchmarkSummary,
  classifyTokenAssetProfile,
  classifyTopTrader,
  computeCrossPoolSpread,
  computeNonLpTop10Pct,
  derivePoolFlowSummary,
  estimateSafeCopySizeUsd,
  evaluateCopySizeCapacity,
  getVerifiedAssetLabel,
  mergeOhlcvPoolData,
  parseCompareAddressesParam,
  computeTickDelayReplay,
  rankComparedWallets,
  resolvePresetSideStats,
  RWA_ID_BY_SOLANA_MINT,
  selectPrimaryOhlcvWindows,
  simulateWalletCopyLatency,
  summarizeTokenAudit,
  summarizeUniqueTradeReplays,
} = forensics;

// Live STONK fixtures from CoinGecko Analyst probe
const STONK_SPOT_PRICE = 0.060236;
const STONK_TOP_TRADERS = [
  {
    address: "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
    realized_pnl_usd: "9574690.92",
    unrealized_pnl_usd: null,
    token_balance: null,
    average_buy_price_usd: "0.04777",
    average_sell_price_usd: "0.04509",
    total_buy_count: 419408,
    total_sell_count: 387031,
    total_buy_token_amount: "2012179413.20",
    total_sell_token_amount: "2344257106.81",
    total_buy_usd: "96125075.31",
    total_sell_usd: "105699766.22",
  },
  {
    address: "FrhLfj81LRpMR3EwSSCGPzHmxsnoq8h628ne68vK5oMN",
    realized_pnl_usd: "4466076.77",
    unrealized_pnl_usd: null,
    token_balance: null,
    average_buy_price_usd: "0.08895",
    average_sell_price_usd: "0.09656",
    total_buy_count: 27132,
    total_sell_count: 40165,
    total_buy_token_amount: "81149224.60",
    total_sell_token_amount: "121000345.96",
    total_buy_usd: "7218067.33",
    total_sell_usd: "11684144.09",
  },
  {
    address: "4GQeEya6ZTwvXre4Br6ZfDyfe2WQMkcDz2QbkJZazVqS",
    realized_pnl_usd: "2352096.31",
    unrealized_pnl_usd: null,
    token_balance: null,
    average_buy_price_usd: "0.09785",
    average_sell_price_usd: "0.07299",
    total_buy_count: 5575,
    total_sell_count: 13273,
    total_buy_token_amount: "16766229.26",
    total_sell_token_amount: "54702381.68",
    total_buy_usd: "1640582.60",
    total_sell_usd: "3992678.91",
  },
  {
    address: "Cek7ZofJtYcgTMhXWxQcFhFEW6TMfMdUUjEja1nmbEyF",
    realized_pnl_usd: "2039940.52",
    unrealized_pnl_usd: null,
    token_balance: null,
    average_buy_price_usd: "147.8458",
    average_sell_price_usd: "147.3494",
    total_buy_count: 4552,
    total_sell_count: 4946,
    total_buy_token_amount: "1474265.27",
    total_sell_token_amount: "1493076.87",
    total_buy_usd: "217964041.07",
    total_sell_usd: "220003981.59",
  },
  {
    address: "7dGrdJRYtsNR8UYxZ3TnifXGjGc9eRYLq9sELwYpuuUu",
    realized_pnl_usd: "1742319.99",
    unrealized_pnl_usd: "269797.86",
    token_balance: "33777007.02",
    average_buy_price_usd: "0.05229",
    average_sell_price_usd: "0.06521",
    total_buy_count: 19200,
    total_sell_count: 21265,
    total_buy_token_amount: "168621760.32",
    total_sell_token_amount: "134844753.29",
    total_buy_usd: "8816442.02",
    total_sell_usd: "8792720.52",
  },
  {
    address: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
    realized_pnl_usd: "1634789.88",
    unrealized_pnl_usd: "140541.32",
    token_balance: "2420921.73",
    average_buy_price_usd: "0.00222",
    average_sell_price_usd: "0.06534",
    total_buy_count: 90,
    total_sell_count: 750,
    total_buy_token_amount: "28318990.64",
    total_sell_token_amount: "25898068.90",
    total_buy_usd: "62871.60",
    total_sell_usd: "1692286.74",
  },
  {
    address: "2xGeHfqdPPNhg6ehu1TjtgJFUePySZNmSwzrZsc59RPp",
    realized_pnl_usd: "1485780.01",
    unrealized_pnl_usd: null,
    token_balance: null,
    average_buy_price_usd: "0.0",
    average_sell_price_usd: "0.29941",
    total_buy_count: 0,
    total_sell_count: 112,
    total_buy_token_amount: "0.0",
    total_sell_token_amount: "4962350.00",
    total_buy_usd: "0.0",
    total_sell_usd: "1485780.01",
  },
  {
    address: "GCvHhEUYQwTJ8jyf8Lc4bv8jBXyZU4LMMsZCobwEPzvM",
    realized_pnl_usd: "1425215.66",
    unrealized_pnl_usd: null,
    token_balance: null,
    average_buy_price_usd: "0.14053",
    average_sell_price_usd: "0.13205",
    total_buy_count: 3443,
    total_sell_count: 4327,
    total_buy_token_amount: "6304963.02",
    total_sell_token_amount: "17502206.12",
    total_buy_usd: "886005.79",
    total_sell_usd: "2311221.45",
  },
  {
    address: "jCqtH41KhJNHgEXR378o44xXopjSEbfMVReAyvZTASi",
    realized_pnl_usd: "1382438.84",
    unrealized_pnl_usd: null,
    token_balance: null,
    average_buy_price_usd: "129.1560",
    average_sell_price_usd: "128.6354",
    total_buy_count: 1534,
    total_sell_count: 1403,
    total_buy_token_amount: "335584.83",
    total_sell_token_amount: "347689.90",
    total_buy_usd: "43342783.85",
    total_sell_usd: "44725222.70",
  },
  {
    address: "AEtL29wgARtujVynpgoDtUMLvM7NmZ6WALcjD2NjU8Dk",
    realized_pnl_usd: "1362072.56",
    unrealized_pnl_usd: "131196.20",
    token_balance: "9362487.23",
    average_buy_price_usd: "0.04626",
    average_sell_price_usd: "0.19527",
    total_buy_count: 131,
    total_sell_count: 132,
    total_buy_token_amount: "18503416.10",
    total_sell_token_amount: "9140928.87",
    total_buy_usd: "855967.49",
    total_sell_usd: "1784931.66",
  },
];

test("classifies STONK top 10 traders accurately with JSON-safe null ratio (no Infinity)", () => {
  const c1 = classifyTopTrader(STONK_TOP_TRADERS[0], STONK_SPOT_PRICE, 1);
  assert.equal(c1.category, "HFT_BOT");
  assert.equal(c1.copyable, false);

  const c4 = classifyTopTrader(STONK_TOP_TRADERS[3], STONK_SPOT_PRICE, 4);
  assert.equal(c4.category, "PRICE_ANOMALY_ROUTER");
  assert.equal(c4.copyable, false);

  const c6 = classifyTopTrader(STONK_TOP_TRADERS[5], STONK_SPOT_PRICE, 6);
  assert.equal(c6.category, "HUMAN_COPYABLE");
  assert.equal(c6.copyable, true);

  const c7 = classifyTopTrader(STONK_TOP_TRADERS[6], STONK_SPOT_PRICE, 7);
  assert.equal(c7.category, "ZERO_BUY_DUMPER");
  assert.equal(c7.copyable, false);
  assert.equal(c7.soldToBoughtRatio, null);

  const c10 = classifyTopTrader(STONK_TOP_TRADERS[9], STONK_SPOT_PRICE, 10);
  assert.equal(c10.category, "HUMAN_COPYABLE");
  assert.equal(c10.copyable, true);

  const summary = summarizeTokenAudit({
    tokenAddress: "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
    tokenOverview: null,
    tokenInfo: null,
    topHolders: null,
    topTraders: {
      data: {
        id: "solana_6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
        type: "top_trader",
        attributes: { traders: STONK_TOP_TRADERS },
      },
    },
    rpcMintCheck: { mintAuthorityPresent: false, freezeAuthorityPresent: true },
  });

  assert.equal(summary.totalTradersAnalyzed, 10);
  assert.equal(summary.humanCount, 2);
  assert.equal(summary.dumperUnboughtCount + summary.botRouterCount + summary.humanCount, 10);
  assert.equal(summary.uncopyablePct, 80);
  assert.equal(summary.safety.mintAuthority, "no");
  assert.equal(summary.safety.freezeAuthority, "yes");

  // Round-trip JSON check
  const roundTripped = JSON.parse(JSON.stringify(summary));
  assert.equal(roundTripped.traders[6].soldToBoughtRatio, null);
});

test("crashed -95% token human buyer stays HUMAN_COPYABLE and zero-trade wallet is NO_TRADES", () => {
  const crashedHuman = classifyTopTrader(
    {
      address: "HumanCrashed1111111111111111111111111111111",
      realized_pnl_usd: "45000",
      unrealized_pnl_usd: null,
      token_balance: null,
      average_buy_price_usd: "0.05",
      average_sell_price_usd: "0.18",
      total_buy_count: 4,
      total_sell_count: 6,
      total_buy_token_amount: "1000000",
      total_sell_token_amount: "1000000",
      total_buy_usd: "50000",
      total_sell_usd: "180000",
    },
    0.001, // down >95% from entry
    1
  );
  assert.equal(crashedHuman.category, "HUMAN_COPYABLE");
  assert.equal(crashedHuman.copyable, true);

  const emptyRow = classifyTopTrader(
    {
      address: "ZeroTrades111111111111111111111111111111111",
      realized_pnl_usd: "0",
      unrealized_pnl_usd: null,
      token_balance: null,
      average_buy_price_usd: "0",
      average_sell_price_usd: "0",
      total_buy_count: 0,
      total_sell_count: 0,
      total_buy_token_amount: "0",
      total_sell_token_amount: "0",
      total_buy_usd: "0",
      total_sell_usd: "0",
    },
    0.05,
    2
  );
  assert.equal(emptyRow.category, "NO_TRADES");
  assert.equal(emptyRow.copyable, false);
});

test("computeNonLpTop10Pct excludes LP-labeled holders", () => {
  const pct = computeNonLpTop10Pct({
    data: {
      id: "x",
      type: "top_holder",
      attributes: {
        holders: [
          { rank: 1, address: "a", label: "LP", amount: "1", percentage: "50.0", value: "100" },
          { rank: 2, address: "b", label: null, amount: "1", percentage: "5.25", value: "10" },
          { rank: 3, address: "c", label: "lp", amount: "1", percentage: "20.0", value: "40" },
          { rank: 4, address: "d", label: null, amount: "1", percentage: "3.75", value: "7" },
        ],
      },
    },
  });
  assert.equal(pct, 9);
});

test("OHLCV 1m latency simulation handles exact timestamp lookup, missing gaps, multi-hop tx grouping, and SOL/dust transfer filtering", () => {
  const wallet = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const pool = "Pool1111111111111111111111111111111111111111";
  const tokenMint = "TokenA11111111111111111111111111111111111111";
  const solMint = "So11111111111111111111111111111111111111112";
  const t0 = 1796255400; // exact minute boundary

  // 6 swap events sharing 1 tx_hash (Jupiter multi-hop split) should NOT trigger burst penalty!
  const multiHopTrades = Array.from({ length: 6 }, (_, i) => ({
    id: `t-${i}`,
    type: "trade",
    attributes: {
      pool_address: pool,
      pool_dex: "meteora",
      block_number: 100,
      block_timestamp: new Date((t0 + 12) * 1000).toISOString(),
      tx_hash: "shared_tx_hash_multihop",
      tx_from_address: wallet,
      kind: "buy",
      from_token_address: solMint,
      to_token_address: tokenMint,
      from_token_amount: "10",
      to_token_amount: "10000",
      price_from_in_usd: "100",
      price_to_in_usd: "0.10",
      volume_in_usd: "1000",
      is_anomalous: false,
    },
  }));

  // Plus a sell at t0 + 1200 (gap candle missing at +60/+180 should NOT pull distant candle)
  multiHopTrades.push({
    id: "t-sell",
    type: "trade",
    attributes: {
      pool_address: pool,
      pool_dex: "meteora",
      block_number: 120,
      block_timestamp: new Date((t0 + 1200) * 1000).toISOString(),
      tx_hash: "sell_tx_hash",
      tx_from_address: wallet,
      kind: "sell",
      from_token_address: tokenMint,
      to_token_address: solMint,
      from_token_amount: "5000",
      to_token_amount: "7",
      price_from_in_usd: "0.14",
      price_to_in_usd: "100",
      volume_in_usd: "700",
      is_anomalous: false,
    },
  });

  const result = simulateWalletCopyLatency({
    walletAddress: wallet,
    walletPnl: {
      data: {
        id: wallet,
        type: "wallet_pnl",
        attributes: {
          wallet_address: wallet,
          total_realized_pnl_usd: "50000",
          total_unrealized_pnl_usd: "1000",
          total_tokens: 5,
          networks: [{ network: "solana", realized_pnl_usd: "50000", unrealized_pnl_usd: "1000", tokens: 5 }],
          token_stats: [
            {
              network: "solana",
              address: tokenMint,
              name: "TokenA",
              symbol: "TOKA",
              decimals: 6,
              realized_pnl_usd: "30000",
              unrealized_pnl_usd: "1000",
              average_buy_price_usd: "0.10",
              average_sell_price_usd: "0.14",
              total_buy_count: 2,
              total_sell_count: 1,
              total_buy_token_amount: "500000",
              total_sell_token_amount: "5000",
              total_buy_usd: "50000",
              total_sell_usd: "700",
            },
            {
              network: "solana",
              address: "TokenB11111111111111111111111111111111111111",
              name: "TokenB",
              symbol: "TOKB",
              decimals: 6,
              realized_pnl_usd: "20000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "0.50",
              average_sell_price_usd: "0.80",
              total_buy_count: 4,
              total_sell_count: 3,
              total_buy_token_amount: "100000",
              total_sell_token_amount: "100000",
              total_buy_usd: "50000",
              total_sell_usd: "70000",
            },
          ],
        },
      },
    },
    walletTrades: { data: multiHopTrades },
    walletTransfers: {
      data: [
        // Inbound SOL transfer should be ignored (benchmark mint)
        {
          id: "tr-sol",
          type: "transfer",
          attributes: {
            block_number: 90,
            tx_hash: "tr1",
            direction: "in",
            token_address: solMint,
            amount: "50",
            block_timestamp: new Date((t0 - 100) * 1000).toISOString(),
            from_address: "other",
            to_address: wallet,
            symbol: "SOL",
          },
        },
        // Tiny dust inbound transfer (<5% of 5000 sold) should be ignored
        {
          id: "tr-dust",
          type: "transfer",
          attributes: {
            block_number: 95,
            tx_hash: "tr2",
            direction: "in",
            token_address: tokenMint,
            amount: "1",
            block_timestamp: new Date((t0 - 50) * 1000).toISOString(),
            from_address: "other",
            to_address: wallet,
            symbol: "TOKA",
          },
        },
      ],
    },
    walletBalances: {
      data: {
        id: wallet,
        type: "wallet_balance",
        attributes: {
          wallet_address: wallet,
          total_value_usd: "10000",
          total_holdings: 1,
          balances: [],
        },
      },
    },
    ohlcvByPool: {
      [pool]: {
        baseAddress: tokenMint,
        baseSymbol: "TOKA",
        candles: [
          [t0 + 180, 0.1015, 0.1025, 0.101, 0.102, 20000],
          [t0 + 60, 0.1008, 0.1016, 0.1004, 0.1012, 15000],
          [t0, 0.0998, 0.101, 0.0995, 0.1006, 12000],
          // Note: t0+1200 candle absent so sell falls back cleanly to modeled rather than wrong time
        ],
      },
    },
  });

  assert.equal(result.ohlcvMatchedTrades, 6);
  assert.equal(result.modeledTrades, 6);
  assert.equal(result.unmeasuredTrades, 1);
  assert.equal(result.replays[6].matchMode, "unmeasured");
  assert.equal(result.replays[6].dragBpsBySec[30], null);
  assert.equal(result.latencyPresets[1].ohlcvMatchedCount, 6);
  assert.equal(result.latencyPresets[1].modeledCount, 1);
  assert.equal(result.transfers.inboundFundedSymbols.length, 0);
  assert.equal(result.scoreBreakdown.some((b) => b.delta === -25), false);
  assert.equal(result.cadence.isSmallRecentSample, true);
  assert.equal(result.copyabilityScore, 68);
  assert.equal(result.replays[0].tokenSymbol, "TOKA");

  const uniqueIds = new Set(result.replays.map((r) => r.id));
  assert.equal(uniqueIds.size, result.replays.length);

  const d = result.replays[0].dragBpsBySec;
  assert.ok(d[10] >= 35);
  assert.ok(d[10] <= d[30]);
  assert.ok(d[30] <= d[60]);
  assert.ok(d[60] <= d[180]);
});

test("empty wallet trades or missing upstream returns Insufficient Data (fail-closed)", () => {
  const wallet = "EmptyTrades111111111111111111111111111111111";
  const res = simulateWalletCopyLatency({
    walletAddress: wallet,
    walletPnl: null,
    walletTrades: { data: [] },
    walletTransfers: { data: [] },
    walletBalances: null,
    ohlcvByPool: {},
    sourceStatus: {
      pnl: "error",
      trades: "ok",
      transfers: "error",
      balances: "error",
    },
  });

  assert.equal(res.recentTradesCount, 0);
  assert.equal(res.copyabilityScore, null);
  assert.equal(res.verdictLabel, "Insufficient Data");
  assert.equal(res.verdictTone, "neutral");
  assert.equal(res.coverage.degraded, true);
  assert.equal(res.lifetime.realizedPnlUsd, null);
  assert.equal(res.portfolio.totalValueUsd, null);
  assert.deepEqual(res.scoreBreakdown, []);
  for (const preset of res.latencyPresets) {
    assert.equal(preset.avgDragBps, null);
    assert.equal(preset.dragPct, null);
    assert.equal(preset.estimatedCostPer1000Usd, null);
  }
});

test("partial wallet coverage caps score below green and withholds Copyable Cadence", () => {
  const wallet = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const tokenMint = "TokenA11111111111111111111111111111111111111";
  const solMint = "So11111111111111111111111111111111111111112";
  const pool = "Pool1111111111111111111111111111111111111111";

  const res = simulateWalletCopyLatency({
    walletAddress: wallet,
    walletPnl: {
      data: {
        id: wallet,
        type: "wallet_pnl",
        attributes: {
          wallet_address: wallet,
          total_realized_pnl_usd: "50000",
          total_unrealized_pnl_usd: "1000",
          total_tokens: 5,
          networks: [{ network: "solana", realized_pnl_usd: "50000", unrealized_pnl_usd: "1000", tokens: 5 }],
          token_stats: [
            {
              network: "solana",
              address: tokenMint,
              name: "TokenA",
              symbol: "TOKA",
              decimals: 6,
              realized_pnl_usd: "50000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "0.10",
              average_sell_price_usd: "0.20",
              total_buy_count: 1,
              total_sell_count: 1,
              total_buy_token_amount: "1000",
              total_sell_token_amount: "1000",
              total_buy_usd: "100",
              total_sell_usd: "200",
            },
          ],
        },
      },
    },
    walletTrades: {
      data: [
        {
          id: "t-1",
          type: "trade",
          attributes: {
            pool_address: pool,
            pool_dex: "meteora",
            block_number: 100,
            block_timestamp: "2026-12-01T10:00:10.000Z",
            tx_hash: "tx_valid_1",
            tx_from_address: wallet,
            kind: "buy",
            from_token_address: solMint,
            to_token_address: tokenMint,
            from_token_amount: "1",
            to_token_amount: "1000",
            price_from_in_usd: "100",
            price_to_in_usd: "0.10",
            volume_in_usd: "100",
            is_anomalous: false,
          },
        },
      ],
    },
    walletTransfers: null,
    walletBalances: null,
    ohlcvByPool: {},
    sourceStatus: {
      pnl: "ok",
      trades: "ok",
      transfers: "error",
      balances: "ok",
      ohlcvSkippedBudget: true,
    },
  });

  assert.equal(res.coverage.degraded, true);
  assert.notEqual(res.verdictTone, "green");
  assert.ok(res.copyabilityScore !== null && res.copyabilityScore <= 69);
  assert.ok(res.verdictLabel.includes("Partial Coverage"));
});

test("malformed OHLCV tuples are dropped and missing baseAddress blocks OHLCV matching", () => {
  const wallet = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const pool = "PoolMissingBase1111111111111111111111111111";
  const tokenMint = "TokenB11111111111111111111111111111111111111";
  const solMint = "So11111111111111111111111111111111111111112";
  const t0 = 1796255400;

  const res = simulateWalletCopyLatency({
    walletAddress: wallet,
    walletPnl: {
      data: {
        id: wallet,
        type: "wallet_pnl",
        attributes: {
          wallet_address: wallet,
          total_realized_pnl_usd: "1000",
          total_unrealized_pnl_usd: "0",
          total_tokens: 1,
          networks: [],
          token_stats: [],
        },
      },
    },
    walletTrades: {
      data: [
        {
          id: "t-bad-ohlcv",
          type: "trade",
          attributes: {
            pool_address: pool,
            pool_dex: "raydium",
            block_number: 1,
            block_timestamp: new Date((t0 + 5) * 1000).toISOString(),
            tx_hash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
            tx_from_address: wallet,
            kind: "buy",
            from_token_address: solMint,
            to_token_address: tokenMint,
            from_token_amount: "1",
            to_token_amount: "100",
            price_from_in_usd: "100",
            price_to_in_usd: "0.10",
            volume_in_usd: "100",
            is_anomalous: false,
          },
        },
      ],
    },
    walletTransfers: { data: [] },
    walletBalances: {
      data: {
        id: wallet,
        type: "wallet_balance",
        attributes: { wallet_address: wallet, total_value_usd: "100", total_holdings: 0, balances: [] },
      },
    },
    ohlcvByPool: {
      [pool]: {
        // baseAddress omitted + invalid high < low / NaN tuples
        candles: [
          [t0, 0.1, 0.05, 0.2, 0.1, 100],
          [t0 + 60, NaN, 0.2, 0.1, 0.15, 100],
        ],
      },
    },
  });

  assert.equal(res.ohlcvMatchedTrades, 0);
  assert.equal(res.modeledTrades, 0);
  assert.equal(res.unmeasuredTrades, 1);
  assert.equal(res.replays[0].matchMode, "unmeasured");
  assert.equal(res.latencyPresets[1].avgDragBps, null);
});

test("sanitizes bidi control chars, image hosts, and derives fixed Solscan URLs", () => {
  const evilSymbol = forensics.sanitizeDisplayText("BAD\u202Egp.png\u0007TOKEN", "SPL", 16);
  assert.equal(evilSymbol.includes("\u202E"), false);
  assert.equal(evilSymbol.includes("\u0007"), false);

  assert.equal(
    forensics.sanitizeImageUrl("https://coin-images.coingecko.com/coins/images/1/large/sol.png"),
    "https://coin-images.coingecko.com/coins/images/1/large/sol.png"
  );
  assert.equal(forensics.sanitizeImageUrl("https://evil-tracker.example/pixel.png"), null);
  assert.equal(forensics.sanitizeImageUrl("javascript:alert(1)"), null);

  const c = classifyTopTrader(
    {
      ...STONK_TOP_TRADERS[5],
      explorer_url: "https://phishing.example/steal?wallet=1",
    },
    STONK_SPOT_PRICE,
    6
  );
  assert.equal(
    c.explorerUrl,
    "https://solscan.io/account/GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq"
  );
});

test("maker-bot, clone check, relayer cap <=12, exTop1 and mixed OHLCV fail-closed behave accurately", () => {
  const botTape = {
    data: Array.from({ length: 12 }, (_, idx) => ({
      id: `b-${idx}`,
      type: "trade",
      attributes: {
        kind: "buy",
        block_timestamp: "2026-12-03T10:00:00Z",
        volume_in_usd: idx < 10 ? "4.50" : "85.00",
        tx_from_address: `Buyer${idx}11111111111111111111111111111111`,
        is_anomalous: false,
      },
    })),
  };
  const makerRes = forensics.analyzePoolTradesForMakerBot(botTape);
  assert.equal(makerRes.status, "fail");
  assert.ok((makerRes.microBuyPct ?? 0) >= 60);

  const cloneRes = forensics.analyzeCopycatClones({
    tokenAddress: "MintSmall11111111111111111111111111111111111",
    symbol: "LUCIA",
    poolReserveUsd: 60_000,
    fdvUsd: 300_000,
    mintAuthority: "no",
    freezeAuthority: "no",
    searchPools: {
      data: [
        {
          id: "p-spoof",
          type: "pool",
          attributes: {
            name: "LUCIA / USDC",
            reserve_in_usd: "150000000",
            volume_usd: { h24: "12000" }, // <1% reserve -> ignored spoof LP
          },
          relationships: {
            base_token: { data: { id: "solana_MintSpoof11111111111111111111111111111", type: "token" } },
          },
        },
        {
          id: "p-real-bigger",
          type: "pool",
          attributes: {
            name: "LUCIA / SOL",
            reserve_in_usd: "500000",
            volume_usd: { h24: "800000" }, // active larger real token
          },
          relationships: {
            base_token: { data: { id: "solana_MintOrig111111111111111111111111111111", type: "token" } },
          },
        },
      ],
    },
  });
  assert.equal(cloneRes.status, "fail");
  assert.equal(cloneRes.largestOtherTokenAddress, "MintOrig111111111111111111111111111111");

  const relayer = "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51";
  const poolA = "PoolA111111111111111111111111111111111111111";
  const poolB = "PoolB111111111111111111111111111111111111111";
  const mintA = "MintA111111111111111111111111111111111111111";
  const mintB = "MintB111111111111111111111111111111111111111";
  const sol = "So11111111111111111111111111111111111111112";
  const t0 = 1796255400;

  const relayerRes = simulateWalletCopyLatency({
    walletAddress: relayer,
    walletPnl: {
      data: {
        id: relayer,
        type: "wallet_pnl",
        attributes: {
          wallet_address: relayer,
          total_realized_pnl_usd: "5000000",
          total_unrealized_pnl_usd: "0",
          total_tokens: 50,
          networks: [],
          token_stats: [],
        },
      },
    },
    walletTrades: { data: [] },
    walletTransfers: { data: [] },
    walletBalances: {
      data: {
        id: relayer,
        type: "wallet_balance",
        attributes: { wallet_address: relayer, total_value_usd: "0", total_holdings: 0, balances: [] },
      },
    },
    ohlcvByPool: {},
  });
  assert.equal(relayerRes.verdictTone, "red");
  assert.ok(relayerRes.copyabilityScore !== null && relayerRes.copyabilityScore <= 12);
  assert.ok(relayerRes.verdictLabel.includes("App Relayer"));

  // Mixed OHLCV: 2 pools requested, poolA has aligned candle, poolB returns empty -> must degrade
  const human = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const mixedRes = simulateWalletCopyLatency({
    walletAddress: human,
    walletPnl: {
      data: {
        id: human,
        type: "wallet_pnl",
        attributes: {
          wallet_address: human,
          total_realized_pnl_usd: "100000",
          total_unrealized_pnl_usd: "0",
          total_tokens: 2,
          networks: [],
          token_stats: [
            {
              network: "solana",
              address: mintA,
              name: "TokenA",
              symbol: "TOKA",
              decimals: 6,
              realized_pnl_usd: "90000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "0.1",
              average_sell_price_usd: "0.2",
              total_buy_count: 5,
              total_sell_count: 5,
              total_buy_token_amount: "1000",
              total_sell_token_amount: "1000",
              total_buy_usd: "500",
              total_sell_usd: "1000",
            },
            {
              network: "solana",
              address: mintB,
              name: "TokenB",
              symbol: "TOKB",
              decimals: 6,
              realized_pnl_usd: "10000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "0.1",
              average_sell_price_usd: "0.2",
              total_buy_count: 5,
              total_sell_count: 5,
              total_buy_token_amount: "1000",
              total_sell_token_amount: "1000",
              total_buy_usd: "500",
              total_sell_usd: "1000",
            },
          ],
        },
      },
    },
    walletTrades: {
      data: [
        {
          id: "m-1",
          type: "trade",
          attributes: {
            pool_address: poolA,
            pool_dex: "meteora",
            block_number: 1,
            block_timestamp: new Date((t0 + 10) * 1000).toISOString(),
            tx_hash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
            tx_from_address: human,
            kind: "buy",
            from_token_address: sol,
            to_token_address: mintA,
            from_token_amount: "1",
            to_token_amount: "100",
            price_from_in_usd: "100",
            price_to_in_usd: "0.10",
            volume_in_usd: "100",
            is_anomalous: false,
          },
        },
        {
          id: "m-2",
          type: "trade",
          attributes: {
            pool_address: poolB,
            pool_dex: "raydium",
            block_number: 2,
            block_timestamp: new Date((t0 + 20) * 1000).toISOString(),
            tx_hash: "4eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
            tx_from_address: human,
            kind: "buy",
            from_token_address: sol,
            to_token_address: mintB,
            from_token_amount: "1",
            to_token_amount: "100",
            price_from_in_usd: "100",
            price_to_in_usd: "0.20",
            volume_in_usd: "200",
            is_anomalous: false,
          },
        },
      ],
    },
    walletTransfers: { data: [] },
    walletBalances: {
      data: {
        id: human,
        type: "wallet_balance",
        attributes: { wallet_address: human, total_value_usd: "100", total_holdings: 0, balances: [] },
      },
    },
    ohlcvByPool: {
      [poolA]: {
        baseAddress: mintA,
        baseSymbol: "TOKA",
        candles: [[t0, 0.1, 0.101, 0.099, 0.1005, 5000]],
      },
      [poolB]: {
        baseAddress: mintB,
        baseSymbol: "TOKB",
        candles: [], // empty 200 response for poolB
      },
    },
    sourceStatus: {
      pnl: "ok",
      trades: "ok",
      transfers: "ok",
      balances: "ok",
      ohlcvRequested: 2,
      ohlcvErroredPools: 0,
      ohlcvSkippedBudget: false,
    },
  });
  assert.equal(mixedRes.exTop1.isOneHitWonder, true);
  assert.equal(mixedRes.exTop1.topTokenSharePct, 90);
  assert.equal(mixedRes.exTop1.realizedPnlExTop1Usd, 10000);
  assert.equal(mixedRes.coverage.ohlcvUsablePools, 1);
  assert.equal(mixedRes.coverage.degraded, true);
  assert.notEqual(mixedRes.verdictTone, "green");
  assert.ok(mixedRes.copyabilityScore !== null && mixedRes.copyabilityScore <= 69);
});

test("v2.1 regressions: formatTicker, LMEOW 1.0-1.5x wording, deep LP/uniqueBuyers calibration, RPC holdings, burst/empty/swing wallets", () => {
  assert.equal(forensics.formatTicker("$$WIF"), "$WIF");

  // 1.0x-1.5x competing LP must NEVER claim "(this LP leads)"
  const lmeowClone = forensics.analyzeCopycatClones({
    tokenAddress: "MintSmall22222222222222222222222222222222222",
    symbol: "LMEOW",
    poolReserveUsd: 37_100,
    totalLiquidityUsd: 37_100,
    marketCapUsd: 100_000,
    fdvUsd: 100_000,
    gtScore: 45,
    mintAuthority: "no",
    freezeAuthority: "no",
    searchPools: {
      data: [
        {
          id: "p-larger-147x",
          type: "pool",
          attributes: {
            name: "LMEOW / SOL",
            reserve_in_usd: "54700",
            volume_usd: { h24: "80000" },
          },
          relationships: {
            base_token: { data: { id: "solana_MintBigger222222222222222222222222222222", type: "token" } },
          },
        },
      ],
    },
  });
  assert.equal(lmeowClone.status, "warn");
  assert.equal(lmeowClone.headline.includes("this LP leads"), false);
  assert.equal(lmeowClone.isLargestLiquidityPool, false);

  // Deep liquidity large cap ($TRUMP-like) with revoked auth & high GT Score must NOT trigger red "Contract risk"
  const deepCapCheck = forensics.analyzeCopycatClones({
    tokenAddress: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN",
    symbol: "TRUMP",
    poolReserveUsd: 3_770_000,
    totalLiquidityUsd: 10_000_000,
    marketCapUsd: 250_000_000,
    fdvUsd: 853_000_000,
    gtScore: 87,
    coingeckoCoinId: "official-trump",
    mintAuthority: "no",
    freezeAuthority: "no",
    searchPools: { data: [] },
  });
  assert.equal(deepCapCheck.status, "pass");

  // Retail spread across 70 buyers (68% small buys = 1.43 buys/wallet) downgrades to warn instead of false-red maker-bot
  const retailSmallBuys = {
    data: Array.from({ length: 100 }, (_, i) => ({
      id: `r-${i}`,
      type: "trade",
      attributes: {
        kind: "buy",
        block_timestamp: "2026-12-03T10:00:00Z",
        volume_in_usd: i < 68 ? "6.50" : "25.00",
        tx_from_address: `Retail${i % 70}1111111111111111111111111111111`,
        is_anomalous: false,
      },
    })),
  };
  const retailCheck = forensics.analyzePoolTradesForMakerBot(retailSmallBuys);
  assert.equal(retailCheck.status, "warn");

  // Empty wallet -> ZERO PASS cards
  const emptyWalletRes = simulateWalletCopyLatency({
    walletAddress: "EmptyWlt111111111111111111111111111111111111",
    walletPnl: {
      data: {
        id: "EmptyWlt111111111111111111111111111111111111",
        type: "wallet_pnl",
        attributes: {
          wallet_address: "EmptyWlt111111111111111111111111111111111111",
          total_realized_pnl_usd: "0",
          total_unrealized_pnl_usd: "0",
          total_tokens: 0,
          networks: [],
          token_stats: [],
        },
      },
    },
    walletTrades: { data: [] },
    walletTransfers: { data: [] },
    walletBalances: null,
    ohlcvByPool: {},
  });
  assert.equal(emptyWalletRes.copyabilityScore, null);
  for (const check of Object.values(emptyWalletRes.preCopyChecks)) {
    assert.notEqual(check.status, "pass");
  }

  // Burst (10 txs inside 8s) -> cadenceAndFunding fails and skips invalid swaps/day extrapolation
  const baseSec = 1796255400;
  const burstTrades = Array.from({ length: 10 }, (_, i) => ({
    id: `burst-${i}`,
    type: "trade",
    attributes: {
      pool_address: "Pool1111111111111111111111111111111111111111",
      pool_dex: "meteora",
      block_number: 100 + i,
      block_timestamp: new Date((baseSec + (i % 8)) * 1000).toISOString(),
      tx_hash: `BurstTx${i}11111111111111111111111111111111111`,
      tx_from_address: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
      kind: "buy",
      from_token_address: "So11111111111111111111111111111111111111112",
      to_token_address: "TokenA11111111111111111111111111111111111111",
      from_token_amount: "1",
      to_token_amount: "10",
      price_from_in_usd: "100",
      price_to_in_usd: "10",
      volume_in_usd: "100",
      is_anomalous: false,
    },
  }));
  const burstRes = simulateWalletCopyLatency({
    walletAddress: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
    walletPnl: {
      data: {
        id: "GZetT3",
        type: "wallet_pnl",
        attributes: {
          wallet_address: "GZetT3",
          total_realized_pnl_usd: "50000",
          total_unrealized_pnl_usd: "0",
          total_tokens: 3,
          networks: [],
          token_stats: [],
        },
      },
    },
    walletTrades: { data: burstTrades },
    walletTransfers: { data: [] },
    walletBalances: null,
    ohlcvByPool: {},
  });
  assert.equal(burstRes.preCopyChecks.cadenceAndFunding.status, "fail");
  assert.equal(burstRes.cadence.estimatedTradesPerDay, null);

  // Relayer fails skillVsOneHit; historical swing trader with 0 recent swaps gets amber partial cap <=64
  const relayerAddr = "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51";
  const relayerCheck = simulateWalletCopyLatency({
    walletAddress: relayerAddr,
    walletPnl: {
      data: {
        id: relayerAddr,
        type: "wallet_pnl",
        attributes: {
          wallet_address: relayerAddr,
          total_realized_pnl_usd: "5000000",
          total_unrealized_pnl_usd: "0",
          total_tokens: 20,
          networks: [],
          token_stats: [],
        },
      },
    },
    walletTrades: { data: [] },
    walletTransfers: { data: [] },
    walletBalances: null,
    ohlcvByPool: {},
  });
  assert.equal(relayerCheck.preCopyChecks.skillVsOneHit.status, "fail");

  const swingAddr = "4EtAJ1p8RjqccEVhEhaYnEgQ6kA4JHR8oYqyLFwARUj6";
  const swingCheck = simulateWalletCopyLatency({
    walletAddress: swingAddr,
    walletPnl: {
      data: {
        id: swingAddr,
        type: "wallet_pnl",
        attributes: {
          wallet_address: swingAddr,
          total_realized_pnl_usd: "1000000",
          total_unrealized_pnl_usd: "0",
          total_tokens: 15,
          networks: [],
          token_stats: [
            {
              network: "solana",
              address: "MintSwing11111111111111111111111111111111111",
              name: "SWING",
              symbol: "SWING",
              decimals: 6,
              realized_pnl_usd: "500000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "0.1",
              average_sell_price_usd: "0.2",
              total_buy_count: 10,
              total_sell_count: 10,
              total_buy_token_amount: "100",
              total_sell_token_amount: "100",
              total_buy_usd: "1000",
              total_sell_usd: "2000",
            },
            {
              network: "solana",
              address: "MintSwing22222222222222222222222222222222222",
              name: "SWG2",
              symbol: "SWG2",
              decimals: 6,
              realized_pnl_usd: "500000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "0.1",
              average_sell_price_usd: "0.2",
              total_buy_count: 10,
              total_sell_count: 10,
              total_buy_token_amount: "100",
              total_sell_token_amount: "100",
              total_buy_usd: "1000",
              total_sell_usd: "2000",
            },
          ],
        },
      },
    },
    walletTrades: { data: [] },
    walletTransfers: { data: [] },
    walletBalances: null,
    ohlcvByPool: {},
  });
  assert.equal(swingCheck.verdictTone, "neutral");
  assert.equal(swingCheck.copyabilityScore, null);
  assert.equal(
    swingCheck.verdictLabel,
    "Current copyability unavailable · Historical Only"
  );
  assert.equal(swingCheck.lifetime.realizedPnlUsd, 1_000_000);
});

test("verified bridged/issuer mints ($HYPE, $cbBTC, $MET) avoid false red trap verdicts while fake clones still fail", () => {
  const arbTraderRow = {
    address: "JD6rVaer11111111111111111111111111111111111",
    realized_pnl_usd: "10000000",
    unrealized_pnl_usd: "0",
    token_balance: "0",
    average_buy_price_usd: "60",
    average_sell_price_usd: "60.5",
    total_buy_count: 50000,
    total_sell_count: 60000,
    total_buy_token_amount: "100000",
    total_sell_token_amount: "120000",
    total_buy_usd: "6000000",
    total_sell_usd: "16000000",
  };
  const emptyPoolTrades = { data: [] };

  const hypeAudit = summarizeTokenAudit({
    tokenAddress: "98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g",
    tokenOverview: {
      data: {
        id: "solana_98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g",
        type: "token",
        attributes: {
          address: "98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g",
          name: "HYPE",
          symbol: "HYPE",
          price_usd: "59.78",
          market_cap_usd: "56559753",
          total_reserve_in_usd: "3000000",
        },
      },
    },
    tokenInfo: null,
    topHolders: null,
    topTraders: {
      data: {
        id: "hype",
        type: "top_trader",
        attributes: { traders: [arbTraderRow] },
      },
    },
    rpcMintCheck: { mintAuthorityPresent: true, freezeAuthorityPresent: true },
    poolTrades: emptyPoolTrades,
    searchPools: { data: [] },
  });

  assert.equal(hypeAudit.assetProfile?.assetClass, "bridged_major");
  assert.equal(hypeAudit.preBuyChecks.cloneAndLiquidity.status, "warn");
  assert.match(
    hypeAudit.preBuyChecks.cloneAndLiquidity.headline,
    /Bridge \/ Issuer-Managed Mint/
  );
  assert.equal(hypeAudit.preBuyChecks.leaderboardQuality.status, "warn");
  assert.equal(hypeAudit.preBuyChecks.humanHolding.status, "unavailable");
  assert.equal(hypeAudit.preBuyChecks.verdict.tone, "neutral");
  assert.equal(
    hypeAudit.preBuyChecks.verdict.title,
    "Bridged Asset · MM / Arb Pool"
  );

  // Security check: a fake spoofed $HYPE mint with active authorities MUST still fail RED!
  const fakeHypeAudit = summarizeTokenAudit({
    tokenAddress: "FakeHypeMint1111111111111111111111111111111",
    tokenOverview: {
      data: {
        id: "solana_FakeHypeMint1111111111111111111111111111111",
        type: "token",
        attributes: {
          address: "FakeHypeMint1111111111111111111111111111111",
          name: "HYPE",
          symbol: "HYPE",
          price_usd: "0.01",
          total_reserve_in_usd: "500000",
        },
      },
    },
    tokenInfo: null,
    topHolders: null,
    topTraders: {
      data: {
        id: "fake-hype",
        type: "top_trader",
        attributes: { traders: [arbTraderRow] },
      },
    },
    rpcMintCheck: { mintAuthorityPresent: true, freezeAuthorityPresent: true },
    poolTrades: emptyPoolTrades,
    searchPools: { data: [] },
  });

  assert.equal(fakeHypeAudit.assetProfile?.assetClass, "unclassified");
  assert.equal(fakeHypeAudit.preBuyChecks.cloneAndLiquidity.status, "fail");
  assert.equal(
    fakeHypeAudit.preBuyChecks.cloneAndLiquidity.headline,
    "Contract authority risk (mint/freeze active)"
  );
  assert.equal(fakeHypeAudit.preBuyChecks.verdict.tone, "red");
  assert.equal(
    fakeHypeAudit.preBuyChecks.verdict.title,
    "Caution · Trap Signals Flagged"
  );

  // Protocol token ($MET) with clean authorities & institutional flow (not micro-buy spam)
  const metTrades = Array.from({ length: 30 }, (_, i) => ({
    id: `m-${i}`,
    type: "trade",
    attributes: {
      kind: "buy",
      volume_in_usd: "1200",
      tx_from_address: `MMWallet${i % 3}`,
      is_anomalous: false,
      block_timestamp: "2026-12-03T10:00:00Z",
      tx_hash: `tx-${i}`,
    },
  }));
  const metAudit = summarizeTokenAudit({
    tokenAddress: "METvsvVRapdj9cFLzq4Tr43xK4tAjQfwX76z3n6mWQL",
    tokenOverview: {
      data: {
        id: "solana_METvsvVRapdj9cFLzq4Tr43xK4tAjQfwX76z3n6mWQL",
        type: "token",
        attributes: {
          address: "METvsvVRapdj9cFLzq4Tr43xK4tAjQfwX76z3n6mWQL",
          name: "Meteora",
          symbol: "MET",
          price_usd: "0.15",
          market_cap_usd: "93000000",
          total_reserve_in_usd: "3020000",
        },
      },
    },
    tokenInfo: null,
    topHolders: null,
    topTraders: {
      data: {
        id: "met",
        type: "top_trader",
        attributes: { traders: [arbTraderRow] },
      },
    },
    rpcMintCheck: { mintAuthorityPresent: false, freezeAuthorityPresent: false },
    poolTrades: { data: metTrades },
    searchPools: { data: [] },
  });

  assert.equal(metAudit.assetProfile?.assetClass, "protocol_alt");
  assert.equal(metAudit.preBuyChecks.makerBot.status, "warn");
  assert.notEqual(metAudit.preBuyChecks.verdict.tone, "red");
  assert.equal(
    metAudit.preBuyChecks.verdict.title,
    "Protocol Token · MM / Arb Leaderboard"
  );
});

test("Round 2 anti-spoof, canonical ticker clone, $PYUSD/$WIF/$POPCAT/$RAY calibration, and sub-cent pricing", () => {
  assert.equal(forensics.formatTokenPriceUsd(0.00000209), "$0.00000209");

  const humanRow = {
    address: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
    realized_pnl_usd: "100000",
    unrealized_pnl_usd: "0",
    token_balance: "0",
    average_buy_price_usd: "0.10",
    average_sell_price_usd: "0.50",
    total_buy_count: 10,
    total_sell_count: 10,
    total_buy_token_amount: "100000",
    total_sell_token_amount: "100000",
    total_buy_usd: "10000",
    total_sell_usd: "110000",
  };
  const botRow = {
    address: "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
    realized_pnl_usd: "500000",
    unrealized_pnl_usd: "0",
    token_balance: "0",
    average_buy_price_usd: "1.0",
    average_sell_price_usd: "1.01",
    total_buy_count: 2000,
    total_sell_count: 2000,
    total_buy_token_amount: "500000",
    total_sell_token_amount: "500000",
    total_buy_usd: "500000",
    total_sell_usd: "505000",
  };

  // 1) Spoofed high-LP clone with clean authorities ($1.57B LP, $147K vol) MUST fail RED and never say "this LP leads"
  const spoofCloneAudit = summarizeTokenAudit({
    tokenAddress: "HqPK7w3TYYHBjAkBN9BVZsLWzURhsE9APeCXhEko1CdT",
    tokenOverview: {
      data: {
        id: "solana_HqPK7w3TYYHBjAkBN9BVZsLWzURhsE9APeCXhEko1CdT",
        type: "token",
        attributes: {
          address: "HqPK7w3TYYHBjAkBN9BVZsLWzURhsE9APeCXhEko1CdT",
          name: "HYPE",
          symbol: "HYPE",
          price_usd: "60.0",
          volume_usd: { h24: "147329" },
          total_reserve_in_usd: "1569963933",
        },
      },
    },
    tokenInfo: null,
    topHolders: null,
    topTraders: {
      data: { id: "spoof", type: "top_trader", attributes: { traders: [humanRow] } },
    },
    rpcMintCheck: { mintAuthorityPresent: false, freezeAuthorityPresent: false },
    poolTrades: { data: [] },
    searchPools: { data: [] },
  });
  assert.equal(spoofCloneAudit.preBuyChecks.cloneAndLiquidity.status, "fail");
  assert.equal(spoofCloneAudit.preBuyChecks.cloneAndLiquidity.isLargestLiquidityPool, false);
  assert.match(
    spoofCloneAudit.preBuyChecks.cloneAndLiquidity.headline,
    /Unverified \$HYPE clone/
  );
  assert.equal(spoofCloneAudit.preBuyChecks.verdict.tone, "red");

  // 2) Self-spoofed non-canonical ticker ($USDC-ERC20, $330M LP vs $147K vol) fails RED
  const spoofOtherTickerAudit = summarizeTokenAudit({
    tokenAddress: "Htgg8GCZV3xh8UfYxAgcDQs6kWogX34xdFjB6kY4ruNV",
    tokenOverview: {
      data: {
        id: "solana_Htgg8GCZV3xh8UfYxAgcDQs6kWogX34xdFjB6kY4ruNV",
        type: "token",
        attributes: {
          address: "Htgg8GCZV3xh8UfYxAgcDQs6kWogX34xdFjB6kY4ruNV",
          name: "USDC-ERC20",
          symbol: "USDC-ERC20",
          price_usd: "1.0",
          volume_usd: { h24: "147240" },
          total_reserve_in_usd: "330010000",
        },
      },
    },
    tokenInfo: null,
    topHolders: null,
    topTraders: {
      data: { id: "spoof2", type: "top_trader", attributes: { traders: [humanRow] } },
    },
    rpcMintCheck: { mintAuthorityPresent: false, freezeAuthorityPresent: false },
    poolTrades: { data: [] },
    searchPools: { data: [] },
  });
  assert.equal(spoofOtherTickerAudit.preBuyChecks.cloneAndLiquidity.status, "fail");
  assert.match(
    spoofOtherTickerAudit.preBuyChecks.cloneAndLiquidity.headline,
    /Spoofed \/ skewed LP/
  );
  assert.equal(spoofOtherTickerAudit.preBuyChecks.verdict.tone, "red");

  // 3) $0 LP token fails RED ("No verified pool liquidity ($0)") and never claims "this LP leads"
  const zeroLpAudit = summarizeTokenAudit({
    tokenAddress: "ZeroLpMint1111111111111111111111111111111111",
    tokenOverview: {
      data: {
        id: "solana_ZeroLpMint1111111111111111111111111111111111",
        type: "token",
        attributes: {
          address: "ZeroLpMint1111111111111111111111111111111111",
          name: "Milton",
          symbol: "MILTON",
          price_usd: "0.0001",
          total_reserve_in_usd: "0",
        },
      },
    },
    tokenInfo: null,
    topHolders: null,
    topTraders: {
      data: { id: "zlp", type: "top_trader", attributes: { traders: [humanRow] } },
    },
    rpcMintCheck: { mintAuthorityPresent: false, freezeAuthorityPresent: false },
    poolTrades: { data: [] },
    searchPools: { data: [] },
  });
  assert.equal(zeroLpAudit.preBuyChecks.cloneAndLiquidity.status, "fail");
  assert.equal(zeroLpAudit.preBuyChecks.cloneAndLiquidity.isLargestLiquidityPool, false);
  assert.match(
    zeroLpAudit.preBuyChecks.cloneAndLiquidity.headline,
    /No verified pool liquidity \(\$0\)/
  );

  // 4) $PYUSD with 65% sub-$15 swaps stays neutral (NOT red)
  const pyusdTrades = Array.from({ length: 40 }, (_, i) => ({
    id: `p-${i}`,
    type: "trade",
    attributes: {
      kind: "buy",
      volume_in_usd: i < 26 ? "1.38" : "500",
      tx_from_address: `StableUser${i % 15}`,
      is_anomalous: false,
      block_timestamp: "2026-12-03T10:00:00Z",
      tx_hash: `ptx-${i}`,
    },
  }));
  const pyusdAudit = summarizeTokenAudit({
    tokenAddress: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
    tokenOverview: {
      data: {
        id: "solana_2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
        type: "token",
        attributes: {
          address: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
          name: "PayPal USD",
          symbol: "PYUSD",
          price_usd: "1.0",
          total_reserve_in_usd: "29823911",
        },
      },
    },
    tokenInfo: null,
    topHolders: null,
    topTraders: {
      data: { id: "pyusd", type: "top_trader", attributes: { traders: [botRow] } },
    },
    rpcMintCheck: { mintAuthorityPresent: true, freezeAuthorityPresent: true },
    poolTrades: { data: pyusdTrades },
    searchPools: { data: [] },
  });
  assert.equal(pyusdAudit.preBuyChecks.makerBot.status, "warn");
  assert.equal(pyusdAudit.preBuyChecks.verdict.tone, "neutral");

  // 5) $WIF 49 buys / 7 wallets, median ~$61, 6% <$15 -> makerBot warns instead of red fail
  const wifTrades = Array.from({ length: 49 }, (_, i) => ({
    id: `w-${i}`,
    type: "trade",
    attributes: {
      kind: "buy",
      volume_in_usd: i < 3 ? "5" : "61.21",
      tx_from_address: `ArbBuyer${i % 7}`,
      is_anomalous: false,
      block_timestamp: "2026-12-03T10:00:00Z",
      tx_hash: `wtx-${i}`,
    },
  }));
  const wifAudit = summarizeTokenAudit({
    tokenAddress: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    tokenOverview: {
      data: {
        id: "solana_EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
        type: "token",
        attributes: {
          address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
          name: "dogwifhat",
          symbol: "WIF",
          price_usd: "1.2",
          market_cap_usd: "137000000",
          total_reserve_in_usd: "4004497",
        },
      },
    },
    tokenInfo: {
      data: {
        id: "w-info",
        type: "token_info",
        attributes: {
          gt_score: 84,
          gt_verified: true,
          mint_authority: "no",
          freeze_authority: "no",
        },
      },
    },
    topHolders: null,
    topTraders: {
      data: { id: "wif", type: "top_trader", attributes: { traders: [humanRow] } },
    },
    poolTrades: { data: wifTrades },
    searchPools: { data: [] },
  });
  assert.equal(wifAudit.preBuyChecks.makerBot.status, "warn");
  assert.notEqual(wifAudit.preBuyChecks.verdict.tone, "red");

  // 6) $POPCAT clean GT-verified deep-LP coin with 0/20 retail gets amber (skip copy-trading) instead of red trap
  const popcatAudit = summarizeTokenAudit({
    tokenAddress: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
    tokenOverview: {
      data: {
        id: "solana_7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
        type: "token",
        attributes: {
          address: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
          name: "Popcat",
          symbol: "POPCAT",
          price_usd: "0.28",
          market_cap_usd: "27826124",
          total_reserve_in_usd: "4280747",
        },
      },
    },
    tokenInfo: {
      data: {
        id: "pop-info",
        type: "token_info",
        attributes: {
          gt_score: 52.6,
          gt_verified: true,
          mint_authority: "no",
          freeze_authority: "no",
        },
      },
    },
    topHolders: null,
    topTraders: {
      data: { id: "pop", type: "top_trader", attributes: { traders: [botRow] } },
    },
    poolTrades: { data: [] },
    searchPools: { data: [] },
  });
  assert.equal(popcatAudit.preBuyChecks.leaderboardQuality.status, "warn");
  assert.equal(popcatAudit.preBuyChecks.verdict.tone, "amber");

  // 7) $RAY with 0 traders (pre-Sep 2023) reports Top-20 Unavailable instead of fabricating MM/arb leaderboard claims
  const rayAudit = summarizeTokenAudit({
    tokenAddress: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
    tokenOverview: {
      data: {
        id: "solana_4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
        type: "token",
        attributes: {
          address: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
          name: "Raydium",
          symbol: "RAY",
          price_usd: "2.5",
          total_reserve_in_usd: "5000000",
        },
      },
    },
    tokenInfo: null,
    topHolders: null,
    topTraders: null,
    rpcMintCheck: { mintAuthorityPresent: false, freezeAuthorityPresent: false },
    poolTrades: { data: [] },
    searchPools: { data: [] },
  });
  assert.equal(
    rayAudit.preBuyChecks.verdict.title,
    "Protocol Token · Top-20 Unavailable"
  );
  assert.match(
    rayAudit.preBuyChecks.verdict.summary,
    /Top Traders is unavailable/
  );
});

test("selectPrimaryOhlcvWindows deduplicates multi-hop TX legs, splits >15h gaps, mergeOhlcvPoolData & summarizeUniqueTradeReplays work accurately", () => {
  const solMint = "So11111111111111111111111111111111111111112";
  const tokenA = "TokenA11111111111111111111111111111111111111";
  const tokenB = "TokenB11111111111111111111111111111111111111";
  const tRecent = 1796255400;
  const tOld = tRecent - 24 * 3600;

  const makeTrade = (id, txHash, pool, kind, toMint, vol, tsSec) => ({
    id,
    type: "trade",
    attributes: {
      pool_address: pool,
      pool_dex: "meteora",
      block_number: 100,
      block_timestamp: new Date(tsSec * 1000).toISOString(),
      tx_hash: txHash,
      tx_from_address: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
      kind,
      from_token_address: kind === "buy" ? solMint : toMint,
      to_token_address: kind === "buy" ? toMint : solMint,
      from_token_amount: "1",
      to_token_amount: "100",
      price_from_in_usd: "100",
      price_to_in_usd: "0.10",
      volume_in_usd: String(vol),
      is_anomalous: false,
    },
  });

  const rawTrades = [
    // TX 1: 4 multi-hop legs sharing tx_1 (leg 2 is benchmark SOL; leg 3 non-benchmark largest $450 wins!)
    makeTrade("1a", "tx_1", "PoolBenchA", "buy", solMint, 900, tRecent),
    makeTrade("1b", "tx_1", "PoolTokSmall", "buy", tokenA, 120, tRecent),
    makeTrade("1c", "tx_1", "PoolTokWin", "buy", tokenA, 450, tRecent),
    makeTrade("1d", "tx_1", "PoolBenchB", "buy", solMint, 500, tRecent),
    // TX 2 & TX 3 on PoolTokWin (1 same cluster, 1 >15h older -> split into 2nd window!)
    makeTrade("2", "tx_2", "PoolTokWin", "buy", tokenA, 200, tRecent - 1800),
    makeTrade("3", "tx_3", "PoolTokWin", "buy", tokenA, 250, tOld),
    // TX 4 & TX 5 on distinct pools
    makeTrade("4", "tx_4", "PoolX", "buy", tokenB, 300, tRecent - 3600),
    makeTrade("5", "tx_5", "PoolY", "buy", tokenB, 150, tRecent - 7200),
  ];

  const windows = selectPrimaryOhlcvWindows(rawTrades, 8);
  assert.equal(windows.some((w) => w.poolAddress === "PoolBenchA"), false);
  assert.equal(windows.some((w) => w.poolAddress === "PoolBenchB"), false);
  assert.equal(windows.some((w) => w.poolAddress === "PoolTokSmall"), false);
  const poolWinClusters = windows.filter((w) => w.poolAddress === "PoolTokWin");
  assert.equal(poolWinClusters.length, 2);
  assert.equal(windows[0].poolAddress, "PoolTokWin");
  assert.equal(windows[0].txCount, 2);
  assert.equal(windows.some((w) => w.poolAddress === "PoolX"), true);
  assert.equal(windows.some((w) => w.poolAddress === "PoolY"), true);

  const merged = mergeOhlcvPoolData(
    {
      candles: [
        [tRecent, 0.1, 0.11, 0.09, 0.1, 100],
        [tRecent - 60, 0.1, 0.1, 0.09, 0.1, 100],
      ],
      baseAddress: tokenA,
      baseSymbol: "TOKA",
    },
    {
      candles: [
        [tRecent, 0.1, 0.12, 0.09, 0.1, 120],
        [tOld, 0.08, 0.09, 0.08, 0.085, 80],
      ],
      baseAddress: tokenA,
      baseSymbol: "TOKA",
    }
  );
  assert.equal(merged.candles.length, 3);
  assert.ok(merged.candles[0][0] > merged.candles[1][0]);
  assert.ok(merged.candles[1][0] > merged.candles[2][0]);

  const summary = summarizeUniqueTradeReplays(
    [
      {
        id: "r1a",
        txHash: "tx_m1",
        timestamp: "2026-12-03T10:00:00Z",
        kind: "buy",
        tokenAddress: solMint,
        tokenSymbol: "SOL",
        poolAddress: "PoolBenchA",
        poolDex: "orca",
        volumeUsd: 800,
        walletPriceUsd: 100,
        matchMode: "ohlcv_1m",
        delayedPriceBySec: { 10: 100.2, 30: 100.3, 60: 100.5, 180: 101 },
        dragBpsBySec: { 10: 20, 30: 30, 60: 50, 180: 100 },
      },
      {
        id: "r1b",
        txHash: "tx_m1",
        timestamp: "2026-12-03T10:00:00Z",
        kind: "buy",
        tokenAddress: tokenA,
        tokenSymbol: "ALPHA",
        poolAddress: "PoolTokWin",
        poolDex: "meteora",
        volumeUsd: 800,
        walletPriceUsd: 0.1,
        matchMode: "ohlcv_1m",
        delayedPriceBySec: { 10: 0.1005, 30: 0.1012, 60: 0.102, 180: 0.104 },
        dragBpsBySec: { 10: 50, 30: 120, 60: 200, 180: 400 },
      },
      {
        id: "r2",
        txHash: "tx_m2",
        timestamp: "2026-12-03T09:50:00Z",
        kind: "buy",
        tokenAddress: tokenB,
        tokenSymbol: "BETA",
        poolAddress: "PoolX",
        poolDex: "raydium",
        volumeUsd: 400,
        walletPriceUsd: 0.2,
        matchMode: "ohlcv_1m",
        delayedPriceBySec: { 10: 0.2004, 30: 0.2008, 60: 0.201, 180: 0.202 },
        dragBpsBySec: { 10: 20, 30: 40, 60: 50, 180: 100 },
      },
      {
        id: "r3",
        txHash: "tx_m3",
        timestamp: "2026-12-03T09:40:00Z",
        kind: "buy",
        tokenAddress: tokenB,
        tokenSymbol: "GAMMA",
        poolAddress: "PoolY",
        poolDex: "pumpswap",
        volumeUsd: 300,
        walletPriceUsd: 0.5,
        matchMode: "ohlcv_1m",
        delayedPriceBySec: { 10: 0.505, 30: 0.52, 60: 0.53, 180: 0.55 },
        dragBpsBySec: { 10: 100, 30: 400, 60: 600, 180: 1000 },
      },
    ],
    30
  );
  assert.equal(summary.uniqueReplays.length, 3);
  assert.equal(summary.uniqueReplays[0].tokenSymbol, "ALPHA");
  assert.equal(summary.measuredCount, 3);
  assert.deepEqual(summary.best, { dragBps: 40, tokenSymbol: "BETA" });
  assert.equal(summary.medianDragBps, 120);
  assert.deepEqual(summary.worst, { dragBps: 400, tokenSymbol: "GAMMA" });
});

test("parseCompareAddressesParam & rankComparedWallets behave fail-closed and dynamically rank by delay", () => {
  assert.deepEqual(parseCompareAddressesParam(null), []);
  assert.deepEqual(parseCompareAddressesParam("  "), []);
  assert.deepEqual(
    parseCompareAddressesParam(" AEtL, GZet , AEtL, AgmL , FourthWallet "),
    ["AEtL", "GZet", "AgmL"]
  );

  const makeMockWalletAudit = ({
    walletAddress,
    copyabilityScore,
    verdictTone,
    verdictLabel,
    knownOperator = null,
    dragBySec = { 10: 120, 30: 250, 60: 310, 180: 420 },
    exTop1PnlUsd = 300_000,
    realizedPnlUsd = 800_000,
  }) => ({
    walletAddress,
    fetchedAt: "2026-12-04T00:00:00.000Z",
    copyabilityScore,
    verdictLabel,
    verdictTone,
    knownOperator,
    coverage: {
      pnl: "ok",
      trades: "ok",
      transfers: "ok",
      balances: "ok",
      ohlcvRequested: 4,
      ohlcvUsablePools: 4,
      ohlcvErroredPools: 0,
      ohlcvSkippedBudget: false,
      pricedTradeCount: 5,
      ohlcvMatchedTradeCount: 5,
      degraded: verdictTone === "neutral",
      missingSources: [],
    },
    flags: [],
    scoreBreakdown: [],
    exTop1: {
      topTokenSymbol: "STONK",
      topTokenAddress: "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
      topTokenPnlUsd: 500_000,
      topTokenSharePct: 50,
      realizedPnlExTop1Usd: exTop1PnlUsd,
      isOneHitWonder: false,
      profitableTokenCount: 5,
    },
    cadence: {
      uniqueTxCount: 5,
      spanHours: 10,
      spanSeconds: 36_000,
      estimatedTradesPerDay: 12,
      totalLifetimeSwaps: 150,
      hasBurst: false,
    },
    preCopyChecks: {
      humanVsBot: { status: "pass", headline: "Human", detail: "Human" },
      skillVsOneHit: { status: "pass", headline: "Diversified", detail: "Diversified" },
      cadenceAndFunding: { status: "pass", headline: "Clean", detail: "Clean" },
      measuredDelay: { status: "pass", headline: "Measured", detail: "Measured" },
    },
    lifetime: {
      realizedPnlUsd,
      unrealizedPnlUsd: 10_000,
      totalTokens: 20,
      winRatePct: 65,
      closedTokenCount: 15,
      topWinners: [],
      topLosers: [],
    },
    portfolio: {
      totalValueUsd: 50_000,
      totalHoldings: 3,
      unpricedLookalikeCount: 0,
      thinLiquidityCount: 0,
      topHoldings: [],
    },
    transfers: {
      recentInboundCount: 0,
      recentOutboundCount: 0,
      inboundFundedSymbols: [],
    },
    latencyPresets: [10, 30, 60, 180].map((sec) => {
      const bps = dragBySec[sec];
      return {
        delaySec: sec,
        label: sec === 180 ? "+3m" : `+${sec}s`,
        avgDragBps: bps,
        dragPct: bps !== null ? bps / 100 : null,
        estimatedCostPer1000Usd: bps !== null ? (1000 * bps) / 10_000 : null,
        ohlcvMatchedCount: bps !== null ? 5 : 0,
        modeledCount: bps !== null ? 5 : 0,
      };
    }),
    recentTradesCount: 5,
    uniqueRecentTxCount: 5,
    uniqueMeasuredTxCount: 5,
    ohlcvMatchedTrades: 5,
    unmeasuredTrades: 0,
    modeledTrades: 5,
    replays: [],
  });

  const greenTop10 = makeMockWalletAudit({
    walletAddress: "AEtL29wgARtujVynpgoDtUMLvM7NmZ6WALcjD2NjU8Dk",
    copyabilityScore: 90,
    verdictTone: "green",
    verdictLabel: "Copyable Cadence",
    dragBySec: { 10: 100, 30: 254, 60: 300, 180: 380 },
  });
  const amberHighFriction = makeMockWalletAudit({
    walletAddress: "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
    copyabilityScore: 65,
    verdictTone: "amber",
    verdictLabel: "High Latency Friction",
    dragBySec: { 10: 150, 30: 348, 60: 410, 180: 520 },
  });
  const redRelayer = makeMockWalletAudit({
    walletAddress: "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
    copyabilityScore: 12,
    verdictTone: "red",
    verdictLabel: "Do Not Copy · App Relayer",
    knownOperator: {
      label: "FOMO App Relayer Co-Signer",
      kind: "app_relayer",
      canUnmaskRelayer: true,
    },
    dragBySec: { 10: 40, 30: 60, 60: 80, 180: 100 },
  });
  const neutralNoData = makeMockWalletAudit({
    walletAddress: "NeutralNoData11111111111111111111111111111",
    copyabilityScore: null,
    verdictTone: "neutral",
    verdictLabel: "Insufficient Data",
    dragBySec: { 10: null, 30: null, 60: null, 180: null },
  });

  // 1) Green beats Amber & Red Relayer even though Relayer has artificially tiny drag
  const showdown = rankComparedWallets(
    [amberHighFriction, redRelayer, greenTop10],
    30
  );
  assert.equal(showdown.winnerAddress, greenTop10.walletAddress);
  assert.deepEqual(
    showdown.entries.map((e) => e.walletAddress),
    [
      greenTop10.walletAddress,
      amberHighFriction.walletAddress,
      redRelayer.walletAddress,
    ]
  );
  assert.equal(showdown.entries[0].rank, 1);
  assert.equal(showdown.entries[2].eligibleWinner, false);
  assert.match(showdown.entries[2].disqualifyReason ?? "", /relayer/i);

  // 2) Fail-closed: only Red Relayer + Insufficient Data -> NO winner
  const noWinner = rankComparedWallets([redRelayer, neutralNoData], 30);
  assert.equal(noWinner.winnerAddress, null);
  assert.match(noWinner.winnerReason, /No clean copyable winner/i);

  // 3) Tie-breaker & delay curve crossover: same score -> lowest drag at requested delaySec wins
  const fastAt10 = makeMockWalletAudit({
    walletAddress: "WalletFast10s111111111111111111111111111111",
    copyabilityScore: 82,
    verdictTone: "green",
    verdictLabel: "Copyable Cadence",
    dragBySec: { 10: 80, 30: 210, 60: 250, 180: 500 },
    exTop1PnlUsd: 100_000,
  });
  const stableAt180 = makeMockWalletAudit({
    walletAddress: "WalletStable3m11111111111111111111111111111",
    copyabilityScore: 82,
    verdictTone: "green",
    verdictLabel: "Copyable Cadence",
    dragBySec: { 10: 140, 30: 210, 60: 220, 180: 240 },
    exTop1PnlUsd: 250_000,
  });
  assert.equal(
    rankComparedWallets([stableAt180, fastAt10], 10).winnerAddress,
    fastAt10.walletAddress
  );
  // Same score AND same drag at +30s -> higher exTop1PnlUsd wins
  assert.equal(
    rankComparedWallets([fastAt10, stableAt180], 30).winnerAddress,
    stableAt180.walletAddress
  );
  // At +180s -> lower drag wins
  assert.equal(
    rankComparedWallets([fastAt10, stableAt180], 180).winnerAddress,
    stableAt180.walletAddress
  );

  // 4) Degraded partial-coverage wallet (even scored 69 amber) MUST NOT beat fully verified 65 amber wallet
  const degraded69 = makeMockWalletAudit({
    walletAddress: "DegradedPartial11111111111111111111111111111",
    copyabilityScore: 69,
    verdictTone: "amber",
    verdictLabel: "Partial Coverage · Verify Manually",
    dragBySec: { 10: 50, 30: 80, 60: 100, 180: 120 },
  });
  degraded69.coverage.degraded = true;
  degraded69.coverage.missingSources = ["1m OHLCV Fill Coverage (1/9 unique txs)"];

  const degradedCheck = rankComparedWallets([degraded69, amberHighFriction], 30);
  assert.equal(degradedCheck.winnerAddress, amberHighFriction.walletAddress);
  const degradedEntry = degradedCheck.entries.find(
    (e) => e.walletAddress === degraded69.walletAddress
  );
  assert.equal(degradedEntry?.eligibleWinner, false);
  assert.match(degradedEntry?.disqualifyReason ?? "", /Incomplete coverage/i);
});

test("May P1: anomalous trades are stripped before slicing 20 rows and 0-matched swaps stay degraded", () => {
  const wallet = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const pool = "PoolValid1111111111111111111111111111111111";
  const tokenMint = "TokValid11111111111111111111111111111111111";
  const solMint = "So11111111111111111111111111111111111111112";
  const t0 = 1796255400;

  const anomalousTrades = Array.from({ length: 20 }, (_, idx) => ({
    id: `anom-${idx}`,
    type: "trade",
    attributes: {
      pool_address: pool,
      pool_dex: "meteora",
      block_number: 100 + idx,
      block_timestamp: new Date((t0 + idx) * 1000).toISOString(),
      tx_hash: `anom_tx_${idx}`,
      tx_from_address: wallet,
      kind: "buy",
      from_token_address: solMint,
      to_token_address: tokenMint,
      from_token_amount: "1",
      to_token_amount: "100",
      price_from_in_usd: "100",
      price_to_in_usd: "0.10",
      volume_in_usd: "100",
      is_anomalous: true,
    },
  }));

  const validSwap = {
    id: "valid-after-20",
    type: "trade",
    attributes: {
      pool_address: pool,
      pool_dex: "meteora",
      block_number: 121,
      block_timestamp: new Date((t0 + 60) * 1000).toISOString(),
      tx_hash: "valid_tx_after_20_anomalous",
      tx_from_address: wallet,
      kind: "buy",
      from_token_address: solMint,
      to_token_address: tokenMint,
      from_token_amount: "1",
      to_token_amount: "100",
      price_from_in_usd: "100",
      price_to_in_usd: "0.10",
      volume_in_usd: "100",
      is_anomalous: false,
    },
  };

  const raw = [...anomalousTrades, validSwap];
  const windows = selectPrimaryOhlcvWindows(raw, 8);
  assert.equal(windows.length, 1);
  assert.equal(windows[0].poolAddress, pool);

  const audit = simulateWalletCopyLatency({
    walletAddress: wallet,
    walletPnl: {
      data: {
        id: wallet,
        type: "wallet_pnl",
        attributes: {
          wallet_address: wallet,
          total_realized_pnl_usd: "25000",
          total_unrealized_pnl_usd: "0",
          total_tokens: 2,
          networks: [],
          token_stats: [],
        },
      },
    },
    walletTrades: { data: raw },
    walletTransfers: { data: [] },
    walletBalances: {
      data: {
        id: wallet,
        type: "wallet_balance",
        attributes: { wallet_address: wallet, total_value_usd: "0", total_holdings: 0, balances: [] },
      },
    },
    ohlcvByPool: {},
    sourceStatus: {
      pnl: "ok",
      trades: "ok",
      transfers: "ok",
      balances: "ok",
      ohlcvRequested: 0,
      ohlcvErroredPools: 0,
    },
  });

  assert.equal(audit.uniqueRecentTxCount, 1);
  assert.equal(audit.uniqueMeasuredTxCount, 0);
  assert.equal(audit.coverage.degraded, true);
  assert.notEqual(audit.verdictTone, "green");
  assert.ok(audit.copyabilityScore !== null && audit.copyabilityScore <= 69);
});

test("May P2 & August B3/B4/B5/B7: missing +1m/+3m candles stay null, NIO bot is unified, median & 1-token sample warning trigger", () => {
  const wallet = "HumanTest1111111111111111111111111111111111";
  const pool = "PoolP2Test111111111111111111111111111111111";
  const tokenMint = "TokP2Test1111111111111111111111111111111111";
  const solMint = "So11111111111111111111111111111111111111112";
  const t0 = 1796255400;

  // August B3: NIO bot 2NVzrXBB... must be rejected by live classifyTopTrader too
  const nioBot = classifyTopTrader(
    {
      address: "2NVzrXBBLYeSYdSqvDR71KkMBAtkArp1cMbVBj7FjJ85",
      realized_pnl_usd: "150000",
      unrealized_pnl_usd: "0",
      token_balance: "0",
      average_buy_price_usd: "0.01",
      average_sell_price_usd: "0.02",
      total_buy_count: 15,
      total_sell_count: 12,
      total_buy_token_amount: "100000",
      total_sell_token_amount: "100000",
      total_buy_usd: "1000",
      total_sell_usd: "2000",
    },
    0.02,
    1
  );
  assert.equal(nioBot.category, "HFT_BOT");
  assert.equal(nioBot.label, "Automated Bot");
  assert.equal(nioBot.copyable, false);

  // May P2 + August B7: 7 swaps in 24 minutes on 1 token, with only trade-minute c0 candles (no c+1m/c+3m)
  const trades = Array.from({ length: 7 }, (_, i) => ({
    id: `small-${i}`,
    type: "trade",
    attributes: {
      pool_address: pool,
      pool_dex: "meteora",
      block_number: 200 + i,
      block_timestamp: new Date((t0 + i * 240 + 5) * 1000).toISOString(),
      tx_hash: `small_tx_${i}`,
      tx_from_address: wallet,
      kind: "buy",
      from_token_address: solMint,
      to_token_address: tokenMint,
      from_token_amount: "1",
      to_token_amount: "100",
      price_from_in_usd: "100",
      price_to_in_usd: "0.10",
      volume_in_usd: "200",
      is_anomalous: false,
    },
  }));
  const candlesOnlyC0 = trades.map((_, i) => [
    t0 + i * 240,
    0.099,
    0.101,
    0.098,
    0.1005,
    5000,
  ]);

  const audit = simulateWalletCopyLatency({
    walletAddress: wallet,
    walletPnl: {
      data: {
        id: wallet,
        type: "wallet_pnl",
        attributes: {
          wallet_address: wallet,
          total_realized_pnl_usd: "45000",
          total_unrealized_pnl_usd: "0",
          total_tokens: 3,
          networks: [],
          token_stats: [
            {
              network: "solana",
              address: tokenMint,
              name: "TOK",
              symbol: "TOK",
              decimals: 6,
              realized_pnl_usd: "25000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "0.10",
              average_sell_price_usd: "0.15",
              total_buy_count: 7,
              total_sell_count: 2,
              total_buy_token_amount: "700",
              total_sell_token_amount: "700",
              total_buy_usd: "70",
              total_sell_usd: "105",
            },
            {
              network: "solana",
              address: "TokOther11111111111111111111111111111111111",
              name: "OTH",
              symbol: "OTH",
              decimals: 6,
              realized_pnl_usd: "20000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "0.20",
              average_sell_price_usd: "0.40",
              total_buy_count: 4,
              total_sell_count: 3,
              total_buy_token_amount: "500",
              total_sell_token_amount: "500",
              total_buy_usd: "100",
              total_sell_usd: "200",
            },
          ],
        },
      },
    },
    walletTrades: { data: trades },
    walletTransfers: { data: [] },
    walletBalances: {
      data: {
        id: wallet,
        type: "wallet_balance",
        attributes: { wallet_address: wallet, total_value_usd: "0", total_holdings: 0, balances: [] },
      },
    },
    ohlcvByPool: {
      [pool]: {
        baseAddress: tokenMint,
        baseSymbol: "TOK",
        candles: candlesOnlyC0,
      },
    },
  });

  assert.equal(audit.cadence.buyTxCount, 7);
  assert.equal(audit.cadence.sellTxCount, 0);
  assert.equal(audit.cadence.distinctTokenCount, 1);
  assert.equal(audit.cadence.isSmallRecentSample, true);
  assert.equal(audit.cadence.estimatedTradesPerDay, null);
  assert.equal(audit.preCopyChecks.humanVsBot.status, "warn");
  assert.equal(audit.preCopyChecks.cadenceAndFunding.status, "warn");
  assert.equal(audit.verdictTone, "amber");
  assert.equal(audit.verdictLabel, "Narrow Sample · Verify Before Copying");
  assert.ok(audit.copyabilityScore !== null && audit.copyabilityScore <= 68);
  assert.equal(audit.replays[0].candleResolutionBySec?.[10], "carry_forward");
  assert.equal(audit.replays[0].candleResolutionBySec?.[60], "missing");
  assert.equal(audit.replays[0].candleResolutionBySec?.[180], "missing");
  assert.equal(audit.replays[0].dragBpsBySec[60], null);
  assert.equal(audit.replays[0].dragBpsBySec[180], null);

  const p180Rank = rankComparedWallets([audit], 180);
  assert.equal(p180Rank.winnerAddress, null);
  assert.match(p180Rank.entries[0].disqualifyReason ?? "", /No 1m candle data at \+3m/);

  // August B4 + B5: median drag resists 1 outlier and switches Compare winner cleanly at +3m
  const makeMedianWallet = (addr, dragsByTx) => ({
    ...audit,
    cadence: {
      ...audit.cadence,
      distinctTokenCount: 3,
      isSmallRecentSample: false,
    },
    walletAddress: addr,
    copyabilityScore: 80,
    verdictTone: "green",
    verdictLabel: "Copyable Cadence",
    latencyPresets: [10, 30, 60, 180].map((sec) => {
      const vals = dragsByTx.map((row) => row[sec]).sort((a, b) => a - b);
      const mid = Math.floor(vals.length / 2);
      const median = vals.length % 2 === 1 ? vals[mid] : Math.round((vals[mid - 1] + vals[mid]) / 2);
      const mean = Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
      return {
        delaySec: sec,
        label: sec === 180 ? "+3m" : `+${sec}s`,
        avgDragBps: mean,
        medianDragBps: median,
        medianDragPct: median / 100,
        dragPct: median / 100,
        estimatedCostPer1000Usd: Math.round((1000 * median) / 10_000),
        ohlcvMatchedCount: vals.length,
        modeledCount: vals.length,
      };
    }),
  });

  // Wallet LowMedian has 1 huge 1500bps tail hit (high mean) but 41bps median at +30s & 500bps at +3m
  const walletLowMedianAt30 = makeMedianWallet("LowMedian30s11111111111111111111111111111111", [
    { 10: 35, 30: 40, 60: 200, 180: 450 },
    { 10: 35, 30: 41, 60: 210, 180: 500 },
    { 10: 500, 30: 1500, 60: 1500, 180: 1500 },
  ]);
  // Wallet Steady has 120bps median everywhere (including +3m)
  const walletSteadyAt3m = makeMedianWallet("SteadyAt3m111111111111111111111111111111111", [
    { 10: 90, 30: 120, 60: 120, 180: 120 },
    { 10: 90, 30: 120, 60: 120, 180: 120 },
    { 10: 95, 30: 125, 60: 125, 180: 125 },
  ]);

  const cmp30 = rankComparedWallets([walletSteadyAt3m, walletLowMedianAt30], 30);
  assert.equal(cmp30.winnerAddress, walletLowMedianAt30.walletAddress);
  assert.equal(cmp30.entries[0].selectedDelayDragBps, 41);

  const cmp180 = rankComparedWallets([walletLowMedianAt30, walletSteadyAt3m], 180);
  assert.equal(cmp180.winnerAddress, walletSteadyAt3m.walletAddress);

  // May TKT-00877 P1 #1: lone valid audit (< 2 wallets) MUST NEVER receive winnerAddress
  const singleWalletRank = rankComparedWallets([walletSteadyAt3m], 30);
  assert.equal(singleWalletRank.winnerAddress, null);
  assert.match(singleWalletRank.winnerReason, /at least 1 more valid Solana wallet/i);

  // May TKT-00877 P1 #2: wallet whose delayAdjustedScore drops < 45 at +3m MUST NOT win
  const score55At30FallsUnder45At3m = makeMedianWallet("DropsBelow45At3m1111111111111111111111111111", [
    { 10: 150, 30: 260, 60: 320, 180: 410 },
    { 10: 150, 30: 260, 60: 320, 180: 410 },
    { 10: 150, 30: 260, 60: 320, 180: 410 },
  ]);
  score55At30FallsUnder45At3m.copyabilityScore = 55;
  score55At30FallsUnder45At3m.verdictTone = "amber";
  score55At30FallsUnder45At3m.verdictLabel = "High Latency Friction";

  const redRelayerForDelayTest = makeMedianWallet("RedRelayerDelay111111111111111111111111111111", [
    { 10: 35, 30: 45, 60: 55, 180: 65 },
  ]);
  redRelayerForDelayTest.copyabilityScore = 12;
  redRelayerForDelayTest.verdictTone = "red";
  redRelayerForDelayTest.knownOperator = {
    label: "FOMO App Relayer Co-Signer",
    kind: "app_relayer",
    canUnmaskRelayer: true,
  };

  // Valid at +30s (55 >= 45 beats disqualified relayer), but UNCOPYABLE at +3m (55 - 22 = 33 < 45)
  assert.equal(
    rankComparedWallets([score55At30FallsUnder45At3m, redRelayerForDelayTest], 30).winnerAddress,
    score55At30FallsUnder45At3m.walletAddress
  );
  const rank180Disqualified = rankComparedWallets(
    [score55At30FallsUnder45At3m, redRelayerForDelayTest],
    180
  );
  assert.equal(rank180Disqualified.winnerAddress, null);
  const entryA = rank180Disqualified.entries.find(
    (e) => e.walletAddress === score55At30FallsUnder45At3m.walletAddress
  );
  assert.equal(entryA?.delayAdjustedScore, 33);
  assert.equal(entryA?.eligibleWinner, false);
  assert.match(entryA?.disqualifyReason ?? "", /Uncopyable at \+3m/i);
});

test("August TKT-00880 Finding 1: narrow-sample cap catches <5 txs and 1-token <6h windows while allowing diversified green wallets", () => {
  const wallet = "NarrowRegress1111111111111111111111111111111";
  const solMint = "So11111111111111111111111111111111111111112";
  const baseMs = Date.UTC(2026, 11, 3, 12, 0, 0);

  const runScenario = ({ txCount, spanSec, tokenCount }) => {
    const tokens = Array.from({ length: tokenCount }, (_, idx) => ({
      mint: `TokMint${idx}111111111111111111111111111111111111`.slice(0, 44),
      pool: `PoolAddr${idx}11111111111111111111111111111111111`.slice(0, 44),
      sym: `TOK${idx + 1}`,
    }));

    const trades = Array.from({ length: txCount }, (_, idx) => {
      const tok = tokens[idx % tokens.length];
      const offsetSec =
        txCount <= 1 ? 0 : Math.round((spanSec * idx) / (txCount - 1));
      const tsIso = new Date(baseMs - offsetSec * 1_000).toISOString();
      const isSell = idx % 2 === 1;
      return {
        id: `tr-${idx}`,
        type: "trade",
        attributes: {
          pool_address: tok.pool,
          pool_dex: "meteora",
          block_number: 500 - idx,
          block_timestamp: tsIso,
          tx_hash: `tx_narrow_${txCount}_${spanSec}_${idx}`,
          tx_from_address: wallet,
          kind: isSell ? "sell" : "buy",
          from_token_address: isSell ? tok.mint : solMint,
          to_token_address: isSell ? solMint : tok.mint,
          from_token_amount: isSell ? "100" : "1",
          to_token_amount: isSell ? "1" : "100",
          price_from_in_usd: isSell ? "0.10" : "100",
          price_to_in_usd: isSell ? "100" : "0.10",
          volume_in_usd: "100",
          is_anomalous: false,
        },
      };
    });

    const ohlcvByPool = {};
    for (const tok of tokens) {
      const candles = [];
      const tokTrades = trades.filter((t) => t.attributes.pool_address === tok.pool);
      for (const tr of tokTrades) {
        const sec = Math.floor(Date.parse(tr.attributes.block_timestamp) / 1_000);
        const min0 = Math.floor(sec / 60) * 60;
        for (let m = 0; m <= 4; m += 1) {
          candles.push([min0 + m * 60, 0.1, 0.1003, 0.0999, 0.1001, 5000]);
        }
      }
      ohlcvByPool[tok.pool] = {
        baseAddress: tok.mint,
        baseSymbol: tok.sym,
        candles,
      };
    }

    return simulateWalletCopyLatency({
      walletAddress: wallet,
      walletPnl: {
        data: {
          id: wallet,
          type: "wallet_pnl",
          attributes: {
            wallet_address: wallet,
            total_realized_pnl_usd: "55000",
            total_unrealized_pnl_usd: "0",
            total_tokens: 2,
            networks: [{ network: "solana", realized_pnl_usd: "55000", unrealized_pnl_usd: "0", tokens: 2 }],
            token_stats: [
              {
                network: "solana",
                address: tokens[0].mint,
                name: tokens[0].sym,
                symbol: tokens[0].sym,
                decimals: 6,
                realized_pnl_usd: "30000",
                unrealized_pnl_usd: "0",
                average_buy_price_usd: "0.10",
                average_sell_price_usd: "0.20",
                total_buy_count: 5,
                total_sell_count: 3,
                total_buy_token_amount: "1000",
                total_sell_token_amount: "1000",
                total_buy_usd: "100",
                total_sell_usd: "200",
              },
              {
                network: "solana",
                address: "OtherWinner111111111111111111111111111111111",
                name: "WIN2",
                symbol: "WIN2",
                decimals: 6,
                realized_pnl_usd: "25000",
                unrealized_pnl_usd: "0",
                average_buy_price_usd: "0.20",
                average_sell_price_usd: "0.40",
                total_buy_count: 4,
                total_sell_count: 2,
                total_buy_token_amount: "500",
                total_sell_token_amount: "500",
                total_buy_usd: "100",
                total_sell_usd: "200",
              },
            ],
          },
        },
      },
      walletTrades: { data: trades },
      walletTransfers: { data: [] },
      walletBalances: {
        data: {
          id: wallet,
          type: "wallet_balance",
          attributes: { wallet_address: wallet, total_value_usd: "0", total_holdings: 0, balances: [] },
        },
      },
      ohlcvByPool,
    });
  };

  for (const cfg of [
    { txCount: 4, spanSec: 6 * 60, tokenCount: 1 },
    { txCount: 3, spanSec: 2 * 60, tokenCount: 1 },
    { txCount: 2, spanSec: 5 * 60, tokenCount: 1 },
    { txCount: 7, spanSec: 90 * 60, tokenCount: 1 },
  ]) {
    const res = runScenario(cfg);
    assert.equal(res.cadence.isSmallRecentSample, true, `Expected narrow sample for ${JSON.stringify(cfg)}`);
    assert.equal(res.verdictTone, "amber");
    assert.equal(res.verdictLabel, "Narrow Sample · Verify Before Copying");
    assert.ok(res.copyabilityScore !== null && res.copyabilityScore <= 68);
    assert.equal(res.preCopyChecks.humanVsBot.status, "warn");
    assert.equal(res.preCopyChecks.cadenceAndFunding.status, "warn");
  }

  // <5 txs even across multiple tokens over >1h stays narrow (<=68 amber)
  const sparseMultiToken = runScenario({ txCount: 4, spanSec: 3 * 3_600, tokenCount: 4 });
  assert.equal(sparseMultiToken.cadence.isSmallRecentSample, true);
  assert.equal(sparseMultiToken.verdictTone, "amber");
  assert.ok(sparseMultiToken.copyabilityScore !== null && sparseMultiToken.copyabilityScore <= 68);

  // Diversified >=5 tx multi-token wallet across 3h must remain eligible for green Copyable Cadence
  const diversified = runScenario({ txCount: 5, spanSec: 3 * 3_600, tokenCount: 3 });
  assert.equal(diversified.cadence.isSmallRecentSample, false);
  assert.equal(diversified.verdictTone, "green");
  assert.equal(diversified.verdictLabel, "Copyable Cadence");
});

test("poolFlow1m & evaluateCopySizeCapacity warn when copy size exceeds 1m pool flow", () => {
  const tokenMint = "TokenPoolFlow1111111111111111111111111111111";
  const poolAddr = "PoolFlow111111111111111111111111111111111111";
  const usdcMint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const min0 = Math.floor(1_765_000_020 / 60) * 60;
  const baseSec = min0 + 20;

  const res = simulateWalletCopyLatency({
    walletAddress: "WalletPoolFlow111111111111111111111111111111",
    walletPnl: {
      data: {
        id: "WalletPoolFlow111111111111111111111111111111",
        type: "wallet_pnl",
        attributes: {
          wallet_address: "WalletPoolFlow111111111111111111111111111111",
          total_realized_pnl_usd: "45000",
          total_unrealized_pnl_usd: "0",
          total_tokens: 2,
          networks: [{ network: "solana", realized_pnl_usd: "45000", unrealized_pnl_usd: "0", tokens: 2 }],
          token_stats: [
            {
              network: "solana",
              address: tokenMint,
              name: "FLOW",
              symbol: "FLOW",
              decimals: 6,
              realized_pnl_usd: "25000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "1.00",
              average_sell_price_usd: "1.10",
              total_buy_count: 5,
              total_sell_count: 5,
              total_buy_token_amount: "1000",
              total_sell_token_amount: "1000",
              total_buy_usd: "1000",
              total_sell_usd: "1100",
            },
            {
              network: "solana",
              address: "OtherMint1111111111111111111111111111111111",
              name: "OTHER",
              symbol: "OTHER",
              decimals: 6,
              realized_pnl_usd: "20000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "1.00",
              average_sell_price_usd: "1.20",
              total_buy_count: 5,
              total_sell_count: 5,
              total_buy_token_amount: "1000",
              total_sell_token_amount: "1000",
              total_buy_usd: "1000",
              total_sell_usd: "1200",
            },
          ],
        },
      },
    },
    walletTrades: {
      data: [
        {
          id: "t1",
          type: "trade",
          attributes: {
            tx_hash: "txflow1",
            block_timestamp: new Date(baseSec * 1_000).toISOString(),
            kind: "buy",
            pool_address: poolAddr,
            pool_dex: "raydium",
            volume_in_usd: "800",
            from_token_address: usdcMint,
            from_token_symbol: "USDC",
            to_token_address: tokenMint,
            to_token_symbol: "FLOW",
            price_from_in_usd: "1",
            price_to_in_usd: "1.00",
          },
        },
        {
          id: "t2",
          type: "trade",
          attributes: {
            tx_hash: "txflow2",
            block_timestamp: new Date((baseSec + 180) * 1_000).toISOString(),
            kind: "sell",
            pool_address: poolAddr,
            pool_dex: "raydium",
            volume_in_usd: "900",
            from_token_address: tokenMint,
            from_token_symbol: "FLOW",
            to_token_address: usdcMint,
            to_token_symbol: "USDC",
            price_from_in_usd: "1.10",
            price_to_in_usd: "1",
          },
        },
        {
          id: "t3",
          type: "trade",
          attributes: {
            tx_hash: "txflow3",
            block_timestamp: new Date((baseSec + 360) * 1_000).toISOString(),
            kind: "buy",
            pool_address: poolAddr,
            pool_dex: "raydium",
            volume_in_usd: "700",
            from_token_address: usdcMint,
            from_token_symbol: "USDC",
            to_token_address: tokenMint,
            to_token_symbol: "FLOW",
            price_from_in_usd: "1.05",
            price_to_in_usd: "1",
          },
        },
      ],
    },
    walletTransfers: { data: [] },
    walletBalances: { data: { id: "WalletPoolFlow111111111111111111111111111111", type: "wallet_balance", attributes: { wallet_address: "WalletPoolFlow111111111111111111111111111111", total_value_usd: "1000", total_holdings: 1, balances: [] } } },
    ohlcvByPool: {
      [poolAddr]: {
        baseAddress: tokenMint,
        candles: [
          [min0, 1.0, 1.04, 0.99, 1.02, 1_300],
          [min0 + 60, 1.02, 1.05, 1.01, 1.03, 1_500],
          [min0 + 180, 1.10, 1.12, 1.07, 1.08, 2_000],
          [min0 + 240, 1.08, 1.09, 1.04, 1.06, 1_800],
          [min0 + 360, 1.05, 1.07, 1.04, 1.06, 900],
          [min0 + 420, 1.06, 1.08, 1.05, 1.07, 1_100],
        ],
      },
    },
  });

  assert.equal(res.poolFlow1m?.sampleCount, 3);
  assert.equal(res.poolFlow1m?.excludesWalletTrade, true);
  assert.equal(res.poolFlow1m?.groupedByMinuteBucket, true);
  assert.equal(res.poolFlow1m?.minCandleVolumeUsd, 200);
  assert.equal(res.poolFlow1m?.medianCandleVolumeUsd, 500);

  const okCap = evaluateCopySizeCapacity(25, res.poolFlow1m?.medianCandleVolumeUsd, res.poolFlow1m?.sampleCount);
  assert.equal(okCap.status, "ok");
  assert.match(okCap.headline, /ex-wallet/i);

  // Exact 10.0% boundary ($100 on $1,000/min = 10.0%) stays "ok" (<=10% safe size alignment)
  const exactBoundaryCap = evaluateCopySizeCapacity(100, 1000, 3);
  assert.equal(exactBoundaryCap.status, "ok");
  const overBoundaryCap = evaluateCopySizeCapacity(101, 1000, 3);
  assert.equal(overBoundaryCap.status, "tight");

  const tightCap = evaluateCopySizeCapacity(100, res.poolFlow1m?.medianCandleVolumeUsd, res.poolFlow1m?.sampleCount);
  assert.equal(tightCap.status, "tight");

  const exceedsCap = evaluateCopySizeCapacity(1000, res.poolFlow1m?.medianCandleVolumeUsd, res.poolFlow1m?.sampleCount);
  assert.equal(exceedsCap.status, "exceeds");
  assert.ok(exceedsCap.shareOf1mVolPct && exceedsCap.shareOf1mVolPct >= 100);
  assert.match(exceedsCap.headline, /High participation/i);

  // August nit 1: >1,000% participation formatted cleanly while preserving numeric field
  assert.equal(forensics.formatParticipationShare(4027.4), ">1,000% (~40x)");
  const extremeCap = evaluateCopySizeCapacity(1000, 24.83, 1);
  assert.equal(extremeCap.status, "exceeds");
  assert.ok(extremeCap.headline.includes(">1,000% (~40x)"));

  // Zero external 1m flow (target was 100% of sampled candle) flags exceeds when sampleCount > 0
  const zeroExtCap = evaluateCopySizeCapacity(1000, 0, 1);
  assert.equal(zeroExtCap.status, "exceeds");
  assert.equal(zeroExtCap.shareOf1mVolPct, 100);

  assert.equal(evaluateCopySizeCapacity(1000, null).status, "unavailable");
  assert.equal(evaluateCopySizeCapacity(1000, 0).status, "unavailable");

  // Backward-compat: legacy audit without excludesWalletTrade / groupedByMinuteBucket recomputes ex-wallet from replays
  const legacyClone = {
    ...res,
    poolFlow1m: { medianCandleVolumeUsd: 1300, minCandleVolumeUsd: 900, sampleCount: 3 },
  };
  assert.equal(derivePoolFlowSummary(legacyClone).medianCandleVolumeUsd, 500);
  assert.equal(derivePoolFlowSummary(legacyClone).excludesWalletTrade, true);
  assert.equal(derivePoolFlowSummary(legacyClone).groupedByMinuteBucket, true);

  // May A7 P2: two distinct swaps ($4,000 & $3,000) by same wallet in same pool & minute on $10,000 candle -> 1 bucket ($3,000 external flow, n=1)
  const sameMinuteReplays = [
    {
      id: "same-min-1",
      txHash: "txSameMin11111111111111111111111111111111111111111111111111111111",
      timestamp: new Date(min0 * 1000).toISOString(),
      kind: "buy",
      tokenAddress: tokenMint,
      tokenSymbol: "PFLOW",
      poolAddress: poolAddr,
      poolDex: "meteora",
      volumeUsd: 4000,
      walletPriceUsd: 1.0,
      candleVolumeUsd: 10000,
      matchMode: "ohlcv_1m",
      delayedPriceBySec: { 10: 1.0, 30: 1.0, 60: 1.0, 180: 1.0 },
      dragBpsBySec: { 10: 0, 30: 0, 60: 0, 180: 0 },
    },
    {
      id: "same-min-2",
      txHash: "txSameMin22222222222222222222222222222222222222222222222222222222",
      timestamp: new Date((min0 + 25) * 1000).toISOString(),
      kind: "sell",
      tokenAddress: tokenMint,
      tokenSymbol: "PFLOW",
      poolAddress: poolAddr,
      poolDex: "meteora",
      volumeUsd: 3000,
      walletPriceUsd: 1.01,
      candleVolumeUsd: 10000,
      matchMode: "ohlcv_1m",
      delayedPriceBySec: { 10: 1.01, 30: 1.01, 60: 1.01, 180: 1.01 },
      dragBpsBySec: { 10: 0, 30: 0, 60: 0, 180: 0 },
    },
  ];
  const bucketedSummary = derivePoolFlowSummary({ ...res, replays: sameMinuteReplays, poolFlow1m: undefined });
  assert.equal(bucketedSummary.medianCandleVolumeUsd, 3000);
  assert.equal(bucketedSummary.minCandleVolumeUsd, 3000);
  assert.equal(bucketedSummary.sampleCount, 1);

  assert.deepEqual(
    parseCompareAddressesParam(" toly.sol , TOLY.SOL , GZet "),
    ["toly.sol", "GZet"]
  );
  assert.equal(forensics.isValidSolDomain("toly.sol"), true);
  assert.equal(forensics.isValidSolDomain("foo-.sol"), false);
});

test("Buy Entry vs Sell Exit split separates side medians and falls back cleanly", () => {
  const tokenMint = "TokenSplitTest111111111111111111111111111111";
  const poolAddr = "PoolSplitTest1111111111111111111111111111111";
  const usdcMint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const min0 = Math.floor(1_765_010_010 / 60) * 60;
  const baseSec = min0 + 10;

  const mixed = simulateWalletCopyLatency({
    walletAddress: "WalletSplitMixed1111111111111111111111111111",
    walletPnl: {
      data: {
        id: "WalletSplitMixed1111111111111111111111111111",
        type: "wallet_pnl",
        attributes: {
          wallet_address: "WalletSplitMixed1111111111111111111111111111",
          total_realized_pnl_usd: "12000",
          total_unrealized_pnl_usd: "0",
          total_tokens: 1,
          networks: [{ network: "solana", realized_pnl_usd: "12000", unrealized_pnl_usd: "0", tokens: 1 }],
          token_stats: [],
        },
      },
    },
    walletTrades: {
      data: [
        {
          id: "b1",
          type: "trade",
          attributes: {
            tx_hash: "txbuy1",
            block_timestamp: new Date(baseSec * 1_000).toISOString(),
            kind: "buy",
            pool_address: poolAddr,
            pool_dex: "raydium",
            volume_in_usd: "500",
            from_token_address: usdcMint,
            from_token_symbol: "USDC",
            to_token_address: tokenMint,
            to_token_symbol: "SPLIT",
            price_from_in_usd: "1",
            price_to_in_usd: "1.00",
          },
        },
        {
          id: "s1",
          type: "trade",
          attributes: {
            tx_hash: "txsell1",
            block_timestamp: new Date((baseSec + 180) * 1_000).toISOString(),
            kind: "sell",
            pool_address: poolAddr,
            pool_dex: "raydium",
            volume_in_usd: "600",
            from_token_address: tokenMint,
            from_token_symbol: "SPLIT",
            to_token_address: usdcMint,
            to_token_symbol: "USDC",
            price_from_in_usd: "1.20",
            price_to_in_usd: "1",
          },
        },
      ],
    },
    walletTransfers: { data: [] },
    walletBalances: { data: { id: "WalletSplitMixed1111111111111111111111111111", type: "wallet_balance", attributes: { wallet_address: "WalletSplitMixed1111111111111111111111111111", total_value_usd: "500", total_holdings: 1, balances: [] } } },
    ohlcvByPool: {
      [poolAddr]: {
        baseAddress: tokenMint,
        candles: [
          [min0, 1.0, 1.10, 0.99, 1.05, 5_000],
          [min0 + 60, 1.05, 1.08, 1.03, 1.06, 4_000],
          [min0 + 180, 1.20, 1.21, 1.18, 1.19, 6_000],
          [min0 + 240, 1.19, 1.20, 1.18, 1.19, 5_500],
        ],
      },
    },
  });

  const p30 = mixed.latencyPresets.find((p) => p.delaySec === 30);
  assert.equal(p30.buyModeledCount, 1);
  assert.equal(p30.sellModeledCount, 1);
  assert.ok(p30.buyMedianDragBps > p30.sellMedianDragBps, "buy had ~10% wick vs ~1.5% sell drop");

  const buyOnlySum = summarizeUniqueTradeReplays(mixed.replays, 30, "buy");
  const sellOnlySum = summarizeUniqueTradeReplays(mixed.replays, 30, "sell");
  assert.equal(buyOnlySum.measuredCount, 1);
  assert.equal(sellOnlySum.measuredCount, 1);
  assert.equal(buyOnlySum.medianDragBps, p30.buyMedianDragBps);
  assert.equal(sellOnlySum.medianDragBps, p30.sellMedianDragBps);

  // Backward-compat: legacy preset lacking buyModeledCount falls back to replay filtering
  const legacyPresets = mixed.latencyPresets.map((p) => {
    const copy = { ...p };
    delete copy.buyModeledCount;
    delete copy.sellModeledCount;
    delete copy.buyMedianDragBps;
    delete copy.sellMedianDragBps;
    return copy;
  });
  const fallbackStats = resolvePresetSideStats({ ...mixed, latencyPresets: legacyPresets }, 30);
  assert.equal(fallbackStats.buyModeledCount, 1);
  assert.equal(fallbackStats.buyMedianDragBps, p30.buyMedianDragBps);
  assert.equal(fallbackStats.sellMedianDragBps, p30.sellMedianDragBps);
});

test("xStocks registry recognizes NVDAx/TSLAx/COINx equities while flagging spoofed NVDAx clones", () => {
  const nvdaxMint = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
  const tslaxMint = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB";
  const coinxMint = "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu";
  const spoofMint = "FakeNvdaxCloneMint11111111111111111111111111";

  for (const mint of [nvdaxMint, tslaxMint, coinxMint]) {
    const profile = classifyTokenAssetProfile(mint);
    assert.equal(profile.assetClass, "tokenized_equity");
    assert.equal(profile.expectedManagedAuthority, true);
    assert.equal(getVerifiedAssetLabel(mint), "Verified Equity");
  }

  const legitAudit = summarizeTokenAudit({
    tokenAddress: nvdaxMint,
    tokenOverview: {
      data: {
        attributes: {
          symbol: "NVDAx",
          name: "NVIDIA xStock",
          price_usd: "144.08",
          market_cap_usd: "25000000",
          volume_usd: { h24: "5264789" },
          total_reserve_in_usd: "2442812",
        },
      },
      included: [],
    },
    tokenInfo: {
      data: {
        attributes: {
          symbol: "NVDAx",
          name: "NVIDIA xStock",
          gt_score: 84,
          gt_verified: true,
          mint_authority: "yes",
          freeze_authority: "yes",
          holders: { count: 12000 },
        },
      },
    },
    topHolders: null,
    topTraders: null,
    searchPools: { data: [] },
  });
  assert.equal(legitAudit.preBuyChecks.cloneAndLiquidity.status, "warn");
  assert.match(
    legitAudit.preBuyChecks.cloneAndLiquidity.headline,
    /Issuer-Managed Equity Mint/
  );

  const spoofAudit = summarizeTokenAudit({
    tokenAddress: spoofMint,
    tokenOverview: {
      data: {
        attributes: {
          symbol: "NVDAx",
          name: "NVIDIA xStock",
          price_usd: "0.02",
          market_cap_usd: "400000",
          volume_usd: { h24: "150000" },
          total_reserve_in_usd: "25000",
        },
      },
      included: [],
    },
    tokenInfo: {
      data: {
        attributes: {
          symbol: "NVDAx",
          name: "NVIDIA xStock",
          gt_score: 40,
          gt_verified: false,
          mint_authority: "yes",
          freeze_authority: "yes",
          holders: { count: 120 },
        },
      },
    },
    topHolders: null,
    topTraders: null,
  });
  assert.equal(spoofAudit.preBuyChecks.cloneAndLiquidity.status, "fail");
});

test("computeCrossPoolSpread handles base/quote orientation, filters dust LPs, and classifies spread tiers", () => {
  const nvdaxMint = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
  const makePool = (addr, name, dex, baseMint, quoteMint, basePrice, quotePrice, reserve, h24Vol) => ({
    id: `solana_${addr}`,
    type: "pool",
    attributes: {
      address: addr,
      name,
      base_token_price_usd: String(basePrice),
      quote_token_price_usd: String(quotePrice),
      reserve_in_usd: String(reserve),
      volume_usd: { h24: String(h24Vol) },
    },
    relationships: {
      base_token: { data: { id: `solana_${baseMint}`, type: "token" } },
      quote_token: { data: { id: `solana_${quoteMint}`, type: "token" } },
      dex: { data: { id: dex, type: "dex" } },
    },
  });

  // Base vs Quote orientation: SI/NVDAx has NVDAx as quote_token! Must read quote_token_price_usd (143.98), NOT base_token_price_usd (0.015).
  // Dust pool (<$10K LP) with $200 price must be ignored.
  const tightSpread = computeCrossPoolSpread(
    nvdaxMint,
    [
      makePool("Pool1", "NVDAx / USDC", "raydium-clmm", nvdaxMint, "USDC", 144.08, 1.0, 2_442_812, 5_264_789),
      makePool("Pool2", "SI / NVDAx", "raydium", "SIMint", nvdaxMint, 0.0149, 143.98, 478_824, 967_929),
      makePool("PoolDust", "NVDAx / TINY", "orca", nvdaxMint, "TINY", 200.0, 1.0, 4_000, 15_000),
    ],
    144.08
  );
  assert.equal(tightSpread.activePoolCount, 2);
  assert.equal(tightSpread.status, "tight");
  assert.ok(tightSpread.spreadBps !== null && tightSpread.spreadBps < 20);
  assert.equal(tightSpread.cheapestPool?.poolAddress, "Pool2");
  assert.equal(tightSpread.priciestPool?.poolAddress, "Pool1");

  // Moderate gap (~60 bps)
  const modSpread = computeCrossPoolSpread(
    nvdaxMint,
    [
      makePool("PoolA", "NVDAx / USDC", "raydium-clmm", nvdaxMint, "USDC", 144.00, 1.0, 2_000_000, 5_000_000),
      makePool("PoolB", "NVDAx / SOL", "orca", nvdaxMint, "SOL", 144.86, 67.5, 400_000, 1_500_000),
    ],
    144.0
  );
  assert.equal(modSpread.status, "moderate");
  assert.ok(modSpread.spreadBps !== null && modSpread.spreadBps >= 40 && modSpread.spreadBps < 150);

  // Wide spread (~245 bps like COINx Orca $96.90 vs Raydium $99.28)
  const coinxMint = "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu";
  const wideSpread = computeCrossPoolSpread(
    coinxMint,
    [
      makePool("CoinOrca", "COINx / SOL", "orca", coinxMint, "SOL", 96.90, 67.5, 120_474, 449_200),
      makePool("CoinRay", "COINx / SOL", "raydium-clmm", coinxMint, "SOL", 99.28, 67.5, 84_937, 46_751),
    ],
    97.28
  );
  assert.equal(wideSpread.status, "wide");
  assert.ok(wideSpread.spreadBps !== null && wideSpread.spreadBps >= 240);

  // Single pool fallback
  const single = computeCrossPoolSpread(
    coinxMint,
    [makePool("CoinOnly", "COINx / USDC", "raydium-clmm", coinxMint, "USDC", 97.28, 1.0, 795_900, 107_821)],
    97.28
  );
  assert.equal(single.status, "single_pool");
  assert.equal(single.spreadPct, null);
});

test("May B(c): Copyability Score & verdict remain invariant and make zero RPC/fetch calls", async () => {
  const wallet = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const pool = "PoolBcTest1111111111111111111111111111111111";
  const tokenMint = "TokenBc11111111111111111111111111111111111111";
  const solMint = "So11111111111111111111111111111111111111112";
  const t0 = 1796255400;

  const sampleParams = {
    walletAddress: wallet,
    walletPnl: {
      data: {
        id: wallet,
        type: "wallet_pnl",
        attributes: {
          wallet_address: wallet,
          total_realized_pnl_usd: "12000",
          total_unrealized_pnl_usd: "500",
          total_tokens: 2,
          networks: [{ network: "solana", realized_pnl_usd: "12000", unrealized_pnl_usd: "500", tokens: 2 }],
          token_stats: [
            {
              network: "solana",
              address: tokenMint,
              name: "TokenBC",
              symbol: "TBC",
              decimals: 6,
              realized_pnl_usd: "12000",
              unrealized_pnl_usd: "500",
              average_buy_price_usd: "0.10",
              average_sell_price_usd: "0.15",
              total_buy_count: 1,
              total_sell_count: 1,
              total_buy_token_amount: "10000",
              total_sell_token_amount: "10000",
              total_buy_usd: "1000",
              total_sell_usd: "1500",
            },
          ],
        },
      },
    },
    walletTrades: {
      data: [
        {
          id: "bc-buy-1",
          type: "trade",
          attributes: {
            pool_address: pool,
            pool_dex: "meteora",
            block_number: 100,
            block_timestamp: new Date((t0 + 10) * 1000).toISOString(),
            tx_hash: "txBcBuy11111111111111111111111111111111111111111111111111111111",
            tx_from_address: wallet,
            kind: "buy",
            from_token_address: solMint,
            to_token_address: tokenMint,
            from_token_amount: "10",
            to_token_amount: "10000",
            price_from_in_usd: "100",
            price_to_in_usd: "0.10",
            volume_in_usd: "1000",
            is_anomalous: false,
          },
        },
        {
          id: "bc-sell-1",
          type: "trade",
          attributes: {
            pool_address: pool,
            pool_dex: "meteora",
            block_number: 130,
            block_timestamp: new Date((t0 + 1800) * 1000).toISOString(),
            tx_hash: "txBcSell1111111111111111111111111111111111111111111111111111111",
            tx_from_address: wallet,
            kind: "sell",
            from_token_address: tokenMint,
            to_token_address: solMint,
            from_token_amount: "10000",
            to_token_amount: "15",
            price_from_in_usd: "0.15",
            price_to_in_usd: "100",
            volume_in_usd: "1500",
            is_anomalous: false,
          },
        },
      ],
    },
    walletTransfers: { data: [] },
    walletBalances: null,
    ohlcvByPool: {
      [pool]: {
        candlesByTimestamp: new Map([
          [t0, [t0, 0.1, 0.102, 0.099, 0.1, 10000]],
          [t0 + 60, [t0 + 60, 0.1, 0.105, 0.1, 0.103, 12000]],
          [t0 + 180, [t0 + 180, 0.103, 0.108, 0.102, 0.106, 15000]],
          [t0 + 1800, [t0 + 1800, 0.15, 0.151, 0.149, 0.15, 8000]],
        ]),
        ohlcvError: null,
      },
    },
    fetchedAt: "2026-12-05T00:00:00.000Z",
  };

  const baseline = simulateWalletCopyLatency(sampleParams);
  assert.equal(typeof baseline.copyabilityScore, "number");
  assert.ok(baseline.verdictLabel.length > 0);

  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("Solana RPC unavailable");
  };
  try {
    const withoutRpc = simulateWalletCopyLatency(sampleParams);
    assert.equal(fetchCalls, 0);
    assert.equal(withoutRpc.copyabilityScore, baseline.copyabilityScore);
    assert.equal(withoutRpc.verdictLabel, baseline.verdictLabel);
    assert.deepEqual(withoutRpc.preCopyChecks, baseline.preCopyChecks);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("computeTickDelayReplay handles same-side matches, any-side fallback, quiet windows, anomalous/self-trade filter, and slot gap", () => {
  const wallet = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const otherA = "AEtL29wgARtujVynpgoDtUMLvM7NmZ6WALcjD2NjU8Dk";
  const otherB = "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY";
  const token = "TokenTick11111111111111111111111111111111111";
  const sol = "So11111111111111111111111111111111111111112";
  const t0 = 1_796_255_400;

  const poolTrades = [
    // Wallet's own swap (gives swapBlockNumber = 400000000)
    {
      id: "self-tx",
      type: "trade",
      attributes: {
        block_number: 400_000_000,
        block_timestamp: new Date(t0 * 1000).toISOString(),
        tx_hash: "txTarget1111111111111111111111111111111111111111111111111111111111",
        tx_from_address: wallet,
        kind: "buy",
        from_token_address: sol,
        to_token_address: token,
        price_to_in_usd: "0.10",
        volume_in_usd: "500",
        is_anomalous: false,
      },
    },
    // Another trade at +2s by SAME wallet -> MUST be excluded as self-trade
    {
      id: "same-wallet-later",
      type: "trade",
      attributes: {
        block_number: 400_000_004,
        block_timestamp: new Date((t0 + 2) * 1000).toISOString(),
        tx_hash: "txSelfOther1111111111111111111111111111111111111111111111111111111",
        tx_from_address: wallet,
        kind: "buy",
        from_token_address: sol,
        to_token_address: token,
        price_to_in_usd: "0.50",
        volume_in_usd: "500",
        is_anomalous: false,
      },
    },
    // Anomalous spike at +2s -> MUST be excluded
    {
      id: "anomalous-2s",
      type: "trade",
      attributes: {
        block_number: 400_000_005,
        block_timestamp: new Date((t0 + 2) * 1000).toISOString(),
        tx_hash: "txAnom111111111111111111111111111111111111111111111111111111111111",
        tx_from_address: otherA,
        kind: "buy",
        from_token_address: sol,
        to_token_address: token,
        price_to_in_usd: "9.99",
        volume_in_usd: "100",
        is_anomalous: true,
      },
    },
    // At +3s: sell (any-side), followed at +4s by buy (same-side) -> +2s must pick same-side buy at +4s!
    {
      id: "sell-3s",
      type: "trade",
      attributes: {
        block_number: 400_000_007,
        block_timestamp: new Date((t0 + 3) * 1000).toISOString(),
        tx_hash: "txSell3s1111111111111111111111111111111111111111111111111111111111",
        tx_from_address: otherA,
        kind: "sell",
        from_token_address: token,
        to_token_address: sol,
        price_from_in_usd: "0.105",
        volume_in_usd: "200",
        is_anomalous: false,
      },
    },
    {
      id: "buy-4s",
      type: "trade",
      attributes: {
        block_number: 400_000_010,
        block_timestamp: new Date((t0 + 4) * 1000).toISOString(),
        tx_hash: "txBuy4s11111111111111111111111111111111111111111111111111111111111",
        tx_from_address: otherB,
        kind: "buy",
        from_token_address: sol,
        to_token_address: token,
        price_to_in_usd: "0.11",
        volume_in_usd: "300",
        is_anomalous: false,
      },
    },
    // Only a sell at +8s inside +5..+20s -> +5s uses any_side fallback (slotGap = 19)
    {
      id: "sell-8s",
      type: "trade",
      attributes: {
        block_number: 400_000_019,
        block_timestamp: new Date((t0 + 8) * 1000).toISOString(),
        tx_hash: "txSell8s1111111111111111111111111111111111111111111111111111111111",
        tx_from_address: otherA,
        kind: "sell",
        from_token_address: token,
        to_token_address: sol,
        price_from_in_usd: "0.12",
        volume_in_usd: "250",
        is_anomalous: false,
      },
    },
  ];

  const replay = computeTickDelayReplay({
    txHash: "txTarget1111111111111111111111111111111111111111111111111111111111",
    swapTimestampSec: t0,
    kind: "buy",
    tokenAddress: token,
    walletAddress: wallet,
    walletPriceUsd: 0.10,
    poolTrades,
    poolAddress: "PoolTick111111111111111111111111111111111111",
  });

  assert.equal(replay.swapBlockNumber, 400_000_000);
  assert.equal(replay.targetTxFound, true);
  assert.equal(replay.partial, false);
  assert.equal(replay.truncated, false);
  assert.equal(replay.horizons[2].matchType, "same_side");
  assert.equal(replay.horizons[2].refPriceUsd, 0.11);
  assert.equal(replay.horizons[2].dragBps, 1000);
  assert.equal(replay.horizons[2].slotGap, 10);
  assert.equal(replay.horizons[5].matchType, "any_side");
  assert.equal(replay.horizons[5].refPriceUsd, 0.12);
  assert.equal(replay.horizons[5].dragBps, 2000);
  assert.equal(replay.horizons[5].slotGap, 19);
  assert.equal(replay.horizons[10].matchType, "no_trade_in_window");
  assert.equal(replay.horizons[10].refPriceUsd, null);

  // Case-sensitive Base58 matching & incomplete/truncated tape honesty
  const caseAndPartialReplay = computeTickDelayReplay({
    txHash: "txTarget1111111111111111111111111111111111111111111111111111111111",
    swapTimestampSec: t0,
    kind: "buy",
    tokenAddress: token,
    walletAddress: wallet,
    walletPriceUsd: 0.10,
    truncated: true,
    effectiveToSec: t0 + 18,
    pagesFetched: 5,
    poolTrades: [
      {
        id: "wrong-case-token",
        type: "trade",
        attributes: {
          block_number: 400_000_008,
          block_timestamp: new Date((t0 + 4) * 1000).toISOString(),
          tx_hash: "txCaseTok111111111111111111111111111111111111111111111111111111111",
          tx_from_address: otherA,
          kind: "buy",
          from_token_address: sol,
          to_token_address: token.toLowerCase(),
          price_to_in_usd: "0.99",
          volume_in_usd: "100",
          is_anomalous: false,
        },
      },
      {
        id: "wrong-case-wallet",
        type: "trade",
        attributes: {
          block_number: 400_000_009,
          block_timestamp: new Date((t0 + 6) * 1000).toISOString(),
          tx_hash: "txCaseWal111111111111111111111111111111111111111111111111111111111",
          tx_from_address: wallet.toLowerCase(),
          kind: "buy",
          from_token_address: sol,
          to_token_address: token,
          price_to_in_usd: "0.105",
          volume_in_usd: "150",
          is_anomalous: false,
        },
      },
    ],
  });
  assert.equal(caseAndPartialReplay.truncated, true);
  assert.equal(caseAndPartialReplay.windowIncomplete, true);
  assert.equal(caseAndPartialReplay.partial, true);
  assert.equal(caseAndPartialReplay.pagesFetched, 5);
  assert.equal(caseAndPartialReplay.horizons[2].refPriceUsd, 0.105);
  assert.equal(caseAndPartialReplay.horizons[10].matchType, "incomplete_tape");
});

test("estimateSafeCopySizeUsd, buildRwaBenchmarkSummary, validateRwaAssetPayload & escapeCsvCell", async () => {
  assert.equal(estimateSafeCopySizeUsd(null), null);
  assert.equal(estimateSafeCopySizeUsd(0), null);
  assert.equal(estimateSafeCopySizeUsd(-100), null);
  assert.equal(estimateSafeCopySizeUsd(Number.NaN), null);
  assert.equal(estimateSafeCopySizeUsd(12_349), 1234);
  assert.equal(estimateSafeCopySizeUsd(45), 4);

  assert.equal(
    RWA_ID_BY_SOLANA_MINT["Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh"],
    "nvidia"
  );
  assert.equal(
    RWA_ID_BY_SOLANA_MINT["Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8"],
    "spacex"
  );

  const schemasSrc = fs
    .readFileSync(path.join(ROOT_DIR, "src", "lib", "schemas.ts"), "utf8")
    .replace(/from\s+"\.\/forensics"/g, `from ${JSON.stringify(forensicsUrl)}`);
  const schemasCompiled = ts.transpileModule(schemasSrc, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const schemas = await import(
    `data:text/javascript;base64,${Buffer.from(schemasCompiled, "utf8").toString("base64")}`
  );

  assert.equal(schemas.validateRwaAssetPayload(null), null);
  assert.equal(schemas.validateRwaAssetPayload({ id: "nvidia" }), null);

  const validRwa = schemas.validateRwaAssetPayload({
    id: "nvidia",
    symbol: "nvda",
    name: "Nvidia",
    asset_type: "stock",
    tokenized_market_data: {
      current_price: 134.0,
      market_cap: 359000000,
      total_volume: 95000000,
      last_updated: "2026-12-06T08:00:00Z",
    },
    perps_market_data: {
      volume_24h: 1900000000,
      open_interest_24h: 840000000,
    },
    tokens: [
      { id: "nvidia-xstock", issuer_details: { id: "xstocks", name: "xStocks" } },
      { id: "nvidia-ondo", issuer_details: { id: "ondo", name: "Ondo Finance" } },
      { id: "nvidia-dup", issuer_details: { id: "xstocks", name: "xStocks" } },
    ],
  });
  assert.ok(validRwa);
  const summary = buildRwaBenchmarkSummary(validRwa, 134.67);
  assert.ok(summary);
  assert.equal(summary.rwaId, "nvidia");
  assert.equal(summary.premiumVsGlobalPct, 0.5);
  assert.equal(summary.issuerCount, 2);
  assert.equal(summary.tokenListingsCount, 3);
  assert.deepEqual(summary.topIssuers, ["xStocks", "Ondo Finance"]);

  const scaledSummary = buildRwaBenchmarkSummary(validRwa, 134.37788, 1.00282);
  assert.ok(scaledSummary);
  assert.equal(scaledSummary.premiumVsGlobalPct, 0);
  assert.equal(scaledSummary.rawPremiumVsGlobalPct, 0.28);
  assert.equal(scaledSummary.scaledUiAmountMultiplier, 1.00282);

  assert.equal(
    buildRwaBenchmarkSummary(
      { id: "test", tokenized_market_data: { current_price: 0 }, tokens: [] },
      10
    ),
    null
  );

  // Amber verdict label reflects dominant penalty (transfer-funded sells vs latency friction)
  const amberT0 = Math.floor((Date.now() / 1000 - 3600) / 60) * 60;
  const amberMint = "TokZec1111111111111111111111111111111111111";
  const amberMint2 = "TokB111111111111111111111111111111111111111";
  const amberSol = "So11111111111111111111111111111111111111112";
  const amberPool = "PoolAmber1111111111111111111111111111111111";
  const amberPool2 = "PoolAmber211111111111111111111111111111111";
  const amberWallet = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const amberCandles = Array.from({ length: 70 }, (_, m) => [
    amberT0 + m * 60,
    1.0,
    1.001,
    0.999,
    1.0,
    10_000,
  ]);
  const transferAmberAudit = simulateWalletCopyLatency({
    walletAddress: amberWallet,
    walletPnl: {
      data: {
        id: amberWallet,
        type: "wallet_pnl",
        attributes: {
          wallet_address: amberWallet,
          total_realized_pnl_usd: "40000",
          total_unrealized_pnl_usd: "0",
          win_rate: 60,
          total_tokens: 8,
          networks: [],
          token_stats: [
            {
              network: "solana",
              address: amberMint,
              name: "ZEC",
              symbol: "ZEC",
              decimals: 6,
              realized_pnl_usd: "15000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "1",
              average_sell_price_usd: "1.2",
              total_buy_count: 5,
              total_sell_count: 5,
              total_buy_token_amount: "5000",
              total_sell_token_amount: "5000",
              total_buy_usd: "5000",
              total_sell_usd: "6000",
            },
            {
              network: "solana",
              address: amberMint2,
              name: "TOKB",
              symbol: "TOKB",
              decimals: 6,
              realized_pnl_usd: "12000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "1",
              average_sell_price_usd: "1.2",
              total_buy_count: 5,
              total_sell_count: 5,
              total_buy_token_amount: "5000",
              total_sell_token_amount: "5000",
              total_buy_usd: "5000",
              total_sell_usd: "6000",
            },
            {
              network: "solana",
              address: "TokC111111111111111111111111111111111111111",
              name: "TOKC",
              symbol: "TOKC",
              decimals: 6,
              realized_pnl_usd: "13000",
              unrealized_pnl_usd: "0",
              average_buy_price_usd: "1",
              average_sell_price_usd: "1.2",
              total_buy_count: 5,
              total_sell_count: 5,
              total_buy_token_amount: "5000",
              total_sell_token_amount: "5000",
              total_buy_usd: "5000",
              total_sell_usd: "6000",
            },
          ],
        },
      },
    },
    walletTrades: {
      data: Array.from({ length: 10 }, (_, idx) => {
        const useSecond = idx % 2 === 1;
        const isBuy = idx < 4 || idx === 6 || idx === 8;
        const mint = useSecond ? amberMint2 : amberMint;
        const pool = useSecond ? amberPool2 : amberPool;
        return {
          id: `tr-amber-${idx}`,
          type: "trade",
          attributes: {
            tx_hash: `txTransferAmber${idx}1111111111111111111111111`,
            block_number: 100 + idx,
            block_timestamp: new Date((amberT0 + idx * 180 + 10) * 1000).toISOString(),
            tx_from_address: amberWallet,
            kind: isBuy ? "buy" : "sell",
            volume_in_usd: "500",
            pool_address: pool,
            pool_dex: "meteora",
            from_token_address: isBuy ? amberSol : mint,
            to_token_address: isBuy ? mint : amberSol,
            from_token_amount: isBuy ? "5" : "500",
            to_token_amount: isBuy ? "500" : "5",
            price_from_in_usd: isBuy ? "100" : "1",
            price_to_in_usd: isBuy ? "1" : "100",
            is_anomalous: false,
          },
        };
      }),
    },
    walletTransfers: {
      data: [
        {
          id: "xfer-amber-1",
          type: "transfer",
          attributes: {
            tx_hash: "xferIn1111111111111111111111111111111111111",
            block_timestamp: new Date((amberT0 + 50) * 1000).toISOString(),
            from_address: "Sender1111111111111111111111111111111111111",
            to_address: amberWallet,
            token_address: amberMint,
            token_symbol: "ZEC",
            amount: "1000",
            direction: "in",
          },
        },
        {
          id: "xfer-amber-2",
          type: "transfer",
          attributes: {
            tx_hash: "xferIn2111111111111111111111111111111111111",
            block_timestamp: new Date((amberT0 + 60) * 1000).toISOString(),
            from_address: "Sender1111111111111111111111111111111111111",
            to_address: amberWallet,
            token_address: amberMint2,
            token_symbol: "TOKB",
            amount: "1000",
            direction: "in",
          },
        },
      ],
    },
    walletBalances: {
      data: {
        id: amberWallet,
        type: "wallet_balance",
        attributes: { wallet_address: amberWallet, total_value_usd: "0", total_holdings: 0, balances: [] },
      },
    },
    ohlcvByPool: {
      [amberPool]: {
        baseAddress: amberMint,
        candles: amberCandles,
      },
      [amberPool2]: {
        baseAddress: amberMint2,
        candles: amberCandles,
      },
    },
    sourceStatus: {
      pnl: "ok",
      trades: "ok",
      transfers: "ok",
      balances: "ok",
      ohlcvRequested: 2,
      ohlcvRequestedPools: [amberPool, amberPool2],
      ohlcvErroredPools: 0,
      ohlcvSkippedBudget: false,
    },
  });
  assert.equal(transferAmberAudit.verdictTone, "amber");
  assert.equal(
    transferAmberAudit.verdictLabel,
    "Transfer-Funded Sells · Verify Before Copying"
  );

  const exportSrc = fs
    .readFileSync(path.join(ROOT_DIR, "src", "lib", "export-receipt.ts"), "utf8")
    .replace(/from\s+"\.\/forensics"/g, `from ${JSON.stringify(forensicsUrl)}`);
  const exportCompiled = ts.transpileModule(exportSrc, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exportLib = await import(
    `data:text/javascript;base64,${Buffer.from(exportCompiled, "utf8").toString("base64")}`
  );

  assert.equal(exportLib.escapeCsvCell("=CMD()"), "'=CMD()");
  assert.equal(exportLib.escapeCsvCell(" =CMD()"), "' =CMD()");
  assert.equal(exportLib.escapeCsvCell("\t+1"), "'\t+1");
  assert.equal(exportLib.escapeCsvCell("+1+2"), "'+1+2");
  assert.equal(exportLib.escapeCsvCell("-foo"), "'-foo");
  assert.equal(exportLib.escapeCsvCell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(exportLib.escapeCsvCell(-14.25), "-14.25");
  assert.equal(exportLib.escapeCsvCell('hello, "world"'), '"hello, ""world"""');

  const compareCsv = exportLib.buildCompareCsv(
    forensics.rankComparedWallets([transferAmberAudit], 30),
    new Map([[transferAmberAudit.walletAddress, transferAmberAudit]]),
    30,
    1000,
    { mode: "snapshot" }
  );
  assert.match(compareCsv, /copy_size_usd,mode,fetched_at,participation_status/);
  assert.match(
    compareCsv,
    /horizon_modeled_txs,horizon_exact_txs,horizon_carry_fwd_txs,measured_txs,unique_recent_txs/
  );
  assert.match(compareCsv, /,1000,snapshot,/);

  // Shrunken +3m preset exports horizon-specific count separately from whole-wallet measured_txs
  const shrunkAudit = structuredClone(transferAmberAudit);
  const preset180 = shrunkAudit.latencyPresets.find((p) => p.delaySec === 180);
  if (preset180) {
    preset180.modeledCount = 4;
    preset180.exactCandleCount = 3;
    preset180.carryForwardCount = 1;
  }
  const shrunkCsv = exportLib.buildCompareCsv(
    forensics.rankComparedWallets([shrunkAudit], 180),
    new Map([[shrunkAudit.walletAddress, shrunkAudit]]),
    180,
    1000,
    { mode: "snapshot" }
  );
  assert.match(shrunkCsv, /,4,3,1,10,10\b/);

  const compareJson = JSON.parse(
    exportLib.buildCompareJson(
      forensics.rankComparedWallets([shrunkAudit], 180),
      new Map([[shrunkAudit.walletAddress, shrunkAudit]]),
      180,
      1000,
      { mode: "snapshot" }
    )
  );
  assert.equal(compareJson.mode, "snapshot");
  assert.equal(compareJson.copySizeUsd, 1000);
  assert.equal(compareJson.entries[0].horizonModeledTxs, 4);
  assert.equal(compareJson.entries[0].horizonExactTxs, 3);
  assert.equal(compareJson.entries[0].horizonCarryFwdTxs, 1);
  assert.equal(compareJson.entries[0].measuredTxs, 10);
  assert.ok(compareJson.entries[0].fetchedAt);
  assert.ok(compareJson.entries[0].participationStatus);

  // Legacy preset omitting exact/carry metadata exports null/empty instead of 0
  const legacyMetaAudit = structuredClone(transferAmberAudit);
  const legacyPreset180 = legacyMetaAudit.latencyPresets.find((p) => p.delaySec === 180);
  if (legacyPreset180) {
    legacyPreset180.modeledCount = 10;
    delete legacyPreset180.exactCandleCount;
    delete legacyPreset180.carryForwardCount;
  }
  const legacyCsv = exportLib.buildCompareCsv(
    forensics.rankComparedWallets([legacyMetaAudit], 180),
    new Map([[legacyMetaAudit.walletAddress, legacyMetaAudit]]),
    180,
    1000,
    { mode: "snapshot" }
  );
  assert.match(legacyCsv, /,10,,,10,10\b/);
  const legacyJson = JSON.parse(
    exportLib.buildCompareJson(
      forensics.rankComparedWallets([legacyMetaAudit], 180),
      new Map([[legacyMetaAudit.walletAddress, legacyMetaAudit]]),
      180,
      1000,
      { mode: "snapshot" }
    )
  );
  assert.equal(legacyJson.entries[0].horizonExactTxs, null);
  assert.equal(legacyJson.entries[0].horizonCarryFwdTxs, null);
});

test("V3.0 P3: $25 vs $1,000 sizing shares and summarizePoolFlowBuckets $0 external flow guard", () => {
  const cap25 = evaluateCopySizeCapacity(25, 352.56, 10);
  assert.equal(cap25.status, "ok");
  assert.equal(cap25.shareOf1mVolPct, 7.1);

  const cap1000 = evaluateCopySizeCapacity(1000, 352.56, 10);
  assert.equal(cap1000.status, "exceeds");
  assert.equal(cap1000.shareOf1mVolPct, 283.6);

  assert.equal(estimateSafeCopySizeUsd(352.56), 35);

  const demoWallets = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, "src", "data", "demo-wallets.json"), "utf8")
  );
  const heroAudit = demoWallets.wallets["3WxibuvNHxSfMY5mBXfzqmbA3svtKpWBUtCqan33PxJS"]?.audit;
  assert.ok(heroAudit, "Hero snapshot wallet should exist");
  const buckets = forensics.summarizePoolFlowBuckets(heroAudit.replays);
  assert.equal(buckets.bucketCount, 10);
  assert.equal(buckets.medianExternalVolUsd, 352.56);
  assert.equal(buckets.zeroExternalFlowBuckets, 1);
});

test("V3.3 E1: inbound transfer matching same tx_hash + mint DEX buy leg is excluded while genuine funding triggers penalty", () => {
  const wallet = "862TYSvRYoiHAK3F3WwTRYAfuGiQaGdxedN9AGvRGWo2";
  const solMint = "So11111111111111111111111111111111111111112";
  const mintA = "TokE1MintA1111111111111111111111111111111111";
  const mintB = "TokE1MintB1111111111111111111111111111111111";
  const mintHop = "TokE1Hop111111111111111111111111111111111111";
  const poolA = "PoolE1A1111111111111111111111111111111111111";
  const poolB = "PoolE1B1111111111111111111111111111111111111";
  const poolHop = "PoolE1H1111111111111111111111111111111111111";
  const baseSec = 1_796_255_400;

  const flatCandles = Array.from({ length: 85 }, (_, m) => [
    baseSec + m * 60,
    0.1,
    0.1003,
    0.0998,
    0.1001,
    15_000,
  ]);

  const basePnl = {
    data: {
      id: wallet,
      type: "wallet_pnl",
      attributes: {
        wallet_address: wallet,
        total_realized_pnl_usd: "40000",
        total_unrealized_pnl_usd: "0",
        win_rate: 60,
        total_tokens: 6,
        networks: [],
        token_stats: [
          {
            network: "solana",
            address: mintA,
            name: "HUMA",
            symbol: "HUMA",
            decimals: 6,
            realized_pnl_usd: "15000",
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.10",
            average_sell_price_usd: "0.15",
            total_buy_count: 5,
            total_sell_count: 5,
            total_buy_token_amount: "1000",
            total_sell_token_amount: "1000",
            total_buy_usd: "100",
            total_sell_usd: "150",
          },
          {
            network: "solana",
            address: mintB,
            name: "HUMB",
            symbol: "HUMB",
            decimals: 6,
            realized_pnl_usd: "13000",
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.10",
            average_sell_price_usd: "0.15",
            total_buy_count: 5,
            total_sell_count: 5,
            total_buy_token_amount: "1000",
            total_sell_token_amount: "1000",
            total_buy_usd: "100",
            total_sell_usd: "150",
          },
          {
            network: "solana",
            address: mintHop,
            name: "HOPX",
            symbol: "HOPX",
            decimals: 6,
            realized_pnl_usd: "12000",
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.10",
            average_sell_price_usd: "0.15",
            total_buy_count: 5,
            total_sell_count: 5,
            total_buy_token_amount: "1000",
            total_sell_token_amount: "1000",
            total_buy_usd: "100",
            total_sell_usd: "150",
          },
        ],
      },
    },
  };

  // 10 diverse swaps across A, B & HOPX inside 60 min (sells NEWER than buys so inbound checks run!)
  const recent10 = Array.from({ length: 10 }, (_, idx) => {
    const isSell = idx <= 2;
    const buyOrdinal = idx - 3;
    const mint =
      idx === 2
        ? mintHop
        : isSell
          ? idx % 2 === 1
            ? mintB
            : mintA
          : buyOrdinal % 2 === 1
            ? mintB
            : mintA;
    const pool =
      idx === 2
        ? poolHop
        : mint === mintB
          ? poolB
          : poolA;
    const tsSec = baseSec + (9 - idx) * 240 + 15;
    return {
      id: `e1-tr-${idx}`,
      type: "trade",
      attributes: {
        tx_hash: isSell ? `txSell${idx}` : `txBuy${buyOrdinal}`,
        block_number: 200 + idx,
        block_timestamp: new Date(tsSec * 1_000).toISOString(),
        tx_from_address: wallet,
        kind: isSell ? "sell" : "buy",
        volume_in_usd: "500",
        pool_address: pool,
        pool_dex: "pump-fun",
        from_token_address: isSell ? mint : solMint,
        to_token_address: isSell ? solMint : mint,
        from_token_amount: isSell ? "500" : "5",
        to_token_amount: isSell ? "5" : "1000",
        price_from_in_usd: isSell ? "0.10" : "100",
        price_to_in_usd: isSell ? "100" : "0.10",
        is_anomalous: false,
      },
    };
  });

  // Multi-hop router swap (SOL -> HOPX -> HUMB) older than slice 20 (still inspected via allWalletTrades)
  const extraTrades = Array.from({ length: 14 }, (_, j) => ({
    id: `e1-extra-${j}`,
    type: "trade",
    attributes: {
      tx_hash: j === 13 ? "txMultiHopOlder" : `txFillPadding${j}`,
      block_number: 50 + j,
      block_timestamp: new Date((baseSec - (j + 1) * 300) * 1_000).toISOString(),
      tx_from_address: wallet,
      kind: "buy",
      volume_in_usd: "200",
      pool_address: poolA,
      pool_dex: "meteora",
      from_token_address: solMint,
      to_token_address: j === 13 ? mintHop : mintA,
      from_token_amount: "2",
      to_token_amount: "1000",
      price_from_in_usd: "100",
      price_to_in_usd: "0.10",
      is_anomalous: false,
    },
  }));

  const ohlcvByPool = {
    [poolA]: { baseAddress: mintA, candles: flatCandles },
    [poolB]: { baseAddress: mintB, candles: flatCandles },
    [poolHop]: { baseAddress: mintHop, candles: flatCandles },
  };
  const walletBalances = {
    data: {
      id: wallet,
      type: "wallet_balance",
      attributes: { wallet_address: wallet, total_value_usd: "0", total_holdings: 0, balances: [] },
    },
  };
  const sourceStatus = {
    pnl: "ok",
    trades: "ok",
    transfers: "ok",
    balances: "ok",
    ohlcvRequested: 3,
    ohlcvRequestedPools: [poolA, poolB, poolHop],
    ohlcvErroredPools: 0,
    ohlcvSkippedBudget: false,
  };

  // Case 1 & 4: Matching DEX buy legs (txBuy0 for HUMA, txMultiHopOlder for HOPX -> HUMB route) are excluded -> score stays 90
  const cleanDexReceive = simulateWalletCopyLatency({
    walletAddress: wallet,
    walletPnl: basePnl,
    walletTrades: { data: [...recent10, ...extraTrades] },
    walletTransfers: {
      data: [
        {
          id: "tf-buy-match",
          type: "transfer",
          attributes: {
            tx_hash: "txBuy0",
            block_timestamp: new Date((baseSec + 6 * 240 + 15) * 1_000).toISOString(),
            from_address: "PoolVault11111111111111111111111111111111111",
            to_address: wallet,
            token_address: mintA,
            amount: "1000",
            direction: "in",
          },
        },
        {
          id: "tf-multihop-match",
          type: "transfer",
          attributes: {
            tx_hash: "txMultiHopOlder",
            block_timestamp: new Date((baseSec - 14 * 300) * 1_000).toISOString(),
            from_address: "RouterHop11111111111111111111111111111111111",
            to_address: wallet,
            token_address: mintHop,
            amount: "1000",
            direction: "in",
          },
        },
      ],
    },
    walletBalances,
    ohlcvByPool,
    sourceStatus,
  });
  assert.equal(cleanDexReceive.transfers.inboundFundedSymbols.length, 0);
  assert.equal(cleanDexReceive.copyabilityScore, 90);
  assert.equal(cleanDexReceive.verdictTone, "green");

  // Case 2: Independent inbound transfers (different tx_hash) still trigger full -30 penalty (90 -> 60)
  const genuineFunded = simulateWalletCopyLatency({
    walletAddress: wallet,
    walletPnl: basePnl,
    walletTrades: { data: recent10 },
    walletTransfers: {
      data: [
        {
          id: "tf-indep-a",
          type: "transfer",
          attributes: {
            tx_hash: "txExternalDepositA",
            block_timestamp: new Date((baseSec + 20) * 1_000).toISOString(),
            from_address: "Funder11111111111111111111111111111111111111",
            to_address: wallet,
            token_address: mintA,
            amount: "1000",
            direction: "in",
          },
        },
        {
          id: "tf-indep-b",
          type: "transfer",
          attributes: {
            tx_hash: "txExternalDepositB",
            block_timestamp: new Date((baseSec + 25) * 1_000).toISOString(),
            from_address: "Funder11111111111111111111111111111111111111",
            to_address: wallet,
            token_address: mintB,
            amount: "1000",
            direction: "in",
          },
        },
      ],
    },
    walletBalances,
    ohlcvByPool,
    sourceStatus,
  });
  assert.equal(genuineFunded.transfers.inboundFundedSymbols.length, 2);
  assert.equal(genuineFunded.copyabilityScore, 60);

  // Case 3: Same tx_hash with different mint OR material excess (>1.01x) still triggers penalty
  const mismatchOrExcess = simulateWalletCopyLatency({
    walletAddress: wallet,
    walletPnl: basePnl,
    walletTrades: { data: recent10 },
    walletTransfers: {
      data: [
        {
          id: "tf-diff-mint",
          type: "transfer",
          attributes: {
            tx_hash: "txBuy0",
            block_timestamp: new Date((baseSec + 20) * 1_000).toISOString(),
            from_address: "Funder11111111111111111111111111111111111111",
            to_address: wallet,
            token_address: mintB,
            amount: "1000",
            direction: "in",
          },
        },
        {
          id: "tf-excess-amt",
          type: "transfer",
          attributes: {
            tx_hash: "txBuy0",
            block_timestamp: new Date((baseSec + 25) * 1_000).toISOString(),
            from_address: "Funder11111111111111111111111111111111111111",
            to_address: wallet,
            token_address: mintA,
            amount: "1500",
            direction: "in",
          },
        },
      ],
    },
    walletBalances,
    ohlcvByPool,
    sourceStatus,
  });
  assert.equal(mismatchOrExcess.transfers.inboundFundedSymbols.length, 2);
  assert.equal(mismatchOrExcess.copyabilityScore, 60);
});

test("V3.3 E3 & E2 & U3: buy-only exits are capped amber, 0-swap/unpriced wallets return null, and sub-cent precision differentiates drag", () => {
  const solMint = "So11111111111111111111111111111111111111112";
  const mint1 = "TokE3Mint11111111111111111111111111111111111";
  const mint2 = "TokE3Mint21111111111111111111111111111111111";
  const pool1 = "PoolE311111111111111111111111111111111111111";
  const pool2 = "PoolE321111111111111111111111111111111111111";
  const baseSec = 1_796_255_400;
  const flatCandles = Array.from({ length: 120 }, (_, m) => [
    baseSec + m * 60,
    0.1,
    0.1003,
    0.0998,
    0.1001,
    15_000,
  ]);
  const pnlMulti = (wallet, totalRealized, exTop1Second) => ({
    data: {
      id: wallet,
      type: "wallet_pnl",
      attributes: {
        wallet_address: wallet,
        total_realized_pnl_usd: String(totalRealized),
        total_unrealized_pnl_usd: "0",
        win_rate: 62,
        total_tokens: 4,
        networks: [],
        token_stats: [
          {
            network: "solana",
            address: mint1,
            name: "M1",
            symbol: "M1",
            decimals: 6,
            realized_pnl_usd: "30000",
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.1",
            average_sell_price_usd: "0.2",
            total_buy_count: 5,
            total_sell_count: 2,
            total_buy_token_amount: "100",
            total_sell_token_amount: "100",
            total_buy_usd: "100",
            total_sell_usd: "200",
          },
          {
            network: "solana",
            address: mint2,
            name: "M2",
            symbol: "M2",
            decimals: 6,
            realized_pnl_usd: String(exTop1Second),
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.1",
            average_sell_price_usd: "0.2",
            total_buy_count: 5,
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

  // E3: 10 buy / 0 sell / 10 priced / 2 mints must NOT get green 90
  const buyOnlyWallet = "BvovBuyOnly111111111111111111111111111111111";
  const buyOnlyRes = simulateWalletCopyLatency({
    walletAddress: buyOnlyWallet,
    walletPnl: pnlMulti(buyOnlyWallet, 50000, 20000),
    walletTrades: {
      data: Array.from({ length: 10 }, (_, idx) => {
        const isSecond = idx % 2 === 1;
        return {
          id: `e3-buy-${idx}`,
          type: "trade",
          attributes: {
            tx_hash: `txE3Buy${idx}`,
            block_number: 300 + idx,
            block_timestamp: new Date((baseSec + (9 - idx) * 420 + 15) * 1_000).toISOString(),
            tx_from_address: buyOnlyWallet,
            kind: "buy",
            volume_in_usd: "400",
            pool_address: isSecond ? pool2 : pool1,
            pool_dex: "meteora",
            from_token_address: solMint,
            to_token_address: isSecond ? mint2 : mint1,
            from_token_amount: "4",
            to_token_amount: "400",
            price_from_in_usd: "100",
            price_to_in_usd: "0.10",
            is_anomalous: false,
          },
        };
      }),
    },
    walletTransfers: { data: [] },
    walletBalances: {
      data: {
        id: buyOnlyWallet,
        type: "wallet_balance",
        attributes: { wallet_address: buyOnlyWallet, total_value_usd: "0", total_holdings: 0, balances: [] },
      },
    },
    ohlcvByPool: {
      [pool1]: { baseAddress: mint1, candles: flatCandles },
      [pool2]: { baseAddress: mint2, candles: flatCandles },
    },
    sourceStatus: {
      pnl: "ok",
      trades: "ok",
      transfers: "ok",
      balances: "ok",
      ohlcvRequested: 2,
      ohlcvRequestedPools: [pool1, pool2],
      ohlcvErroredPools: 0,
      ohlcvSkippedBudget: false,
    },
  });
  assert.equal(buyOnlyRes.cadence.buyTxCount, 10);
  assert.equal(buyOnlyRes.cadence.sellTxCount, 0);
  assert.equal(buyOnlyRes.cadence.isExitUnverified, true);
  assert.equal(buyOnlyRes.verdictTone, "amber");
  assert.ok(buyOnlyRes.copyabilityScore !== null && buyOnlyRes.copyabilityScore <= 68);
  assert.equal(buyOnlyRes.verdictLabel, "Exit Unverified · Verify Before Copying");
  assert.equal(
    buyOnlyRes.preCopyChecks.cadenceAndFunding.headline,
    "Exit unverified (0 measured sells)"
  );

  const relayerDummy = simulateWalletCopyLatency({
    walletAddress: "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
    walletPnl: pnlMulti("AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51", 5000000, 1000000),
    walletTrades: { data: [] },
    walletTransfers: { data: [] },
    walletBalances: null,
    ohlcvByPool: {},
  });
  const buyOnlyCompare = rankComparedWallets([buyOnlyRes, relayerDummy], 30);
  assert.ok(!/Only clean copyable candidate/i.test(buyOnlyCompare.winnerReason));

  // E2 Case 1: 0 swaps + -$40K ex-Top1 -> null score, neutral, Historical Only
  const zeroSwapWallet = "7YxsZeroSwap11111111111111111111111111111111";
  const zeroSwapRes = simulateWalletCopyLatency({
    walletAddress: zeroSwapWallet,
    walletPnl: pnlMulti(zeroSwapWallet, -10000, -40000),
    walletTrades: { data: [] },
    walletTransfers: { data: [] },
    walletBalances: {
      data: {
        id: zeroSwapWallet,
        type: "wallet_balance",
        attributes: { wallet_address: zeroSwapWallet, total_value_usd: "0", total_holdings: 0, balances: [] },
      },
    },
    ohlcvByPool: {},
    sourceStatus: { pnl: "ok", trades: "ok", transfers: "ok", balances: "ok" },
  });
  assert.equal(zeroSwapRes.copyabilityScore, null);
  assert.equal(zeroSwapRes.verdictTone, "neutral");
  assert.equal(
    zeroSwapRes.verdictLabel,
    "Current copyability unavailable · Historical Only"
  );
  assert.equal(zeroSwapRes.exTop1.realizedPnlExTop1Usd, -40000);
  assert.ok(
    zeroSwapRes.coverage.missingSources.some((s) => /No recent swaps/i.test(s))
  );

  // E2 Case 2: 10 valid swaps with 0 priced candles -> accurate unpriced message (NOT "0 swaps")
  const unpricedWallet = "4UkDUnpriced11111111111111111111111111111111";
  const unpricedRes = simulateWalletCopyLatency({
    walletAddress: unpricedWallet,
    walletPnl: pnlMulti(unpricedWallet, 40000, 10000),
    walletTrades: {
      data: Array.from({ length: 10 }, (_, idx) => ({
        id: `unpriced-${idx}`,
        type: "trade",
        attributes: {
          tx_hash: `txUnpriced${idx}`,
          block_number: 400 + idx,
          block_timestamp: new Date((baseSec + idx * 600) * 1_000).toISOString(),
          tx_from_address: unpricedWallet,
          kind: "buy",
          volume_in_usd: "0",
          pool_address: pool1,
          pool_dex: "meteora",
          from_token_address: solMint,
          to_token_address: mint1,
          from_token_amount: "1",
          to_token_amount: "100",
          price_from_in_usd: "0",
          price_to_in_usd: "0",
          is_anomalous: false,
        },
      })),
    },
    walletTransfers: { data: [] },
    walletBalances: {
      data: {
        id: unpricedWallet,
        type: "wallet_balance",
        attributes: { wallet_address: unpricedWallet, total_value_usd: "0", total_holdings: 0, balances: [] },
      },
    },
    ohlcvByPool: {},
    sourceStatus: { pnl: "ok", trades: "ok", transfers: "ok", balances: "ok" },
  });
  assert.equal(unpricedRes.copyabilityScore, null);
  assert.equal(unpricedRes.verdictTone, "neutral");
  assert.equal(
    unpricedRes.verdictLabel,
    "Current copyability unavailable · Historical Only"
  );
  assert.ok(
    unpricedRes.coverage.missingSources.some((s) =>
      /Recent swaps found, execution price unavailable/i.test(s)
    )
  );
  assert.ok(
    !unpricedRes.coverage.missingSources.some((s) => /0 swaps/i.test(s))
  );

  // U3 Precision: distinct prices despite small sub-cent differences
  assert.notEqual(
    forensics.formatTokenPriceUsd(0.00033539),
    forensics.formatTokenPriceUsd(0.00034354)
  );
  assert.equal(forensics.formatTokenPriceUsd(0.00033539), "$0.00033539");
  assert.equal(forensics.formatTokenPriceUsd(0.00034354), "$0.00034354");
  assert.equal(forensics.formatTokenPriceUsd(0.0000000214), "$0.0000000214");
});

test("V3.3 Closure P1: E1 ignores anomalous & duplicate-ID credits, E3 caps horizon with 0 modeled sells in Compare", () => {
  const wallet = "ClosureRegress1111111111111111111111111111111";
  const solMint = "So11111111111111111111111111111111111111112";
  const mintA = "TokClosA111111111111111111111111111111111111";
  const mintB = "TokClosB111111111111111111111111111111111111";
  const poolA = "PoolClosA11111111111111111111111111111111111";
  const poolB = "PoolClosB11111111111111111111111111111111111";
  const baseSec = 1_796_255_400;

  // Build candles so first 10 buys+sells span >1h and are covered at +10s/+30s, while SELL trades miss +60s/+180s candles
  const candles = [];
  for (let m = 0; m < 120; m += 1) {
    // Skip +60/+180 candles after sell minutes (idx 0..3 -> offsets 9*420, 8*420, 7*420, 6*420)
    const sec = baseSec + m * 60;
    const isSellPlus1Or3 =
      sec === baseSec + 9 * 420 + 60 ||
      sec === baseSec + 9 * 420 + 180 ||
      sec === baseSec + 8 * 420 + 60 ||
      sec === baseSec + 8 * 420 + 180 ||
      sec === baseSec + 7 * 420 + 60 ||
      sec === baseSec + 7 * 420 + 180 ||
      sec === baseSec + 6 * 420 + 60 ||
      sec === baseSec + 6 * 420 + 180;
    if (!isSellPlus1Or3) {
      candles.push([sec, 0.1, 0.1003, 0.0998, 0.1001, 15_000]);
    }
  }

  const pnlObj = {
    data: {
      id: wallet,
      type: "wallet_pnl",
      attributes: {
        wallet_address: wallet,
        total_realized_pnl_usd: "45000",
        total_unrealized_pnl_usd: "0",
        win_rate: 60,
        total_tokens: 4,
        networks: [],
        token_stats: [
          {
            network: "solana",
            address: mintA,
            name: "CA",
            symbol: "CA",
            decimals: 6,
            realized_pnl_usd: "25000",
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.10",
            average_sell_price_usd: "0.15",
            total_buy_count: 5,
            total_sell_count: 5,
            total_buy_token_amount: "1000",
            total_sell_token_amount: "1000",
            total_buy_usd: "100",
            total_sell_usd: "150",
          },
          {
            network: "solana",
            address: mintB,
            name: "CB",
            symbol: "CB",
            decimals: 6,
            realized_pnl_usd: "20000",
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.10",
            average_sell_price_usd: "0.15",
            total_buy_count: 5,
            total_sell_count: 5,
            total_buy_token_amount: "1000",
            total_sell_token_amount: "1000",
            total_buy_usd: "100",
            total_sell_usd: "150",
          },
        ],
      },
    },
  };

  // 10 valid swaps: 4 sells (newest, at offsets 9..6 * 240) + 6 buys (offsets 5..0 * 240)
  // Note buys at offsets 5..0*240: make sure idx=4..5 (+4*240/+5*240) stay full candles
  const makeTrade = (id, txHash, idx, kind, mint, toAmt, isAnomalous = false) => ({
    id,
    type: "trade",
    attributes: {
      tx_hash: txHash,
      block_number: 400 + idx,
      block_timestamp: new Date((baseSec + (9 - idx) * 420 + 5) * 1_000).toISOString(),
      tx_from_address: wallet,
      kind,
      volume_in_usd: "500",
      pool_address: mint === mintB ? poolB : poolA,
      pool_dex: "meteora",
      from_token_address: kind === "sell" ? mint : solMint,
      to_token_address: kind === "sell" ? solMint : mint,
      from_token_amount: kind === "sell" ? String(toAmt) : "5",
      to_token_amount: kind === "sell" ? "5" : String(toAmt),
      price_from_in_usd: kind === "sell" ? "0.10" : "100",
      price_to_in_usd: kind === "sell" ? "100" : "0.10",
      is_anomalous: isAnomalous,
    },
  });

  const valid10 = [
    makeTrade("s0", "txS0", 0, "sell", mintA, 500),
    makeTrade("s1", "txS1", 1, "sell", mintB, 500),
    makeTrade("s2", "txS2", 2, "sell", mintA, 500),
    makeTrade("s3", "txS3", 3, "sell", mintB, 500),
    makeTrade("b0", "txB0", 12, "buy", mintA, 500),
    makeTrade("b1", "txB1", 13, "buy", mintB, 500),
    makeTrade("b2", "txB2", 14, "buy", mintA, 500),
    makeTrade("b3", "txB3", 15, "buy", mintB, 500),
    makeTrade("b4", "txB4", 16, "buy", mintA, 500),
    makeTrade("b5", "txB5", 17, "buy", mintB, 500),
  ];
  // Adjust timestamps of b0..b5 to use clean positive baseSec offsets (baseSec + k*420 where k=0..5 -> indices 9..4)
  for (let i = 4; i < 10; i += 1) {
    valid10[i].attributes.block_timestamp = new Date((baseSec + (9 - i) * 420 + 5) * 1_000).toISOString();
  }
  // Ensure buy mint offsets 5..0 do not overlap with skipped sell candles (sell candles skip +60/+180 of 9*420, 8*420, 7*420, 6*420):
  // Since 5*420 + 180 = 2280 < 6*420 = 2520 -> zero overlap!

  const runWithTransfersAndTrades = (tradesList, transfersList) =>
    simulateWalletCopyLatency({
      walletAddress: wallet,
      walletPnl: pnlObj,
      walletTrades: { data: tradesList },
      walletTransfers: { data: transfersList },
      walletBalances: {
        data: {
          id: wallet,
          type: "wallet_balance",
          attributes: { wallet_address: wallet, total_value_usd: "0", total_holdings: 0, balances: [] },
        },
      },
      ohlcvByPool: {
        [poolA]: { baseAddress: mintA, candles },
        [poolB]: { baseAddress: mintB, candles },
      },
      sourceStatus: {
        pnl: "ok",
        trades: "ok",
        transfers: "ok",
        balances: "ok",
        ohlcvRequested: 2,
        ohlcvRequestedPools: [poolA, poolB],
        ohlcvErroredPools: 0,
        ohlcvSkippedBudget: false,
      },
    });

  // P1-1a: Duplicate trade item ID (same id "b0", amount 500) must NOT double credit against inbound 750 -> leaves 250 unexplained (>=5% of 1000 sold) -> score 75, NOT 90
  const transfer750 = [
    {
      id: "tf-in-750",
      type: "transfer",
      attributes: {
        tx_hash: "txB0",
        block_timestamp: new Date((baseSec + 5 * 420 + 5) * 1_000).toISOString(),
        from_address: "Sender1111111111111111111111111111111111111",
        to_address: wallet,
        token_address: mintA,
        amount: "750",
        direction: "in",
      },
    },
  ];
  const dupTradeRes = runWithTransfersAndTrades([valid10[4], ...valid10], transfer750);
  assert.equal(dupTradeRes.transfers.inboundFundedSymbols.length, 1);
  assert.equal(dupTradeRes.copyabilityScore, 75);

  // Separate multi-hop leg with distinct item ID ("b0-leg2", 250) summing to 750 IS legitimately credited -> 90
  const distinctLeg = makeTrade("b0-leg2", "txB0", 4, "buy", mintA, 250);
  distinctLeg.attributes.block_timestamp = valid10[4].attributes.block_timestamp;
  const distinctLegRes = runWithTransfersAndTrades([distinctLeg, ...valid10], transfer750);
  assert.equal(distinctLegRes.transfers.inboundFundedSymbols.length, 0);
  assert.equal(distinctLegRes.copyabilityScore, 90);

  // P1-1b: Anomalous DEX buy trades matching inbound transfers must NOT erase funding penalty (both anomalous & omitted -> 60)
  const anomA = makeTrade("anom-a", "txAnomA", 4, "buy", mintA, 1000, true);
  const anomB = makeTrade("anom-b", "txAnomB", 5, "buy", mintB, 1000, true);
  const twoInbounds = [
    {
      id: "tf-anom-a",
      type: "transfer",
      attributes: {
        tx_hash: "txAnomA",
        block_timestamp: new Date((baseSec + 20) * 1_000).toISOString(),
        from_address: "Funder1111111111111111111111111111111111111",
        to_address: wallet,
        token_address: mintA,
        amount: "1000",
        direction: "in",
      },
    },
    {
      id: "tf-anom-b",
      type: "transfer",
      attributes: {
        tx_hash: "txAnomB",
        block_timestamp: new Date((baseSec + 25) * 1_000).toISOString(),
        from_address: "Funder1111111111111111111111111111111111111",
        to_address: wallet,
        token_address: mintB,
        amount: "1000",
        direction: "in",
      },
    },
  ];
  const anomRes = runWithTransfersAndTrades([...valid10, anomA, anomB], twoInbounds);
  const omittedRes = runWithTransfersAndTrades(valid10, twoInbounds);
  assert.equal(anomRes.transfers.inboundFundedSymbols.length, 2);
  assert.equal(anomRes.copyabilityScore, 60);
  assert.equal(omittedRes.copyabilityScore, 60);

  // P1-2: In clean wallet (6 buys + 4 sells), +30s has 4 modeled sells -> 90 green; at +3m (0 modeled sells), Compare caps <=68 amber & no "Only clean"
  const cleanHorizonWallet = runWithTransfersAndTrades(valid10, []);
  assert.equal(cleanHorizonWallet.copyabilityScore, 90);
  assert.equal(cleanHorizonWallet.verdictTone, "green");
  assert.equal(cleanHorizonWallet.latencyPresets.find((p) => p.delaySec === 30)?.sellModeledCount, 4);
  assert.equal(cleanHorizonWallet.latencyPresets.find((p) => p.delaySec === 180)?.sellModeledCount, 0);

  const relayerCmp = simulateWalletCopyLatency({
    walletAddress: "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
    walletPnl: pnlObj,
    walletTrades: { data: [] },
    walletTransfers: { data: [] },
    walletBalances: null,
    ohlcvByPool: {},
  });
  const cmpAt30 = rankComparedWallets([cleanHorizonWallet, relayerCmp], 30);
  assert.equal(cmpAt30.entries[0].effectiveTone, "green");
  assert.match(cmpAt30.winnerReason, /Only clean copyable candidate/i);

  const cmpAt180 = rankComparedWallets([cleanHorizonWallet, relayerCmp], 180);
  assert.equal(cmpAt180.entries[0].effectiveTone, "amber");
  assert.ok(cmpAt180.entries[0].delayAdjustedScore !== null && cmpAt180.entries[0].delayAdjustedScore <= 68);
  assert.equal(cmpAt180.entries[0].verdictLabel, "Exit Unverified · Verify Before Copying");
  assert.ok(!/Only clean copyable candidate/i.test(cmpAt180.winnerReason));
});

test("F4: rpcMintCheck overrides stale CoinGecko mint_authority=yes when System Program authority is burned", () => {
  const ponkeRes = summarizeTokenAudit({
    tokenAddress: "5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC",
    tokenOverview: {
      data: {
        id: "solana_5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC",
        type: "token",
        attributes: {
          address: "5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC",
          name: "PONKE",
          symbol: "PONKE",
          price_usd: "0.05",
          total_reserve_in_usd: "250000",
        },
      },
    },
    tokenInfo: {
      data: {
        id: "solana_5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC",
        type: "token",
        attributes: {
          mint_authority: "yes",
          freeze_authority: "no",
        },
      },
    },
    topHolders: null,
    topTraders: null,
    rpcMintCheck: { mintAuthorityPresent: false, freezeAuthorityPresent: false },
  });

  assert.equal(ponkeRes.safety.mintAuthority, "no");
  assert.equal(ponkeRes.safety.freezeAuthority, "no");
  assert.notEqual(
    ponkeRes.preBuyChecks.cloneAndLiquidity.headline,
    "Contract authority risk (mint/freeze active)"
  );
});

test("TKT-01022 P1: missing/undefined RPC authority preserves CoinGecko yes/yes warning while explicit false revokes", () => {
  const baseParams = {
    tokenAddress: "5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC",
    tokenOverview: {
      data: {
        id: "solana_5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC",
        type: "token",
        attributes: {
          address: "5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC",
          name: "TEST",
          symbol: "TEST",
          price_usd: "0.05",
          total_reserve_in_usd: "250000",
        },
      },
    },
    tokenInfo: {
      data: {
        id: "solana_5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC",
        type: "token",
        attributes: {
          mint_authority: "yes",
          freeze_authority: "yes",
        },
      },
    },
    topHolders: null,
    topTraders: null,
  };

  const missingRpcAuth = summarizeTokenAudit({
    ...baseParams,
    rpcMintCheck: { mintAuthorityPresent: undefined, freezeAuthorityPresent: undefined },
  });
  assert.equal(missingRpcAuth.safety.mintAuthority, "yes");
  assert.equal(missingRpcAuth.safety.freezeAuthority, "yes");
  assert.equal(
    missingRpcAuth.preBuyChecks.cloneAndLiquidity.headline,
    "Contract authority risk (mint/freeze active)"
  );

  const explicitNullRpc = summarizeTokenAudit({
    ...baseParams,
    rpcMintCheck: { mintAuthorityPresent: false, freezeAuthorityPresent: false },
  });
  assert.equal(explicitNullRpc.safety.mintAuthority, "no");
  assert.equal(explicitNullRpc.safety.freezeAuthority, "no");
  assert.notEqual(
    explicitNullRpc.preBuyChecks.cloneAndLiquidity.headline,
    "Contract authority risk (mint/freeze active)"
  );

  const explicitActiveRpc = summarizeTokenAudit({
    ...baseParams,
    rpcMintCheck: { mintAuthorityPresent: true, freezeAuthorityPresent: true },
  });
  assert.equal(explicitActiveRpc.safety.mintAuthority, "yes");
  assert.equal(explicitActiveRpc.safety.freezeAuthority, "yes");
  assert.equal(
    explicitActiveRpc.preBuyChecks.cloneAndLiquidity.headline,
    "Contract authority risk (mint/freeze active)"
  );
});

test("Path 2 live guards: <1h multi-token burst (BvovJ-style 1B/5S in 2m) and >=5% buy-entry drag (E5KPz-style) cap <=68 amber", () => {
  const solMint = "So11111111111111111111111111111111111111112";
  const mintA = "TokGuardA11111111111111111111111111111111111";
  const mintB = "TokGuardB11111111111111111111111111111111111";
  const poolA = "PoolGuardA1111111111111111111111111111111111";
  const poolB = "PoolGuardB1111111111111111111111111111111111";
  const baseSec = 1_796_255_400;

  // Flat candles spanning 4 hours
  const flatCandles = Array.from({ length: 240 }, (_, m) => [
    baseSec + m * 60,
    0.1,
    0.1002,
    0.0998,
    0.1,
    25_000,
  ]);

  const makePnl = (addr) => ({
    data: {
      id: addr,
      type: "wallet_pnl",
      attributes: {
        wallet_address: addr,
        total_realized_pnl_usd: "42000",
        total_unrealized_pnl_usd: "0",
        win_rate: 62,
        total_tokens: 4,
        networks: [],
        token_stats: [
          {
            network: "solana",
            address: mintA,
            name: "GA",
            symbol: "GA",
            decimals: 6,
            realized_pnl_usd: "22000",
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.10",
            average_sell_price_usd: "0.15",
            total_buy_count: 4,
            total_sell_count: 4,
            total_buy_token_amount: "1000",
            total_sell_token_amount: "1000",
            total_buy_usd: "100",
            total_sell_usd: "150",
          },
          {
            network: "solana",
            address: mintB,
            name: "GB",
            symbol: "GB",
            decimals: 6,
            realized_pnl_usd: "20000",
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.10",
            average_sell_price_usd: "0.15",
            total_buy_count: 4,
            total_sell_count: 4,
            total_buy_token_amount: "1000",
            total_sell_token_amount: "1000",
            total_buy_usd: "100",
            total_sell_usd: "150",
          },
        ],
      },
    },
  });

  // Case 1: BvovJ-style — 6 swaps across 2 tokens inside 2 minutes (1 buy / 5 sells) MUST cap <= 68 amber Narrow Sample
  const bvovAddr = "BvovGuard11111111111111111111111111111111111";
  const bvovTrades = [0, 1, 2, 3, 4, 5].map((i) => ({
    id: `bv-${i}`,
    type: "trade",
    attributes: {
      tx_hash: `bvTx${i}`,
      block_number: 100 + i,
      block_timestamp: new Date((baseSec + i * 24 + 5) * 1_000).toISOString(),
      tx_from_address: bvovAddr,
      kind: i === 0 ? "buy" : "sell",
      volume_in_usd: "250",
      pool_address: i % 2 === 0 ? poolA : poolB,
      pool_dex: "meteora",
      from_token_address: i === 0 ? solMint : i % 2 === 0 ? mintA : mintB,
      to_token_address: i === 0 ? mintA : solMint,
      from_token_amount: i === 0 ? "2.5" : "250",
      to_token_amount: i === 0 ? "250" : "2.5",
      price_from_in_usd: i === 0 ? "100" : "0.10",
      price_to_in_usd: i === 0 ? "0.10" : "100",
      is_anomalous: false,
    },
  }));
  const bvovRes = simulateWalletCopyLatency({
    walletAddress: bvovAddr,
    walletPnl: makePnl(bvovAddr),
    walletTrades: { data: bvovTrades },
    walletTransfers: { data: [] },
    walletBalances: { data: { id: bvovAddr, type: "wallet_balance", attributes: { wallet_address: bvovAddr, total_value_usd: "0", total_holdings: 0, balances: [] } } },
    ohlcvByPool: {
      [poolA]: { baseAddress: mintA, candles: flatCandles },
      [poolB]: { baseAddress: mintB, candles: flatCandles },
    },
    sourceStatus: { pnl: "ok", trades: "ok", transfers: "ok", balances: "ok", ohlcvRequested: 2, ohlcvRequestedPools: [poolA, poolB], ohlcvErroredPools: 0, ohlcvSkippedBudget: false },
  });
  assert.equal(bvovRes.cadence.isSmallRecentSample, true);
  assert.equal(bvovRes.verdictTone, "amber");
  assert.ok(bvovRes.copyabilityScore !== null && bvovRes.copyabilityScore <= 68);
  assert.equal(bvovRes.verdictLabel, "Narrow Sample · Verify Before Copying");

  // Case 2: E5KPz-style — >1h span, 2 buys (-12% drag each) + 8 flat sells (overall median ~-0.35%) MUST cap <=68 amber High Entry Drag
  const ekAddr = "E5kpGuard11111111111111111111111111111111111";
  const spikedCandles = flatCandles.map((c, m) => {
    // Buys happen at minute 10 and minute 30 -> spike high on +1m candle (minutes 11 and 31) so buy drag > 10%
    if (m === 11 || m === 31) {
      return [c[0], 0.1, 0.125, 0.1, 0.115, 25_000];
    }
    return c;
  });
  const ekTrades = [
    // 2 buys at minutes 10 and 30
    ...[10, 30].map((m, i) => ({
      id: `ek-b-${i}`,
      type: "trade",
      attributes: {
        tx_hash: `ekBuy${i}`,
        block_number: 200 + i,
        block_timestamp: new Date((baseSec + m * 60 + 10) * 1_000).toISOString(),
        tx_from_address: ekAddr,
        kind: "buy",
        volume_in_usd: "400",
        pool_address: i === 0 ? poolA : poolB,
        pool_dex: "meteora",
        from_token_address: solMint,
        to_token_address: i === 0 ? mintA : mintB,
        from_token_amount: "4",
        to_token_amount: "400",
        price_from_in_usd: "100",
        price_to_in_usd: "0.10",
        is_anomalous: false,
      },
    })),
    // 8 sells across minutes 50..190 (20 min apart) on flat candles
    ...Array.from({ length: 8 }, (_, i) => {
      const m = 50 + i * 20;
      return {
        id: `ek-s-${i}`,
        type: "trade",
        attributes: {
          tx_hash: `ekSell${i}`,
          block_number: 210 + i,
          block_timestamp: new Date((baseSec + m * 60 + 10) * 1_000).toISOString(),
          tx_from_address: ekAddr,
          kind: "sell",
          volume_in_usd: "400",
          pool_address: i % 2 === 0 ? poolA : poolB,
          pool_dex: "meteora",
          from_token_address: i % 2 === 0 ? mintA : mintB,
          to_token_address: solMint,
          from_token_amount: "400",
          to_token_amount: "4",
          price_from_in_usd: "0.10",
          price_to_in_usd: "100",
          is_anomalous: false,
        },
      };
    }),
  ];
  const ekRes = simulateWalletCopyLatency({
    walletAddress: ekAddr,
    walletPnl: makePnl(ekAddr),
    walletTrades: { data: ekTrades },
    walletTransfers: { data: [] },
    walletBalances: { data: { id: ekAddr, type: "wallet_balance", attributes: { wallet_address: ekAddr, total_value_usd: "0", total_holdings: 0, balances: [] } } },
    ohlcvByPool: {
      [poolA]: { baseAddress: mintA, candles: spikedCandles },
      [poolB]: { baseAddress: mintB, candles: spikedCandles },
    },
    sourceStatus: { pnl: "ok", trades: "ok", transfers: "ok", balances: "ok", ohlcvRequested: 2, ohlcvRequestedPools: [poolA, poolB], ohlcvErroredPools: 0, ohlcvSkippedBudget: false },
  });
  const ekP30 = ekRes.latencyPresets.find((p) => p.delaySec === 30);
  assert.ok((ekP30?.buyMedianDragBps ?? 0) >= 500, "Buy median drag should be >=500 bps");
  assert.ok((ekP30?.medianDragBps ?? 999) < 275, "Overall median drag still looks low (<275 bps)");
  assert.equal(ekRes.cadence.isHighEntryDrag, true);
  assert.equal(ekRes.verdictTone, "amber");
  assert.ok(ekRes.copyabilityScore !== null && ekRes.copyabilityScore <= 68);
  assert.equal(ekRes.verdictLabel, "High Entry Drag · Verify Before Copying");

  const cmpEk = rankComparedWallets([ekRes, bvovRes], 60);
  assert.equal(cmpEk.entries[0].effectiveTone, "amber");
  assert.ok(cmpEk.entries[0].delayAdjustedScore !== null && cmpEk.entries[0].delayAdjustedScore <= 68);
});

test("May P1 & August mutation guards: <2 modeled buys, short-span alone, too-few-buys alone, and Compare horizon caps", () => {
  const solMint = "So11111111111111111111111111111111111111112";
  const poolA = "PoolModA111111111111111111111111111111111111";
  const poolB = "PoolModB111111111111111111111111111111111111";
  const mintA = "MintModA111111111111111111111111111111111111";
  const mintB = "MintModB111111111111111111111111111111111111";
  const baseSec = 1_796_255_400;

  // Flat 240-minute candle grid starting at baseSec (trades strictly BEFORE baseSec get null 1m candles)
  const flatCandles = Array.from({ length: 240 }, (_, m) => [
    baseSec + m * 60,
    0.1,
    0.1005,
    0.0998,
    0.1002,
    25_000,
  ]);

  const makePnl = (walletAddress) => ({
    data: {
      id: walletAddress,
      type: "wallet_pnl",
      attributes: {
        wallet_address: walletAddress,
        total_realized_pnl_usd: "65000",
        total_unrealized_pnl_usd: "2500",
        total_tokens: 18,
        win_rate: 68,
        networks: [],
        token_stats: [
          {
            network: "solana",
            address: mintA,
            name: "TOKA",
            symbol: "TOKA",
            decimals: 6,
            realized_pnl_usd: "35000",
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.10",
            average_sell_price_usd: "0.15",
            total_buy_count: 10,
            total_sell_count: 10,
            total_buy_token_amount: "1000",
            total_sell_token_amount: "1000",
            total_buy_usd: "100",
            total_sell_usd: "150",
          },
          {
            network: "solana",
            address: mintB,
            name: "TOKB",
            symbol: "TOKB",
            decimals: 6,
            realized_pnl_usd: "30000",
            unrealized_pnl_usd: "0",
            average_buy_price_usd: "0.10",
            average_sell_price_usd: "0.15",
            total_buy_count: 10,
            total_sell_count: 10,
            total_buy_token_amount: "1000",
            total_sell_token_amount: "1000",
            total_buy_usd: "100",
            total_sell_usd: "150",
          },
        ],
      },
    },
  });

  const makeTrade = (addr, id, idx, kind, tsSec, usePoolB) => ({
    id,
    type: "trade",
    attributes: {
      tx_hash: `${id}-tx-${idx}`,
      block_number: 500 + idx,
      block_timestamp: new Date(tsSec * 1_000).toISOString(),
      tx_from_address: addr,
      kind,
      volume_in_usd: "300",
      pool_address: usePoolB ? poolB : poolA,
      pool_dex: "meteora",
      from_token_address: kind === "buy" ? solMint : usePoolB ? mintB : mintA,
      to_token_address: kind === "buy" ? (usePoolB ? mintB : mintA) : solMint,
      from_token_amount: kind === "buy" ? "3" : "300",
      to_token_amount: kind === "buy" ? "300" : "3",
      price_from_in_usd: kind === "buy" ? "100" : "0.10",
      price_to_in_usd: kind === "buy" ? "0.10" : "100",
      is_anomalous: false,
    },
  });

  const runSim = (addr, trades) =>
    simulateWalletCopyLatency({
      walletAddress: addr,
      walletPnl: makePnl(addr),
      walletTrades: { data: trades },
      walletTransfers: { data: [] },
      walletBalances: { data: { id: addr, type: "wallet_balance", attributes: { wallet_address: addr, total_value_usd: "0", total_holdings: 0, balances: [] } } },
      ohlcvByPool: {
        [poolA]: { baseAddress: mintA, candles: flatCandles },
        [poolB]: { baseAddress: mintB, candles: flatCandles },
      },
      sourceStatus: { pnl: "ok", trades: "ok", transfers: "ok", balances: "ok", ohlcvRequested: 2, ohlcvRequestedPools: [poolA, poolB], ohlcvErroredPools: 0, ohlcvSkippedBudget: false },
    });

  // May P1 Case A: 5 unmodeled buys (before candle start) + 4 modeled sells (>=40% fill coverage, >1h span, 2 tokens) => MUST cap amber <=68
  const p1ZeroAddr = "MayP1ZeroModeledBuys111111111111111111111111";
  const p1ZeroTrades = [
    ...[0, 1, 2, 3, 4].map((i) => makeTrade(p1ZeroAddr, `p0-b-${i}`, i, "buy", baseSec - (60 - i * 10) * 60 + 10, i % 2 === 1)),
    ...[0, 1, 2, 3].map((i) => makeTrade(p1ZeroAddr, `p0-s-${i}`, 10 + i, "sell", baseSec + (30 + i * 35) * 60 + 10, i % 2 === 1)),
  ];
  const p1ZeroRes = runSim(p1ZeroAddr, p1ZeroTrades);
  assert.equal(p1ZeroRes.latencyPresets.find((p) => p.delaySec === 30)?.buyModeledCount, 0);
  assert.equal(p1ZeroRes.cadence.isSmallRecentSample, true);
  assert.equal(p1ZeroRes.verdictTone, "amber");
  assert.ok(p1ZeroRes.copyabilityScore !== null && p1ZeroRes.copyabilityScore <= 68);
  assert.equal(p1ZeroRes.verdictLabel, "Narrow Sample · Verify Before Copying");

  // May P1 Case B: 4 unmodeled buys + 1 modeled buy + 4 modeled sells => MUST cap amber <=68
  const p1OneAddr = "MayP1OneModeledBuy1111111111111111111111111";
  const p1OneTrades = [
    ...[0, 1, 2, 3].map((i) => makeTrade(p1OneAddr, `p1-b-${i}`, i, "buy", baseSec - (60 - i * 10) * 60 + 10, i % 2 === 1)),
    makeTrade(p1OneAddr, "p1-b-mod", 4, "buy", baseSec + 10 * 60 + 10, false),
    ...[0, 1, 2, 3].map((i) => makeTrade(p1OneAddr, `p1-s-${i}`, 10 + i, "sell", baseSec + (30 + i * 35) * 60 + 10, i % 2 === 1)),
  ];
  const p1OneRes = runSim(p1OneAddr, p1OneTrades);
  assert.equal(p1OneRes.latencyPresets.find((p) => p.delaySec === 30)?.buyModeledCount, 1);
  assert.equal(p1OneRes.cadence.isSmallRecentSample, true);
  assert.equal(p1OneRes.verdictTone, "amber");
  assert.ok(p1OneRes.copyabilityScore !== null && p1OneRes.copyabilityScore <= 68);

  // Control: 3 unmodeled buys + 2 modeled buys + 4 modeled sells => >=2 modeled buys => MUST stay green
  const p1TwoAddr = "MayP1TwoModeledBuys1111111111111111111111111";
  const p1TwoTrades = [
    ...[0, 1, 2].map((i) => makeTrade(p1TwoAddr, `p2-b-${i}`, i, "buy", baseSec - (60 - i * 10) * 60 + 10, i % 2 === 1)),
    makeTrade(p1TwoAddr, "p2-b-mod0", 3, "buy", baseSec + 10 * 60 + 10, false),
    makeTrade(p1TwoAddr, "p2-b-mod1", 4, "buy", baseSec + 25 * 60 + 10, true),
    ...[0, 1, 2, 3].map((i) => makeTrade(p1TwoAddr, `p2-s-${i}`, 10 + i, "sell", baseSec + (45 + i * 35) * 60 + 10, i % 2 === 1)),
  ];
  const p1TwoRes = runSim(p1TwoAddr, p1TwoTrades);
  assert.equal(p1TwoRes.latencyPresets.find((p) => p.delaySec === 30)?.buyModeledCount, 2);
  assert.equal(p1TwoRes.cadence.isSmallRecentSample, false);
  assert.equal(p1TwoRes.verdictTone, "green");
  assert.equal(p1TwoRes.verdictLabel, "Copyable Cadence");

  // August Mutation #1: short-span alone (<1h, >=5 txs, 2 tokens, 3 modeled buys, no burst) => MUST cap amber <=68
  const shortAddr = "AugShortSpanAlone11111111111111111111111111";
  const shortTrades = [0, 1, 2, 3, 4, 5].map((i) =>
    makeTrade(shortAddr, `ss-${i}`, i, i % 2 === 0 ? "buy" : "sell", baseSec + (10 + i * 7) * 60 + 10, i % 2 === 1)
  );
  const shortRes = runSim(shortAddr, shortTrades);
  assert.equal(shortRes.cadence.hasBurst, false);
  assert.equal(shortRes.cadence.distinctTokenCount, 2);
  assert.equal(shortRes.cadence.buyTxCount, 3);
  assert.equal(shortRes.cadence.isSmallRecentSample, true);
  assert.equal(shortRes.verdictTone, "amber");
  assert.ok(shortRes.copyabilityScore !== null && shortRes.copyabilityScore <= 68);

  // August Mutation #2: too-few-buys alone (1 observed buy + 5 sells across 2h+, 2 tokens) => MUST cap amber <=68
  const oneBuyAddr = "AugTooFewBuysAlone1111111111111111111111111";
  const oneBuyTrades = [0, 1, 2, 3, 4, 5].map((i) =>
    makeTrade(oneBuyAddr, `ob-${i}`, i, i === 0 ? "buy" : "sell", baseSec + (15 + i * 30) * 60 + 10, i % 2 === 1)
  );
  const oneBuyRes = runSim(oneBuyAddr, oneBuyTrades);
  assert.equal(oneBuyRes.cadence.buyTxCount, 1);
  assert.equal(oneBuyRes.cadence.isSmallRecentSample, true);
  assert.equal(oneBuyRes.verdictTone, "amber");
  assert.ok(oneBuyRes.copyabilityScore !== null && oneBuyRes.copyabilityScore <= 68);

  // August Mutation #3: Compare horizon caps when +30s is green, +60s has >=5% buy drag OR <2 modeled buys
  const baseGreen = JSON.parse(JSON.stringify(p1TwoRes));
  baseGreen.walletAddress = "HorizonDragCap11111111111111111111111111111";
  const p60Drag = baseGreen.latencyPresets.find((p) => p.delaySec === 60);
  p60Drag.buyMedianDragBps = 620;
  p60Drag.buyModeledCount = 2;
  const cmpHorizonDrag = rankComparedWallets([baseGreen], 60);
  assert.equal(cmpHorizonDrag.entries[0].effectiveTone, "amber");
  assert.ok(cmpHorizonDrag.entries[0].delayAdjustedScore !== null && cmpHorizonDrag.entries[0].delayAdjustedScore <= 68);
  assert.equal(cmpHorizonDrag.entries[0].verdictLabel, "High Entry Drag · Verify Before Copying");

  const baseLowBuyHorizon = JSON.parse(JSON.stringify(p1TwoRes));
  baseLowBuyHorizon.walletAddress = "HorizonLowBuyCap111111111111111111111111111";
  const p60LowBuy = baseLowBuyHorizon.latencyPresets.find((p) => p.delaySec === 60);
  p60LowBuy.buyMedianDragBps = 110;
  p60LowBuy.buyModeledCount = 1;
  const cmpHorizonLowBuy = rankComparedWallets([baseLowBuyHorizon], 60);
  assert.equal(cmpHorizonLowBuy.entries[0].effectiveTone, "amber");
  assert.ok(cmpHorizonLowBuy.entries[0].delayAdjustedScore !== null && cmpHorizonLowBuy.entries[0].delayAdjustedScore <= 68);
  assert.equal(cmpHorizonLowBuy.entries[0].verdictLabel, "Narrow Sample · Verify Before Copying");

  // Compare -> Wallet Audit initial control carryover vs direct default
  assert.deepEqual(
    forensics.resolveInitialWalletAuditControls({ copySizeUsd: 25, delaySec: 180 }),
    { copySizeUsd: 25, delaySec: 180 }
  );
  assert.deepEqual(forensics.resolveInitialWalletAuditControls(), {
    copySizeUsd: 1000,
    delaySec: 30,
  });
  assert.deepEqual(
    forensics.resolveInitialWalletAuditControls({ copySizeUsd: 999, delaySec: 999 }),
    { copySizeUsd: 1000, delaySec: 30 }
  );
});
