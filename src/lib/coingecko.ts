import "server-only";
import type {
  ApiXrayTrace,
  MegafilterResponse,
  PoolOhlcvResponse,
  TokenInfoResponse,
  TokenOverviewResponse,
  TopHoldersResponse,
  TopTradersResponse,
  WalletBalancesResponse,
  WalletPnlResponse,
  WalletTradesResponse,
  WalletTransfersResponse,
} from "./coingecko-types";

export type { ApiXrayTrace };

export const COINGECKO_PLACEHOLDER_KEY = "your_coingecko_pro_api_key_here";
const DEFAULT_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const SOLANA_NETWORK = "solana";
const REQUEST_TIMEOUT_MS = 14_000;
const MAX_RETRY_AFTER_MS = 2_000;

export class CoinGeckoConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CoinGeckoConfigError";
  }
}

export class CoinGeckoApiError extends Error {
  status: number;
  endpoint: string;

  constructor(message: string, status: number, endpoint: string) {
    super(message);
    this.name = "CoinGeckoApiError";
    this.status = status;
    this.endpoint = endpoint;
  }
}

export interface CoinGeckoResponse<T = unknown> {
  data: T;
  endpoint: string;
  fetchedAt: string;
  latencyMs: number;
}

export type QueryParams = Record<string, string | number | boolean | undefined>;

export interface CoinGeckoFetchOptions {
  revalidateSeconds?: number;
}

export function isCoinGeckoConfigured(): boolean {
  const key = process.env.COINGECKO_API_KEY?.trim();
  return Boolean(key && key !== COINGECKO_PLACEHOLDER_KEY);
}

function getCoinGeckoConfig(): { apiKey: string; baseUrl: string } {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  if (!apiKey || apiKey === COINGECKO_PLACEHOLDER_KEY) {
    throw new CoinGeckoConfigError(
      "COINGECKO_API_KEY is not configured. Copy .env.example to .env.local and add your key."
    );
  }

  const rawBaseUrl =
    process.env.COINGECKO_API_BASE_URL?.trim() || DEFAULT_BASE_URL;
  let parsed: URL;
  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    throw new CoinGeckoConfigError("Invalid COINGECKO_API_BASE_URL.");
  }
  if (
    parsed.protocol !== "https:" ||
    (!parsed.hostname.endsWith(".coingecko.com") &&
      parsed.hostname !== "coingecko.com")
  ) {
    throw new CoinGeckoConfigError(
      "COINGECKO_API_BASE_URL must use https:// on a coingecko.com domain."
    );
  }

  const baseUrl = rawBaseUrl.replace(/\/+$/, "");
  return { apiKey, baseUrl };
}

function buildEndpointPath(path: string, searchParams?: QueryParams): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (!searchParams) {
    return normalizedPath;
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value !== undefined && value !== null && String(value) !== "") {
      params.set(key, String(value));
    }
  }

  const qs = params.toString();
  return qs ? `${normalizedPath}?${qs}` : normalizedPath;
}

function parseRetryDelayMs(retryAfterHeader: string | null): number {
  if (!retryAfterHeader) {
    return 1_000;
  }
  const seconds = Number(retryAfterHeader);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return 1_000;
  }
  return Math.min(Math.round(seconds * 1_000), MAX_RETRY_AFTER_MS);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shouldRetryStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

export async function cgFetch<T = unknown>(
  path: string,
  searchParams?: QueryParams,
  options?: CoinGeckoFetchOptions
): Promise<CoinGeckoResponse<T>> {
  const { apiKey, baseUrl } = getCoinGeckoConfig();
  const endpoint = buildEndpointPath(path, searchParams);
  const url = `${baseUrl}${endpoint}`;
  const startedAt = Date.now();

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const fetchInit: RequestInit & { next?: { revalidate: number } } = {
      method: "GET",
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": apiKey,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    };

    if (typeof options?.revalidateSeconds === "number") {
      fetchInit.next = { revalidate: options.revalidateSeconds };
    } else {
      fetchInit.cache = "no-store";
    }

    const res = await fetch(url, fetchInit);
    if (res.ok) {
      const data = (await res.json()) as T;
      return {
        data,
        endpoint,
        fetchedAt: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      };
    }

    if (attempt === 0 && shouldRetryStatus(res.status)) {
      const delayMs =
        res.status === 429
          ? parseRetryDelayMs(res.headers.get("retry-after"))
          : 750;
      await sleep(delayMs);
      continue;
    }

    throw new CoinGeckoApiError(
      `CoinGecko API request failed (${res.status}) for ${endpoint}`,
      res.status,
      endpoint
    );
  }

  throw new CoinGeckoApiError(
    `CoinGecko API request exhausted retries for ${endpoint}`,
    503,
    endpoint
  );
}

export async function getSolanaMegafilterPools(params?: QueryParams) {
  return cgFetch<MegafilterResponse>(
    "/onchain/pools/megafilter",
    {
      networks: SOLANA_NETWORK,
      reserve_in_usd_min: 50_000,
      h24_volume_usd_min: 100_000,
      pool_created_hour_min: 24,
      tx_count_min: 500,
      checks: "good_gt_score",
      sort: "h6_trending",
      include: "base_token",
      ...params,
    },
    { revalidateSeconds: 60 }
  );
}

export async function getSolanaTokenInfo(tokenAddress: string) {
  return cgFetch<TokenInfoResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/tokens/${encodeURIComponent(tokenAddress)}/info`,
    undefined,
    { revalidateSeconds: 120 }
  );
}

export async function getSolanaTopHolders(tokenAddress: string, holders = 20) {
  return cgFetch<TopHoldersResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/tokens/${encodeURIComponent(tokenAddress)}/top_holders`,
    { holders },
    { revalidateSeconds: 120 }
  );
}

export async function getSolanaTopTraders(tokenAddress: string, traders = 20) {
  return cgFetch<TopTradersResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/tokens/${encodeURIComponent(tokenAddress)}/top_traders`,
    { traders, sort: "realized_pnl_usd_desc" },
    { revalidateSeconds: 120 }
  );
}

export async function getSolanaWalletPnl(walletAddress: string, perPage = 50) {
  return cgFetch<WalletPnlResponse>(
    `/onchain/wallets/${encodeURIComponent(walletAddress)}/pnl`,
    { networks: SOLANA_NETWORK, sort: "total_buy_usd_desc", per_page: perPage },
    { revalidateSeconds: 120 }
  );
}

export async function getSolanaWalletTrades(walletAddress: string) {
  return cgFetch<WalletTradesResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/wallets/${encodeURIComponent(walletAddress)}/trades`,
    undefined,
    { revalidateSeconds: 60 }
  );
}

export async function getSolanaWalletTransfers(walletAddress: string) {
  return cgFetch<WalletTransfersResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/wallets/${encodeURIComponent(walletAddress)}/transfers`,
    undefined,
    { revalidateSeconds: 120 }
  );
}

export async function getSolanaWalletBalances(walletAddress: string) {
  return cgFetch<WalletBalancesResponse>(
    `/onchain/wallets/${encodeURIComponent(walletAddress)}/balances`,
    { networks: SOLANA_NETWORK, per_page: 50 },
    { revalidateSeconds: 60 }
  );
}

export async function getSolanaTokenOverview(tokenAddress: string) {
  return cgFetch<TokenOverviewResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/tokens/${encodeURIComponent(tokenAddress)}`,
    { include: "top_pools" },
    { revalidateSeconds: 60 }
  );
}

export async function getSolanaPoolOhlcv(
  poolAddress: string,
  timeframe: "minute" | "hour" | "day" = "minute",
  aggregate = 1,
  limit = 100,
  opts?: { beforeTimestamp?: number; includeEmptyIntervals?: boolean }
) {
  return cgFetch<PoolOhlcvResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/pools/${encodeURIComponent(poolAddress)}/ohlcv/${timeframe}`,
    {
      aggregate,
      limit,
      before_timestamp: opts?.beforeTimestamp,
      include_empty_intervals: opts?.includeEmptyIntervals ? "true" : undefined,
    },
    { revalidateSeconds: 120 }
  );
}

export function toXrayTrace(
  label: string,
  docsUrl: string,
  response: Pick<CoinGeckoResponse<unknown>, "endpoint" | "latencyMs" | "fetchedAt">,
  note?: string
): ApiXrayTrace {
  return {
    label,
    endpoint: response.endpoint,
    latencyMs: response.latencyMs,
    fetchedAt: response.fetchedAt,
    docsUrl,
    ok: true,
    ...(note ? { note } : {}),
  };
}
