import { NextResponse } from "next/server";
import { isCoinGeckoConfigured } from "@/lib/coingecko";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    app: "parallax",
    apiKeyConfigured: isCoinGeckoConfigured(),
  });
}
