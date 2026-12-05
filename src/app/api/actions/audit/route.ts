import { NextRequest, NextResponse } from "next/server";
import {
  acquireAuditSlot,
  checkRateLimit,
  getClientIp,
} from "@/lib/rate-limit";
import {
  getDemoWalletAudit,
  getDemoWalletsSnapshotAt,
} from "@/lib/reality-index";
import {
  buildUnsignedMemoTransaction,
  isValidSolanaAddress,
  shortenAddress,
} from "@/lib/solana";

export const maxDuration = 15;

const FIXED_PUBLIC_ORIGIN = "https://parallax.tatthang.io";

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

function getConfiguredOrigin(): string {
  const envOrigin = process.env.PARALLAX_PUBLIC_ORIGIN?.trim();
  if (envOrigin) {
    try {
      const parsed = new URL(envOrigin);
      if (parsed.origin === FIXED_PUBLIC_ORIGIN) {
        return parsed.origin;
      }
    } catch {
      // Fallback to fixed canonical origin
    }
  }
  return FIXED_PUBLIC_ORIGIN;
}

function getBlinkWalletVerdictMeta(wallet: string): {
  hasComputedVerdict: boolean;
  scoreText: string;
  verdictLabel: string;
  dragText: string | null;
  snapshotDate: string | null;
  snapshotLabel: string | null;
} {
  const snap = getDemoWalletAudit(wallet);
  if (snap?.audit && typeof snap.audit.copyabilityScore === "number") {
    const p30 = snap.audit.latencyPresets?.find((p) => p.delaySec === 30) ?? null;
    const dragPct = p30?.medianDragPct ?? p30?.dragPct ?? null;
    const score = `${snap.audit.copyabilityScore}/100`;
    const snapIso = snap.audit.fetchedAt || getDemoWalletsSnapshotAt();
    return {
      hasComputedVerdict: true,
      scoreText: score,
      verdictLabel: snap.audit.verdictLabel,
      dragText:
        dragPct !== null ? `-${dragPct.toFixed(2)}% at +30s` : null,
      snapshotDate: snapIso.slice(0, 10),
      snapshotLabel: `${snapIso.slice(0, 10)} ${snapIso.slice(11, 16)} UTC`,
    };
  }
  return {
    hasComputedVerdict: false,
    scoreText: "UNSCORED",
    verdictLabel: "Not in Verified Snapshot",
    dragText: null,
    snapshotDate: null,
    snapshotLabel: null,
  };
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: BLINK_CORS_HEADERS });
}

export function GET(request: NextRequest) {
  const origin = getConfiguredOrigin();
  const rawWallet = request.nextUrl.searchParams.get("wallet")?.trim() ?? "";

  if (!rawWallet || !isValidSolanaAddress(rawWallet)) {
    return blinkJson({
      type: "action",
      icon: `${origin}/api/og`,
      title: "Parallax · Solana Pre-Copy Risk Desk",
      description:
        "Inspect a verified wallet snapshot verdict on Parallax before stamping an SPL Memo receipt on Solana. Data by CoinGecko API.",
      label: "Open Parallax Desk",
      links: {
        actions: [
          {
            type: "external-link",
            label: "Open Parallax Risk Desk",
            href: `${origin}/`,
          },
        ],
      },
    });
  }

  const meta = getBlinkWalletVerdictMeta(rawWallet);
  const shortW = shortenAddress(rawWallet, 5, 4);

  if (!meta.hasComputedVerdict) {
    return blinkJson({
      type: "action",
      icon: `${origin}/api/og?wallet=${encodeURIComponent(rawWallet)}`,
      title: `Parallax: ${shortW} · Unscored (Live Audit Required)`,
      description: `No pre-verified snapshot verdict is stored for ${shortW}. On-chain Memo receipts are only available for pre-verified snapshot wallets; open ${origin}/w/${rawWallet} to run a live read-only audit.`,
      label: "Run Live Audit on Parallax",
      links: {
        actions: [
          {
            type: "external-link",
            label: "Run Live Audit on Parallax",
            href: `${origin}/w/${rawWallet}`,
          },
        ],
      },
    });
  }

  const descParts = [
    `Wallet ${shortW} — ${meta.verdictLabel} (${meta.scoreText}, verified snapshot as of ${meta.snapshotLabel}).`,
  ];
  if (meta.dragText) {
    descParts.push(`Modeled copy drag: ${meta.dragText}.`);
  }
  descParts.push(
    `Full interactive audit: ${origin}/w/${rawWallet}. Signing stamps a public SPL Memo receipt on Solana (standard network fee paid by signer).`
  );

  return blinkJson({
    type: "action",
    icon: `${origin}/api/og?wallet=${encodeURIComponent(rawWallet)}`,
    title: `Parallax: ${shortW} · ${meta.scoreText} ${meta.verdictLabel}`,
    description: descParts.join(" "),
    label: "Stamp Snapshot Verdict (Memo)",
    links: {
      actions: [
        {
          type: "transaction",
          label: "Stamp Snapshot Verdict (Memo)",
          href: `${origin}/api/actions/audit?wallet=${encodeURIComponent(rawWallet)}`,
        },
        {
          type: "external-link",
          label: "Open Full Audit",
          href: `${origin}/w/${rawWallet}`,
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

  const meta = getBlinkWalletVerdictMeta(wallet);
  if (!meta.hasComputedVerdict || !meta.snapshotDate) {
    return blinkJson(
      {
        message: `On-chain Memo receipts are only available for pre-verified snapshot wallets (${shortenAddress(wallet, 5, 4)} is not in snapshot). Open ${getConfiguredOrigin()}/w/${wallet} to run a live read-only audit.`,
      },
      422
    );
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
    const shortVerdict = meta.verdictLabel
      .replace(/[^A-Za-z0-9 _.-]/g, "")
      .trim()
      .slice(0, 32);
    const memoText = `PARALLAX|v1|src=snapshot|asof=${meta.snapshotDate}|w=${wallet}|score=${meta.scoreText}|v=${shortVerdict}`;

    const built = await buildUnsignedMemoTransaction(
      account,
      memoText,
      Date.now() + 8_000
    );

    return blinkJson({
      type: "transaction",
      transaction: built.transactionBase64,
      message: `Unsigned SPL Memo prepared (network fee paid by signer): ${shortenAddress(wallet, 5, 4)} · ${meta.scoreText} ${meta.verdictLabel} [snapshot as of ${meta.snapshotLabel}].`,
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
