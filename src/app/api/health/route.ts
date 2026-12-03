import { connection, NextResponse } from "next/server";

export async function GET() {
  await connection();
  return NextResponse.json(
    {
      status: "ok",
      app: "parallax",
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
