import { NextRequest, NextResponse } from "next/server";
import {
  CoinGeckoApiError,
  CoinGeckoConfigError,
  getSolanaMegafilterPools,
  toXrayTrace,
} from "@/lib/coingecko";
import { parseNum, sanitizeHttpsUrl } from "@/lib/forensics";
import {
  applyCacheHeaders,
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

export const maxDuration = 30;

export interface TrendingPoolToken {
  tokenAddress: string;
  poolAddress: string;
  symbol: string;
  name: string;
  poolName: string;
  dex: string;
  priceUsd: number;
  h24VolumeUsd: number;
  reserveUsd: number;
  h24ChangePct: number;
  imageUrl: string | null;
}

export async function GET(request: NextRequest) {
  const rl = checkRateLimit("trending", getClientIp(request), 60);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  try {
    const res = await getSolanaMegafilterPools();
    const includedMap = new Map<string, Record<string, unknown>>();
    for (const item of res.data.included ?? []) {
      includedMap.set(item.id, item.attributes ?? {});
    }

    const seenTokens = new Set<string>();
    const items: TrendingPoolToken[] = [];

    for (const pool of res.data.data ?? []) {
      const baseId = pool.relationships?.base_token?.data?.id ?? "";
      const tokenAddress = baseId.replace(/^solana_/, "");
      if (!tokenAddress || seenTokens.has(tokenAddress)) {
        continue;
      }
      seenTokens.add(tokenAddress);

      const tokenAttrs = includedMap.get(baseId);
      const rawName = pool.attributes.name || "TOKEN / SOL";
      const guessedSymbol = rawName.split("/")[0]?.trim() || "TOKEN";
      const symbol =
        typeof tokenAttrs?.symbol === "string" && tokenAttrs.symbol
          ? tokenAttrs.symbol
          : guessedSymbol;
      const name =
        typeof tokenAttrs?.name === "string" && tokenAttrs.name
          ? tokenAttrs.name
          : symbol;
      const imageUrl =
        typeof tokenAttrs?.image_url === "string"
          ? sanitizeHttpsUrl(tokenAttrs.image_url, null)
          : null;

      items.push({
        tokenAddress,
        poolAddress: pool.attributes.address,
        symbol,
        name,
        poolName: rawName,
        dex: pool.relationships?.dex?.data?.id ?? "solana",
        priceUsd: parseNum(pool.attributes.base_token_price_usd),
        h24VolumeUsd: parseNum(pool.attributes.volume_usd?.h24),
        reserveUsd: parseNum(pool.attributes.reserve_in_usd),
        h24ChangePct: parseNum(pool.attributes.price_change_percentage?.h24),
        imageUrl,
      });

      if (items.length >= 8) {
        break;
      }
    }

    const response = NextResponse.json({
      items,
      xray: [
        toXrayTrace(
          "Solana Megafilter Pools",
          "https://docs.coingecko.com/reference/pools-megafilter",
          res
        ),
      ],
    });
    return applyCacheHeaders(response, 60, 300);
  } catch (err) {
    if (err instanceof CoinGeckoConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof CoinGeckoApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Failed to load trending Solana pools." },
      { status: 500 }
    );
  }
}
