import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import {
  derivePoolFlowSummary,
  formatCompactUsd,
  formatTicker,
  formatTokenPriceUsd,
} from "@/lib/forensics";
import {
  getDemoTokenAudit,
  getDemoWalletAudit,
  getDemoWalletsSnapshotAt,
} from "@/lib/reality-index";
import { isValidSolanaAddress, shortenAddress } from "@/lib/solana";

let cachedLogoDataUri: string | null = null;

function getLogoDataUri(): string {
  if (!cachedLogoDataUri) {
    const logoBase64 = fs
      .readFileSync(path.join(process.cwd(), "public", "parallax-logo.png"))
      .toString("base64");
    cachedLogoDataUri = `data:image/png;base64,${logoBase64}`;
  }
  return cachedLogoDataUri;
}

export function GET(request: NextRequest) {
  const logoDataUri = getLogoDataUri();
  const walletParam = request.nextUrl.searchParams.get("wallet")?.trim() ?? "";
  const tokenParam = request.nextUrl.searchParams.get("token")?.trim() ?? "";

  const validWallet = isValidSolanaAddress(walletParam) ? walletParam : null;
  const validToken = isValidSolanaAddress(tokenParam) ? tokenParam : null;

  const walletSnap = validWallet ? getDemoWalletAudit(validWallet) : null;
  const tokenSnap = validToken ? getDemoTokenAudit(validToken) : null;

  const headers = {
    "Cache-Control": "public, max-age=300, s-maxage=600",
  };

  if (validWallet) {
    const audit = walletSnap?.audit ?? null;
    const p30 = audit?.latencyPresets?.find((p) => p.delaySec === 30) ?? null;
    const dragPct = p30?.medianDragPct ?? p30?.dragPct ?? null;
    const flow = audit ? derivePoolFlowSummary(audit) : null;
    const snapIso = audit ? audit.fetchedAt || getDemoWalletsSnapshotAt() : null;
    const snapLabel = snapIso
      ? `${snapIso.slice(0, 10)} ${snapIso.slice(11, 16)} UTC`
      : null;
    const scoreText =
      audit?.copyabilityScore !== null && audit?.copyabilityScore !== undefined
        ? `${audit.copyabilityScore}/100`
        : "UNSCORED";
    const toneColor =
      audit?.verdictTone === "green"
        ? "#6EE7B7"
        : audit?.verdictTone === "red"
          ? "#FDA4AF"
          : audit?.verdictTone === "amber"
            ? "#FCD34D"
            : "#93C5FD";
    const toneBg =
      audit?.verdictTone === "green"
        ? "rgba(52, 211, 153, 0.14)"
        : audit?.verdictTone === "red"
          ? "rgba(244, 63, 94, 0.14)"
          : audit?.verdictTone === "amber"
            ? "rgba(245, 158, 11, 0.14)"
            : "rgba(96, 165, 250, 0.14)";

    return new ImageResponse(
      (
        <div
          style={{
            width: "1200px",
            height: "630px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: "#111526",
            backgroundImage:
              "radial-gradient(circle at 86% 18%, rgba(79, 91, 255, 0.30), transparent 56%)",
            padding: "52px 60px",
            color: "#FFFFFF",
            fontFamily: "sans-serif",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              <img
                src={logoDataUri}
                width={48}
                height={48}
                alt="Parallax"
                style={{ width: "48px", height: "48px", borderRadius: "11px" }}
              />
              <span
                style={{
                  fontSize: "26px",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                }}
              >
                Parallax · Pre-Copy Wallet Check
              </span>
            </div>
            <div
              style={{
                display: "flex",
                borderRadius: "999px",
                border: "1px solid rgba(199, 206, 236, 0.25)",
                backgroundColor: toneBg,
                padding: "8px 18px",
                fontSize: "16px",
                fontWeight: 800,
                color: toneColor,
              }}
            >
              {audit ? `${scoreText} · ${audit.verdictLabel}` : "Unscored · Run Live Audit"}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: "44px",
                fontWeight: 800,
                letterSpacing: "-0.03em",
              }}
            >
              Wallet {shortenAddress(validWallet, 6, 6)}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: "22px",
                color: "#C7CEEC",
                lineHeight: 1.4,
              }}
            >
              {audit?.flags?.[0]
                ? audit.flags[0]
                : "Inspect +10s to +3m fill drag, relayer/bot behavior, and 1m pool flow capacity before copying."}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "row",
              gap: "20px",
              width: "100%",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                borderRadius: "18px",
                backgroundColor: "#181D34",
                border: "1px solid rgba(255,255,255,0.12)",
                padding: "20px 24px",
                gap: "8px",
              }}
            >
              <span style={{ fontSize: "14px", color: "#9BA5CC" }}>
                MODELED +30s DRAG
              </span>
              <span style={{ fontSize: "30px", fontWeight: 800, color: toneColor }}>
                {dragPct !== null ? `-${dragPct.toFixed(2)}%` : "Run Live"}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                borderRadius: "18px",
                backgroundColor: "#181D34",
                border: "1px solid rgba(255,255,255,0.12)",
                padding: "20px 24px",
                gap: "8px",
              }}
            >
              <span style={{ fontSize: "14px", color: "#9BA5CC" }}>
                1m POOL FLOW (EX-WALLET)
              </span>
              <span style={{ fontSize: "30px", fontWeight: 800 }}>
                {flow?.medianCandleVolumeUsd !== null &&
                flow?.medianCandleVolumeUsd !== undefined
                  ? `${formatCompactUsd(flow.medianCandleVolumeUsd)}/m`
                  : "Sample Live"}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                borderRadius: "18px",
                backgroundColor: "#181D34",
                border: "1px solid rgba(255,255,255,0.12)",
                padding: "20px 24px",
                gap: "8px",
              }}
            >
              <span style={{ fontSize: "14px", color: "#9BA5CC" }}>
                {snapLabel ? "VERIFIED SNAPSHOT" : "LIVE RISK DESK"}
              </span>
              <span style={{ fontSize: "20px", fontWeight: 700, color: "#E2E8F0" }}>
                {snapLabel ? `as of ${snapLabel}` : "Run live audit on open"}
              </span>
              <span style={{ fontSize: "13px", color: "#9BA5CC" }}>
                Data by CoinGecko API
              </span>
            </div>
          </div>
        </div>
      ),
      { width: 1200, height: 630, headers }
    );
  }

  if (validToken && tokenSnap?.audit) {
    const tAudit = tokenSnap.audit;
    return new ImageResponse(
      (
        <div
          style={{
            width: "1200px",
            height: "630px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: "#111526",
            backgroundImage:
              "radial-gradient(circle at 86% 18%, rgba(79, 91, 255, 0.30), transparent 56%)",
            padding: "52px 60px",
            color: "#FFFFFF",
            fontFamily: "sans-serif",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              <img
                src={logoDataUri}
                width={48}
                height={48}
                alt="Parallax"
                style={{ width: "48px", height: "48px", borderRadius: "11px" }}
              />
              <span style={{ fontSize: "26px", fontWeight: 800 }}>
                Parallax · Token &amp; xStocks Desk
              </span>
            </div>
            <span style={{ fontSize: "18px", fontWeight: 700, color: "#6EE7B7" }}>
              {formatTokenPriceUsd(tAudit.priceUsd)}
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <span style={{ fontSize: "48px", fontWeight: 800 }}>
              {formatTicker(tAudit.symbol)} · {tAudit.name}
            </span>
            <span style={{ fontSize: "22px", color: "#C7CEEC" }}>
              {tAudit.uncopyablePct}% non-human Top-20 PnL across {tAudit.totalTradersAnalyzed} top traders ({tAudit.humanCount} human-paced)
            </span>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: "18px",
              color: "#9BA5CC",
            }}
          >
            <span>Pool LP {formatCompactUsd(tAudit.safety.poolReserveUsd)}</span>
            <span>
              Snapshot {tAudit.fetchedAt ? tAudit.fetchedAt.slice(0, 10) : "2026-12-03"} UTC · Data by CoinGecko API
            </span>
          </div>
        </div>
      ),
      { width: 1200, height: 630, headers }
    );
  }

  // Default 3-Wallet Showdown / Trading Desk OG Card
  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#111526",
          backgroundImage:
            "radial-gradient(circle at 86% 18%, rgba(79, 91, 255, 0.28), transparent 55%)",
          padding: "52px 60px",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <img
              src={logoDataUri}
              width={48}
              height={48}
              alt="Parallax"
              style={{ width: "48px", height: "48px", borderRadius: "11px" }}
            />
            <span style={{ fontSize: "26px", fontWeight: 800 }}>Parallax</span>
          </div>
          <div
            style={{
              display: "flex",
              borderRadius: "999px",
              border: "1px solid rgba(52, 211, 153, 0.35)",
              backgroundColor: "rgba(52, 211, 153, 0.12)",
              padding: "8px 16px",
              fontSize: "15px",
              fontWeight: 700,
              color: "#6EE7B7",
            }}
          >
            Pre-Trade &amp; Pre-Copy Risk Desk
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div
            style={{
              display: "flex",
              fontSize: "48px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
            }}
          >
            Should you copy this Solana wallet — at your size and delay?
          </div>
          <div style={{ display: "flex", fontSize: "20px", color: "#C7CEEC" }}>
            Compare 2–3 wallets across +10s to +3m delay curves, unmask relayers &amp; 1m pool capacity, verify tick fills, and estimate Jupiter v1 size quotes.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "16px",
            fontWeight: 700,
            color: "#9BA5CC",
          }}
        >
          <span>Read-Only · Zero Signing</span>
          <span>parallax.tatthang.io · Data by CoinGecko API</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers }
  );
}
