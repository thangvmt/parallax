export interface SolanaTokenPriceResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      token_prices: Record<string, string>;
      h24_price_change_percentage?: Record<string, string>;
    };
  };
}

export interface PoolWindowTxStats {
  buys: number;
  sells: number;
  buyers: number;
  sellers: number;
  unique_traders: number;
}

export interface MegafilterPoolItem {
  id: string;
  type: string;
  attributes: {
    base_token_price_usd: string | null;
    base_token_price_native_currency: string | null;
    quote_token_price_usd: string | null;
    quote_token_price_native_currency: string | null;
    base_token_price_quote_token: string | null;
    quote_token_price_base_token: string | null;
    address: string;
    name: string;
    pool_created_at: string;
    fdv_usd: string | null;
    market_cap_usd: string | null;
    price_change_percentage: Record<string, string>;
    transactions: Record<string, PoolWindowTxStats>;
    volume_usd: Record<string, string>;
    reserve_in_usd: string;
  };
  relationships?: {
    base_token?: { data?: { id: string; type: string } };
    quote_token?: { data?: { id: string; type: string } };
    network?: { data?: { id: string; type: string } };
    dex?: { data?: { id: string; type: string } };
  };
}

export interface MegafilterIncludedItem {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
}

export interface MegafilterResponse {
  data: MegafilterPoolItem[];
  included?: MegafilterIncludedItem[];
}

export interface TokenInfoResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      address: string;
      name: string;
      symbol: string;
      decimals: number;
      image_url: string | null;
      image?: {
        thumb?: string;
        small?: string;
        large?: string;
      };
      banner_image_url?: string | null;
      coingecko_coin_id: string | null;
      websites?: string[];
      discord_url?: string | null;
      farcaster_url?: string | null;
      zora_url?: string | null;
      telegram_handle?: string | null;
      twitter_handle?: string | null;
      description?: string;
      gt_score: number | null;
      gt_score_details?: Record<string, number>;
      gt_verified?: boolean;
      categories?: string[];
      gt_category_ids?: string[];
      holders?: {
        count: number;
        distribution_percentage?: Record<string, string>;
        last_updated?: string;
      };
      mint_authority: string | null;
      freeze_authority: string | null;
      is_honeypot: string | null;
      is_nsfw?: boolean;
      developer_address: string | null;
      developer_holding_percentage: string | null;
    };
  };
}

export interface TopHolderEntry {
  rank: number;
  address: string;
  label: string | null;
  amount: string;
  percentage: string;
  value: string | null;
}

export interface TopHoldersResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      last_updated_at?: string;
      holders: TopHolderEntry[];
    };
  };
}

export interface TopTraderRow {
  address: string;
  realized_pnl_usd: string;
  unrealized_pnl_usd: string | null;
  token_balance: string | null;
  average_buy_price_usd: string | null;
  average_sell_price_usd: string | null;
  total_buy_count: number;
  total_sell_count: number;
  total_buy_token_amount: string;
  total_sell_token_amount: string;
  total_buy_usd: string;
  total_sell_usd: string;
  explorer_url?: string;
}

export interface TopTradersResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      traders: TopTraderRow[];
    };
  };
}

export type OhlcvCandleTuple = [
  timestampSec: number,
  open: number,
  high: number,
  low: number,
  close: number,
  volumeUsd: number,
];

export interface PoolOhlcvResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      ohlcv_list: OhlcvCandleTuple[];
    };
  };
  meta?: {
    base?: {
      address?: string;
      name?: string;
      symbol?: string;
    };
    quote?: {
      address?: string;
      name?: string;
      symbol?: string;
    };
  };
}

export interface WalletPnlTokenStat {
  network: string;
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  realized_pnl_usd: string;
  unrealized_pnl_usd: string | null;
  average_buy_price_usd: string | null;
  average_sell_price_usd: string | null;
  total_buy_count: number;
  total_sell_count: number;
  total_buy_token_amount: string;
  total_sell_token_amount: string;
  total_buy_usd: string;
  total_sell_usd: string;
}

export interface WalletPnlResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      wallet_address: string;
      total_realized_pnl_usd: string;
      total_unrealized_pnl_usd: string;
      total_tokens: number;
      networks: Array<{
        network: string;
        realized_pnl_usd: string;
        unrealized_pnl_usd: string;
        tokens: number;
      }>;
      token_stats: WalletPnlTokenStat[];
    };
  };
}

export interface WalletTradeItem {
  id: string;
  type: string;
  attributes: {
    pool_address: string;
    pool_dex: string;
    block_number: number;
    block_timestamp: string;
    tx_hash: string;
    tx_from_address: string;
    kind: "buy" | "sell" | string;
    from_token_address: string;
    to_token_address: string;
    from_token_amount: string;
    to_token_amount: string;
    price_from_in_usd: string | null;
    price_to_in_usd: string | null;
    price_from_in_currency_token?: string | null;
    price_to_in_currency_token?: string | null;
    volume_in_usd: string | null;
    is_anomalous: boolean;
  };
}

export interface WalletTradesResponse {
  data: WalletTradeItem[];
  meta?: {
    next_cursor?: string | null;
    next?: string | null;
    pagination?: {
      next_cursor?: string | null;
    } | null;
  };
}

export interface WalletTransferItem {
  id: string;
  type: string;
  attributes: {
    block_number: number;
    tx_hash: string;
    direction: "in" | "out" | string;
    token_address: string;
    amount_raw?: string;
    amount: string;
    block_timestamp: string;
    from_address: string;
    to_address: string;
    name?: string | null;
    symbol?: string | null;
    decimals?: number | null;
  };
}

export interface WalletTransfersResponse {
  data: WalletTransferItem[];
}

export interface WalletBalanceItem {
  network: string;
  address: string;
  token_type: string;
  name: string;
  symbol: string;
  decimals: number;
  coingecko_coin_id: string | null;
  balance_raw?: string;
  balance: string;
  price_usd: string | null;
  value_usd: string | null;
  h24_price_change_percentage?: string | null;
  total_reserve_in_usd?: string | null;
}

export interface WalletBalancesResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      wallet_address: string;
      total_value_usd: string;
      total_holdings: number;
      networks?: Array<{
        network: string;
        value_usd: string;
        holdings: number;
        last_updated_at?: string;
      }>;
      balances: WalletBalanceItem[];
    };
  };
}

export interface TokenOverviewResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      address: string;
      name: string;
      symbol: string;
      decimals: number;
      image_url: string | null;
      coingecko_coin_id: string | null;
      total_supply?: string | null;
      normalized_total_supply?: string | null;
      price_usd: string | null;
      fdv_usd: string | null;
      total_reserve_in_usd: string | null;
      volume_usd?: {
        h24?: string | null;
      };
      market_cap_usd: string | null;
    };
    relationships?: {
      top_pools?: {
        data?: Array<{ id: string; type: string }>;
      };
    };
  };
  included?: MegafilterPoolItem[];
}

export interface PoolTradeItem {
  id: string;
  type: string;
  attributes: {
    block_number?: number;
    tx_hash?: string;
    tx_from_address?: string;
    from_token_amount?: string;
    to_token_amount?: string;
    price_from_in_currency_token?: string | null;
    price_to_in_currency_token?: string | null;
    price_from_in_usd?: string | null;
    price_to_in_usd?: string | null;
    block_timestamp: string;
    kind: "buy" | "sell" | string;
    volume_in_usd: string | null;
    from_token_address?: string;
    to_token_address?: string;
    is_anomalous?: boolean;
  };
}

export interface PoolTradesResponse {
  data: PoolTradeItem[];
  meta?: {
    next_cursor?: string | null;
  };
}

export interface ApiXrayTrace {
  label: string;
  endpoint: string;
  latencyMs: number;
  fetchedAt: string;
  docsUrl: string;
  ok: boolean;
  note?: string;
}

export interface RwaTokenIssuerItem {
  id?: string;
  symbol?: string;
  name?: string;
  platforms?: Record<string, string>;
  issuer_details?: {
    id?: string;
    name?: string;
  };
  perps_market_data?: {
    volume_24h?: number | null;
    open_interest_24h?: number | null;
  };
}

export interface RwaAssetResponse {
  id: string;
  symbol?: string;
  name?: string;
  asset_type?: string;
  web_slug?: string;
  tokens?: RwaTokenIssuerItem[];
  tokenized_market_data?: {
    current_price?: number | null;
    market_cap?: number | null;
    total_volume?: number | null;
    price_change_percentage_24h?: number | null;
    last_updated?: string | null;
  };
  perps_market_data?: {
    volume_24h?: number | null;
    open_interest_24h?: number | null;
  };
  last_updated?: string | null;
}

