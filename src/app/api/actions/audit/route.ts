import { NextRequest, NextResponse } from "next/server";
import {
  acquireAuditSlot,
  checkRateLimit,
  getClientIp,
} from "@/lib/rate-limit";
import { getDemoWalletAudit } from "@/lib/reality-index";
import {
  buildUnsignedMemoTransaction,
  isValidSolanaAddress,
  shortenAddress,
} from "@/lib/solana";

export const maxDuration = 15;

const BLINK_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
  "Cache-Control": "no-store",
};

function blinkJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: BLINK_CORS_HEADERS });
}

function getSafeOrigin(request: NextRequest): string {
  const fwdHost = request.headers.get("x-forwarded-host")?.trim();
  const host = (fwdHost || request.headers.get("host") || "").trim();
  if (
    host === "parallax.tatthang.io" ||
    host.endsWith(".vercel.app") ||
    host.startsWith("localhost:") ||
    host === "localhost"
  ) {
    const proto = host.startsWith("localhost") ? "http" : "https";
    return `${proto}://${host}`;
  }
  return "https://parallax.tatthang.io";
}

function getBlinkWalletVerdictMeta(wallet: string): {
  scoreText: string;
  verdictLabel: string;
  dragText: string | null;
} {
  const snap = getDemoWalletAudit(wallet);
  if (snap?.audit) {
    const p30 = snap.audit.latencyPresets?.find((p) => p.delaySec === 30) ?? null;
    const dragPct = p30?.medianDragPct ?? p30?.dragPct ?? null;
    const score =
      snap.audit.copyabilityScore !== null
        ? `${snap.audit.copyabilityScore}/100`
        : "UNSCORED";
    return {
      scoreText: score,
      verdictLabel: snap.audit.verdictLabel,
      dragText:
        dragPct !== null ? `-${dragPct.toFixed(2)}% at +30s` : null,
    };
  }
  return {
    scoreText: "LIVE",
    verdictLabel: "Pre-Copy Risk Check",
    dragText: null,
  };
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: BLINK_CORS_HEADERS });
}

export function GET(request: NextRequest) {
  const origin = getSafeOrigin(request);
  const rawWallet = request.nextUrl.searchParams.get("wallet")?.trim() ?? "";

  if (!rawWallet || !isValidSolanaAddress(rawWallet)) {
    return blinkJson({
      type: "action",
      icon: `${origin}/api/og`,
      title: "Parallax · Solana Pre-Copy Risk Desk",
      description:
        "Verify whether a Solana wallet's PnL survives real copy delay, relayer masking, and 1m pool flow before you copy. Data by CoinGecko API.",
      label: "Stamp Parallax Check",
      links: {
        actions: [
          {
            type: "transaction",
            label: "Stamp Parallax Check",
            href: `${origin}/api/actions/audit?wallet={wallet}`,
            parameters: [
              {
                name: "wallet",
                label: "Solana wallet address (Base58)",
                required: true,
              },
            ],
          },
        ],
      },
    });
  }

  const meta = getBlinkWalletVerdictMeta(rawWallet);
  const shortW = shortenAddress(rawWallet, 5, 4);
  const descParts = [
    `Wallet ${shortW} — ${meta.verdictLabel} (${meta.scoreText}).`,
  ];
  if (meta.dragText) {
    descParts.push(`Modeled copy drag: ${meta.dragText}.`);
  }
  descParts.push(
    `Full interactive audit: ${origin}/w/${rawWallet}. Stamps an unsigned SPL Memo receipt on Solana.`
  );

  return blinkJson({
    type: "action",
    icon: `${origin}/api/og?wallet=${encodeURIComponent(rawWallet)}`,
    title: `Parallax: ${shortW} · ${meta.scoreText} ${meta.verdictLabel}`,
    description: descParts.join(" "),
    label: "Stamp Verdict on Solana",
    links: {
      actions: [
        {
          type: "transaction",
          label: "Stamp Verdict on Solana",
          href: `${origin}/api/actions/audit?wallet=${encodeURIComponent(rawWallet)}`,
        },
      ],
    },
  });
}

export async function POST(request: NextRequest) {
  const rl = checkRateLimit("actions", getClientIp(request), 20);
  if (!rl.allowed) {
    const resp = blinkJson(
      { message: "Rate limit exceeded. Retry shortly." },
      429
    );
    resp.headers.set("Retry-After", String(rl.resetSec));
    return resp;
  }

  const wallet = request.nextUrl.searchParams.get("wallet")?.trim() ?? "";
  if (!isValidSolanaAddress(wallet)) {
    return blinkJson({ message: "Invalid target Solana wallet address." }, 400);
  }

  let body: { account?: unknown } | null = null;
  try {
    body = (await request.json()) as { account?: unknown };
  } catch {
    body = null;
  }
  const account = typeof body?.account === "string" ? body.account.trim() : "";
  if (!isValidSolanaAddress(account)) {
    return blinkJson({ message: "Invalid payer account in Action POST body." }, 400);
  }

  const releaseSlot = acquireAuditSlot();
  if (!releaseSlot) {
    return blinkJson({ message: "RPC capacity reached. Please retry shortly." }, 503);
  }

  try {
    const meta = getBlinkWalletVerdictMeta(wallet);
    const shortVerdict = meta.verdictLabel
      .replace(/[^A-Za-z0-9 _.-]/g, "")
      .trim()
      .slice(0, 32);
    const memoText = `PARALLAX|v1|w=${wallet}|score=${meta.scoreText}|v=${shortVerdict}|ref=parallax.tatthang.io/w/${shortenAddress(wallet, 4, 4)}`;

    const built = await buildUnsignedMemoTransaction(
      account,
      memoText,
      Date.now() + 8_000
    );

    return blinkJson({
      type: "transaction",
      transaction: built.transactionBase64,
      message: `Parallax verdict memo prepared for ${shortenAddress(wallet, 5, 4)} (${meta.scoreText} ${meta.verdictLabel}).`,
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Failed to build unsigned Solana Memo transaction.";
    const isClientInputErr = /valid|on-curve|memo/i.test(msg);
    return blinkJson({ message: msg }, isClientInputErr ? 400 : 502);
  } finally {
    releaseSlot();
  }
}
