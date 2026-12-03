import { NextResponse, connection } from "next/server";
import { isCoinGeckoConfigured } from "@/lib/coingecko";
import { isSharedBudgetConfigured } from "@/lib/rate-limit";

export async function GET() {
  await connection();
  return NextResponse.json(
    {
      status: "ok",
      app: "parallax",
      mode: isCoinGeckoConfigured() ? "live" : "demo",
      sharedBudget: isSharedBudgetConfigured() ? "redis" : "local",
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
