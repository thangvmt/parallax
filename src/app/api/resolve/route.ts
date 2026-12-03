import { NextRequest, NextResponse } from "next/server";
import { getSolanaTokenOverview } from "@/lib/coingecko";
import { getSolanaAccountKind, isValidSolanaAddress } from "@/lib/solana";

export async function GET(request: NextRequest) {
  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: "Please enter a valid Solana token mint or wallet address." },
      { status: 400 }
    );
  }

  const rpcKind = await getSolanaAccountKind(address);
  if (rpcKind === "mint") {
    return NextResponse.json({ address, kind: "token" });
  }
  if (rpcKind === "wallet") {
    return NextResponse.json({ address, kind: "wallet" });
  }

  // Fallback: check if CoinGecko indexes it as a Solana token
  try {
    const tokenRes = await getSolanaTokenOverview(address);
    if (tokenRes.data?.data?.attributes?.address) {
      return NextResponse.json({ address, kind: "token" });
    }
  } catch {
    // Not indexed as a token, treat as wallet
  }

  return NextResponse.json({ address, kind: "wallet" });
}
