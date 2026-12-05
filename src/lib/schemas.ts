import type {
  MegafilterPoolItem,
  MegafilterResponse,
  PoolTradesResponse,
  TokenInfoResponse,
  TokenOverviewResponse,
  TopHolderEntry,
  TopHoldersResponse,
  TopTraderRow,
  TopTradersResponse,
  WalletBalancesResponse,
  WalletPnlResponse,
  WalletTradesResponse,
  WalletTransfersResponse,
} from "./coingecko-types";
import {
  type OhlcvPoolData,
  isBase58String,
  isValidCandleTuple,
  parseOptionalNum,
  sanitizeDisplayText,
} from "./forensics";

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function validateWalletPnlPayload(raw: unknown): WalletPnlResponse | null {
  if (!isPlainObject(raw) || !isPlainObject(raw.data)) {
    return null;
  }
  const attrs = raw.data.attributes;
  if (!isPlainObject(attrs)) {
    return null;
  }
  if (parseOptionalNum(attrs.total_realized_pnl_usd) === null) {
    return null;
  }
  if (!Array.isArray(attrs.token_stats)) {
    return null;
  }
  const tokenStats = attrs.token_stats.filter(
    (s) => isPlainObject(s) && typeof s.address === "string" && s.address.length > 0
  );
  if (attrs.token_stats.length > 0 && tokenStats.length === 0) {
    return null;
  }
  return {
    data: {
      id: typeof raw.data.id === "string" ? raw.data.id : "",
      type: typeof raw.data.type === "string" ? raw.data.type : "wallet_pnl",
      attributes: {
        ...(attrs as unknown as WalletPnlResponse["data"]["attributes"]),
        token_stats:
          tokenStats as unknown as WalletPnlResponse["data"]["attributes"]["token_stats"],
      },
    },
  };
}

export function validateWalletTradesPayload(
  raw: unknown
): WalletTradesResponse | null {
  if (!isPlainObject(raw) || !Array.isArray(raw.data)) {
    return null;
  }
  const validItems = raw.data.filter(
    (item) =>
      isPlainObject(item) &&
      isPlainObject(item.attributes) &&
      typeof item.attributes.kind === "string" &&
      typeof item.attributes.pool_address === "string" &&
      typeof item.attributes.block_timestamp === "string"
  );
  if (raw.data.length > 0 && validItems.length === 0) {
    return null;
  }
  return {
    data: validItems as unknown as WalletTradesResponse["data"],
  };
}

export function validateWalletTransfersPayload(
  raw: unknown
): WalletTransfersResponse | null {
  if (!isPlainObject(raw) || !Array.isArray(raw.data)) {
    return null;
  }
  const validItems = raw.data.filter(
    (item) =>
      isPlainObject(item) &&
      isPlainObject(item.attributes) &&
      (item.attributes.direction === "in" ||
        item.attributes.direction === "out") &&
      typeof item.attributes.token_address === "string"
  );
  if (raw.data.length > 0 && validItems.length === 0) {
    return null;
  }
  return {
    data: validItems as unknown as WalletTransfersResponse["data"],
  };
}

export function validateWalletBalancesPayload(
  raw: unknown
): WalletBalancesResponse | null {
  if (!isPlainObject(raw) || !isPlainObject(raw.data)) {
    return null;
  }
  const attrs = raw.data.attributes;
  if (!isPlainObject(attrs)) {
    return null;
  }
  if (!Array.isArray(attrs.balances)) {
    return null;
  }
  if (parseOptionalNum(attrs.total_value_usd) === null) {
    return null;
  }
  const validBalances = attrs.balances.filter(
    (b) => isPlainObject(b) && typeof b.address === "string" && b.address.length > 0
  );
  if (attrs.balances.length > 0 && validBalances.length === 0) {
    return null;
  }
  return {
    data: {
      id: typeof raw.data.id === "string" ? raw.data.id : "",
      type:
        typeof raw.data.type === "string" ? raw.data.type : "wallet_balance",
      attributes: {
        ...(attrs as unknown as WalletBalancesResponse["data"]["attributes"]),
        balances:
          validBalances as unknown as WalletBalancesResponse["data"]["attributes"]["balances"],
      },
    },
  };
}

export function validatePoolOhlcvPayload(raw: unknown): OhlcvPoolData | null {
  if (!isPlainObject(raw) || !isPlainObject(raw.data)) {
    return null;
  }
  const attrs = raw.data.attributes;
  if (!isPlainObject(attrs) || !Array.isArray(attrs.ohlcv_list)) {
    return null;
  }
  if (!isPlainObject(raw.meta) || !isPlainObject(raw.meta.base)) {
    return null;
  }
  const baseAddress = raw.meta.base.address;
  if (!isBase58String(baseAddress, 32, 44)) {
    return null;
  }

  const validCandles = attrs.ohlcv_list.filter((c) => isValidCandleTuple(c));
  if (attrs.ohlcv_list.length > 0 && validCandles.length === 0) {
    return null;
  }

  const quote = isPlainObject(raw.meta.quote) ? raw.meta.quote : undefined;
  return {
    candles: validCandles,
    baseAddress,
    baseSymbol:
      typeof raw.meta.base.symbol === "string"
        ? sanitizeDisplayText(raw.meta.base.symbol, baseAddress.slice(0, 6), 16)
        : undefined,
    quoteAddress:
      quote && isBase58String(quote.address, 32, 44)
        ? quote.address
        : undefined,
    quoteSymbol:
      quote && typeof quote.symbol === "string"
        ? sanitizeDisplayText(quote.symbol, "", 16) || undefined
        : undefined,
  };
}

export function validateTokenOverviewPayload(
  raw: unknown
): TokenOverviewResponse | null {
  if (!isPlainObject(raw) || !isPlainObject(raw.data)) {
    return null;
  }
  const attrs = raw.data.attributes;
  if (!isPlainObject(attrs)) {
    return null;
  }
  const hasIdentity =
    (typeof attrs.address === "string" && attrs.address.trim().length > 0) ||
    (typeof attrs.symbol === "string" && attrs.symbol.trim().length > 0) ||
    (typeof attrs.name === "string" && attrs.name.trim().length > 0);
  if (!hasIdentity) {
    return null;
  }

  const included = Array.isArray(raw.included)
    ? (raw.included.filter(
        (p) => isPlainObject(p) && isPlainObject(p.attributes)
      ) as unknown as MegafilterPoolItem[])
    : undefined;

  return {
    data: raw.data as unknown as TokenOverviewResponse["data"],
    ...(included ? { included } : {}),
  };
}

export function validateTokenInfoPayload(raw: unknown): TokenInfoResponse | null {
  if (!isPlainObject(raw) || !isPlainObject(raw.data)) {
    return null;
  }
  if (!isPlainObject(raw.data.attributes)) {
    return null;
  }
  return {
    data: raw.data as unknown as TokenInfoResponse["data"],
  };
}

export function validateTopHoldersPayload(
  raw: unknown
): TopHoldersResponse | null {
  if (!isPlainObject(raw) || !isPlainObject(raw.data)) {
    return null;
  }
  const attrs = raw.data.attributes;
  if (!isPlainObject(attrs) || !Array.isArray(attrs.holders)) {
    return null;
  }
  const validHolders = attrs.holders.filter(
    (h): h is TopHolderEntry =>
      isPlainObject(h) && typeof h.address === "string" && h.address.length > 0
  );
  if (attrs.holders.length > 0 && validHolders.length === 0) {
    return null;
  }
  return {
    data: {
      id: typeof raw.data.id === "string" ? raw.data.id : "",
      type: typeof raw.data.type === "string" ? raw.data.type : "top_holder",
      attributes: {
        ...(attrs as Record<string, unknown>),
        holders: validHolders,
      },
    },
  };
}

export function validateTopTradersPayload(
  raw: unknown
): TopTradersResponse | null {
  if (!isPlainObject(raw) || !isPlainObject(raw.data)) {
    return null;
  }
  const attrs = raw.data.attributes;
  if (!isPlainObject(attrs) || !Array.isArray(attrs.traders)) {
    return null;
  }
  const validTraders = attrs.traders.filter(
    (t): t is TopTraderRow =>
      isPlainObject(t) && typeof t.address === "string" && t.address.length > 0
  );
  if (attrs.traders.length > 0 && validTraders.length === 0) {
    return null;
  }
  return {
    data: {
      id: typeof raw.data.id === "string" ? raw.data.id : "",
      type: typeof raw.data.type === "string" ? raw.data.type : "top_trader",
      attributes: {
        traders: validTraders,
      },
    },
  };
}

export function validateMegafilterPayload(
  raw: unknown
): MegafilterResponse | null {
  if (!isPlainObject(raw) || !Array.isArray(raw.data)) {
    return null;
  }
  const validPools = raw.data.filter((p) => {
    if (!isPlainObject(p) || !isPlainObject(p.attributes)) {
      return false;
    }
    if (p.relationships !== undefined) {
      if (!isPlainObject(p.relationships)) {
        return false;
      }
      const baseToken = p.relationships.base_token;
      if (baseToken !== undefined) {
        if (!isPlainObject(baseToken)) {
          return false;
        }
        if (
          baseToken.data !== undefined &&
          (!isPlainObject(baseToken.data) || typeof baseToken.data.id !== "string")
        ) {
          return false;
        }
      }
    }
    return true;
  });
  if (raw.data.length > 0 && validPools.length === 0) {
    return null;
  }
  const validIncluded = Array.isArray(raw.included)
    ? raw.included.filter((i) => isPlainObject(i) && typeof i.id === "string")
    : undefined;

  return {
    data: validPools as unknown as MegafilterResponse["data"],
    ...(validIncluded
      ? {
          included:
            validIncluded as unknown as MegafilterResponse["included"],
        }
      : {}),
  };
}

export function validatePoolTradesPayload(
  raw: unknown
): PoolTradesResponse | null {
  if (!isPlainObject(raw) || !Array.isArray(raw.data)) {
    return null;
  }
  const validItems = raw.data.filter(
    (item) =>
      isPlainObject(item) &&
      isPlainObject(item.attributes) &&
      typeof item.attributes.kind === "string" &&
      typeof item.attributes.block_timestamp === "string"
  );
  if (raw.data.length > 0 && validItems.length === 0) {
    return null;
  }
  const rawMeta = isPlainObject(raw.meta) ? raw.meta : null;
  const nextCursor =
    rawMeta && typeof rawMeta.next_cursor === "string" && rawMeta.next_cursor.trim().length > 0
      ? rawMeta.next_cursor.trim()
      : null;
  return {
    data: validItems as unknown as PoolTradesResponse["data"],
    meta: { next_cursor: nextCursor },
  };
}
