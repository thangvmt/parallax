import { NextResponse, connection } from "next/server";
import { isCoinGeckoConfigured } from "@/lib/coingecko";

export async function GET() {
  await connection();
  return NextResponse.json(
    {
      status: "ok",
      app: "parallax",
      mode: isCoinGeckoConfigured() ? "live" : "demo",
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
