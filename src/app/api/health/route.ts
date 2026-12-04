import { NextResponse, connection } from "next/server";
import { isCoinGeckoConfigured } from "@/lib/coingecko";
import { isSharedBudgetConfigured } from "@/lib/rate-limit";

export async function GET() {
  await connection();
  const redisConfigured = isSharedBudgetConfigured();
  return NextResponse.json(
    {
      status: "ok",
      app: "parallax",
      mode: isCoinGeckoConfigured() ? "live" : "demo",
      sharedBudget: redisConfigured ? "redis" : "local",
      requireSharedBudget: process.env.PARALLAX_REQUIRE_SHARED_BUDGET === "true",
      sharedResponseCache: redisConfigured ? "redis" : "memory",
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
