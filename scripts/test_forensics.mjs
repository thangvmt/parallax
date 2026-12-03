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

const forensics = await import(
  `data:text/javascript;base64,${Buffer.from(compiled, "utf8").toString("base64")}`
);

const {
  classifyTopTrader,
  computeNonLpTop10Pct,
  simulateWalletCopyLatency,
  summarizeTokenAudit,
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

test("classifies STONK top 10 traders accurately (80% uncopyable, #6/#10 human, #7 zero-buy dumper)", () => {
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

  const c10 = classifyTopTrader(STONK_TOP_TRADERS[9], STONK_SPOT_PRICE, 10);
  assert.equal(c10.category, "HUMAN_COPYABLE");
  assert.equal(c10.copyable, true);

  const summary = summarizeTokenAudit({
    tokenAddress: "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
    tokenOverview: {
      data: {
        id: "solana_6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
        type: "token",
        attributes: {
          address: "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
          name: "STONK",
          symbol: "STONK",
          decimals: 9,
          image_url: null,
          coingecko_coin_id: "stonk-3",
          price_usd: String(STONK_SPOT_PRICE),
          fdv_usd: "48000000",
          total_reserve_in_usd: "2750000",
          market_cap_usd: "48000000",
          volume_usd: { h24: "20500000" },
        },
      },
      included: [],
    },
    tokenInfo: null,
    topHolders: null,
    topTraders: {
      data: {
        id: "solana_6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
        type: "top_trader",
        attributes: { traders: STONK_TOP_TRADERS },
      },
    },
  });

  assert.equal(summary.totalTradersAnalyzed, 10);
  assert.equal(summary.humanCount, 2);
  assert.equal(summary.dumperCount, 1);
  assert.equal(summary.uncopyablePct, 80);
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

test("OHLCV 1m latency simulation matches candle and enforces monotonic drag across +10s/+30s/+60s/+3m", () => {
  const wallet = "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq";
  const pool = "Pool1111111111111111111111111111111111111111";
  const t0 = 1796255400; // exact minute boundary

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
              address: "TokenA",
              name: "TokenA",
              symbol: "TOKA",
              decimals: 6,
              realized_pnl_usd: "50000",
              unrealized_pnl_usd: "1000",
              average_buy_price_usd: "0.10",
              average_sell_price_usd: "0.20",
              total_buy_count: 2,
              total_sell_count: 2,
              total_buy_token_amount: "500000",
              total_sell_token_amount: "500000",
              total_buy_usd: "50000",
              total_sell_usd: "100000",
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
            pool_address: pool,
            pool_dex: "meteora",
            block_number: 100,
            block_timestamp: new Date((t0 + 12) * 1000).toISOString(),
            tx_hash: "tx1",
            tx_from_address: wallet,
            kind: "buy",
            from_token_address: "So11111111111111111111111111111111111111112",
            to_token_address: "TokenA",
            from_token_amount: "10",
            to_token_amount: "10000",
            price_from_in_usd: "100",
            price_to_in_usd: "0.10",
            volume_in_usd: "1000",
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
        attributes: {
          wallet_address: wallet,
          total_value_usd: "10000",
          total_holdings: 1,
          balances: [],
        },
      },
    },
    ohlcvByPool: {
      [pool]: [
        [t0 + 180, 0.105, 0.112, 0.104, 0.11, 20000],
        [t0 + 60, 0.102, 0.108, 0.101, 0.106, 15000],
        [t0, 0.099, 0.104, 0.098, 0.102, 12000],
      ],
    },
  });

  assert.equal(result.ohlcvMatchedTrades, 1);
  assert.equal(result.modeledTrades, 0);
  const d = result.replays[0].dragBpsBySec;
  assert.ok(d[10] >= 35);
  assert.ok(d[10] <= d[30]);
  assert.ok(d[30] <= d[60]);
  assert.ok(d[60] <= d[180]);
});
