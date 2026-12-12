import "server-only";
import type {
  ApiXrayTrace,
  MegafilterResponse,
  PoolOhlcvResponse,
  PoolTradeItem,
  PoolTradesResponse,
  RwaAssetResponse,
  TokenInfoResponse,
  TokenOverviewResponse,
  TopHoldersResponse,
  TopTradersResponse,
  WalletBalancesResponse,
  WalletPnlResponse,
  WalletTradesResponse,
  WalletTransfersResponse,
} from "./coingecko-types";
import {
  CoalescedCache,
  UpstreamBudgetExceededError,
  consumeSharedUpstreamBudget,
} from "./rate-limit";

export { UpstreamBudgetExceededError };
export type { ApiXrayTrace };

export const COINGECKO_PLACEHOLDER_KEY = "your_coingecko_pro_api_key_here";
const DEFAULT_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const SOLANA_NETWORK = "solana";
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_RETRY_AFTER_MS = 2_000;
const ALLOWED_COINGECKO_HOSTS = new Set([
  "pro-api.coingecko.com",
  "api.coingecko.com",
]);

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

export class RequestBudgetExceededError extends Error {
  constructor(message = "Request latency budget exhausted.") {
    super(message);
    this.name = "RequestBudgetExceededError";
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
  deadlineMs?: number;
  allowRetry?: boolean;
}

export type ForwardedFetchOptions = Pick<
  CoinGeckoFetchOptions,
  "deadlineMs" | "allowRetry"
>;

export function isCoinGeckoConfigured(): boolean {
  const key = process.env.COINGECKO_API_KEY?.trim();
  return Boolean(key && key !== COINGECKO_PLACEHOLDER_KEY);
}

export function validateCoinGeckoBaseUrl(rawBaseUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawBaseUrl.trim());
  } catch {
    throw new CoinGeckoConfigError("Invalid COINGECKO_API_BASE_URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new CoinGeckoConfigError(
      "COINGECKO_API_BASE_URL must use https://."
    );
  }
  if (!ALLOWED_COINGECKO_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new CoinGeckoConfigError(
      "COINGECKO_API_BASE_URL must target pro-api.coingecko.com or api.coingecko.com."
    );
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new CoinGeckoConfigError(
      "COINGECKO_API_BASE_URL must not contain credentials, query params, or hash fragments."
    );
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.origin}${cleanPath}`;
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
  const baseUrl = validateCoinGeckoBaseUrl(rawBaseUrl);
  return { apiKey, baseUrl };
}

function buildEndpointPath(path: string, searchParams?: QueryParams): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (
    normalizedPath.includes("..") ||
    normalizedPath.startsWith("//") ||
    normalizedPath.includes("\\")
  ) {
    throw new CoinGeckoConfigError("Invalid CoinGecko endpoint path.");
  }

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
    if (options?.deadlineMs !== undefined) {
      const remainingBeforeBudget = options.deadlineMs - Date.now();
      if (remainingBeforeBudget < 1_000) {
        throw new RequestBudgetExceededError(
          "Request latency budget exhausted before upstream call."
        );
      }
    }

    // Meter every physical HTTP attempt (including retry) before hitting CoinGecko
    const budget = await consumeSharedUpstreamBudget(
      1,
      undefined,
      options?.deadlineMs
    );
    if (!budget.allowed) {
      throw new UpstreamBudgetExceededError(budget.resetSec);
    }

    let attemptTimeoutMs = REQUEST_TIMEOUT_MS;
    if (options?.deadlineMs !== undefined) {
      const remainingAfterBudget = options.deadlineMs - Date.now();
      if (remainingAfterBudget < 1_000) {
        throw new RequestBudgetExceededError(
          "Request latency budget exhausted before upstream call."
        );
      }
      attemptTimeoutMs = Math.min(REQUEST_TIMEOUT_MS, remainingAfterBudget);
    }

    // Always use cache: "no-store" so Next.js 16.5 never triggers stale background revalidation without AbortSignal
    const res = await fetch(url, {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": apiKey,
      },
      signal: AbortSignal.timeout(attemptTimeoutMs),
    });

    if (res.ok) {
      let parsed: unknown;
      try {
        parsed = await res.json();
      } catch {
        throw new CoinGeckoApiError(
          `Invalid JSON returned from CoinGecko API for ${endpoint}`,
          502,
          endpoint
        );
      }
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        throw new CoinGeckoApiError(
          `Unexpected JSON shape returned from CoinGecko API for ${endpoint}`,
          502,
          endpoint
        );
      }
      return {
        data: parsed as T,
        endpoint,
        fetchedAt: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      };
    }

    if (
      attempt === 0 &&
      options?.allowRetry !== false &&
      shouldRetryStatus(res.status)
    ) {
      const delayMs =
        res.status === 429
          ? parseRetryDelayMs(res.headers.get("retry-after"))
          : 750;
      const canAffordRetry =
        options?.deadlineMs === undefined ||
        options.deadlineMs - Date.now() - delayMs >= 2_500;
      if (canAffordRetry) {
        await sleep(delayMs);
        continue;
      }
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

export async function getSolanaMegafilterPools(
  params?: QueryParams,
  fetchOpts?: ForwardedFetchOptions
) {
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
    { ...fetchOpts }
  );
}

export async function getSolanaTokenInfo(
  tokenAddress: string,
  fetchOpts?: ForwardedFetchOptions
) {
  return cgFetch<TokenInfoResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/tokens/${encodeURIComponent(tokenAddress)}/info`,
    undefined,
    { ...fetchOpts }
  );
}

export async function getSolanaTopHolders(
  tokenAddress: string,
  holders = 20,
  fetchOpts?: ForwardedFetchOptions
) {
  return cgFetch<TopHoldersResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/tokens/${encodeURIComponent(tokenAddress)}/top_holders`,
    { holders },
    { ...fetchOpts }
  );
}

export async function getSolanaTopTraders(
  tokenAddress: string,
  traders = 20,
  fetchOpts?: ForwardedFetchOptions
) {
  return cgFetch<TopTradersResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/tokens/${encodeURIComponent(tokenAddress)}/top_traders`,
    { traders, sort: "realized_pnl_usd_desc" },
    { ...fetchOpts }
  );
}

export async function getSolanaWalletPnl(
  walletAddress: string,
  perPage = 50,
  fetchOpts?: ForwardedFetchOptions
) {
  return cgFetch<WalletPnlResponse>(
    `/onchain/wallets/${encodeURIComponent(walletAddress)}/pnl`,
    { networks: SOLANA_NETWORK, sort: "total_buy_usd_desc", per_page: perPage },
    { ...fetchOpts }
  );
}

export async function getSolanaWalletTrades(
  walletAddress: string,
  fetchOpts?: ForwardedFetchOptions & { cursor?: string | null }
) {
  const cleanCursor =
    typeof fetchOpts?.cursor === "string" && fetchOpts.cursor.trim()
      ? fetchOpts.cursor.trim()
      : null;
  return cgFetch<WalletTradesResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/wallets/${encodeURIComponent(walletAddress)}/trades`,
    cleanCursor ? { cursor: cleanCursor } : undefined,
    { ...fetchOpts }
  );
}

export async function getSolanaWalletTransfers(
  walletAddress: string,
  fetchOpts?: ForwardedFetchOptions
) {
  return cgFetch<WalletTransfersResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/wallets/${encodeURIComponent(walletAddress)}/transfers`,
    undefined,
    { ...fetchOpts }
  );
}

export async function getSolanaWalletBalances(
  walletAddress: string,
  fetchOpts?: ForwardedFetchOptions
) {
  return cgFetch<WalletBalancesResponse>(
    `/onchain/wallets/${encodeURIComponent(walletAddress)}/balances`,
    { networks: SOLANA_NETWORK, per_page: 50 },
    { ...fetchOpts }
  );
}

export async function getSolanaTokenOverview(
  tokenAddress: string,
  fetchOpts?: ForwardedFetchOptions
) {
  return cgFetch<TokenOverviewResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/tokens/${encodeURIComponent(tokenAddress)}`,
    { include: "top_pools" },
    { ...fetchOpts }
  );
}

export async function getSolanaPoolOhlcv(
  poolAddress: string,
  timeframe: "minute" | "hour" | "day" = "minute",
  aggregate = 1,
  limit = 100,
  opts?: {
    beforeTimestamp?: number;
    includeEmptyIntervals?: boolean;
    deadlineMs?: number;
    allowRetry?: boolean;
  }
) {
  return cgFetch<PoolOhlcvResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/pools/${encodeURIComponent(poolAddress)}/ohlcv/${timeframe}`,
    {
      aggregate,
      limit,
      before_timestamp: opts?.beforeTimestamp,
      include_empty_intervals: opts?.includeEmptyIntervals ? "true" : undefined,
    },
    {
      deadlineMs: opts?.deadlineMs,
      allowRetry: opts?.allowRetry,
    }
  );
}

export async function getSolanaPoolTrades(
  poolAddress: string,
  fetchOpts?: ForwardedFetchOptions
) {
  return cgFetch<PoolTradesResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/pools/${encodeURIComponent(poolAddress)}/trades`,
    undefined,
    { ...fetchOpts }
  );
}

export interface CachedTickTape {
  trades: PoolTradeItem[];
  truncated: boolean;
  windowIncomplete: boolean;
  pagesFetched: number;
  effectiveToSec: number;
  endpoint: string;
  fetchedAt: string;
  latencyMs: number;
}

let tickTapeCache = new CoalescedCache<CachedTickTape>(200);

export function getTickTapeCache(): CoalescedCache<CachedTickTape> {
  return tickTapeCache;
}

export function resetTickTapeCacheForTests() {
  tickTapeCache = new CoalescedCache<CachedTickTape>(200);
}

export async function getSolanaPoolTradesRange(
  poolAddress: string,
  fromSec: number,
  toSec: number,
  fetchOpts?: ForwardedFetchOptions & {
    perPage?: number;
    cursor?: string | null;
  }
) {
  const safeTo = Math.min(Math.floor(toSec), Math.floor(Date.now() / 1000) - 5);
  const safeFrom = Math.min(Math.floor(fromSec), safeTo - 1);
  const perPage = Math.min(300, Math.max(1, Math.floor(fetchOpts?.perPage ?? 300)));
  return cgFetch<PoolTradesResponse>(
    `/onchain/networks/${SOLANA_NETWORK}/pools/${encodeURIComponent(poolAddress)}/trades/range`,
    {
      from: safeFrom,
      to: safeTo,
      per_page: perPage,
      ...(fetchOpts?.cursor ? { cursor: fetchOpts.cursor } : {}),
    },
    {
      deadlineMs: fetchOpts?.deadlineMs,
      allowRetry: fetchOpts?.allowRetry,
    }
  );
}

export async function searchSolanaPools(
  query: string,
  fetchOpts?: ForwardedFetchOptions
) {
  return cgFetch<MegafilterResponse>(
    "/onchain/search/pools",
    {
      query,
      network: SOLANA_NETWORK,
      include: "base_token",
      page: 1,
    },
    { ...fetchOpts }
  );
}

export async function getRwaAssetData(
  rwaId: string,
  fetchOpts?: ForwardedFetchOptions
) {
  return cgFetch<RwaAssetResponse>(
    `/rwas/${encodeURIComponent(rwaId)}`,
    {
      tokens: "true",
      tokenized_market_data: "true",
      perps_market_data: "true",
    },
    { ...fetchOpts }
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
