import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Parallax — Solana Copy-Trade Forensics";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const logoBase64 = fs
    .readFileSync(path.join(process.cwd(), "public", "parallax-logo.png"))
    .toString("base64");
  const logoDataUri = `data:image/png;base64,${logoBase64}`;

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
        {/* Top Brand Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoDataUri}
              width={48}
              height={48}
              alt="Parallax"
              style={{ width: "48px", height: "48px", borderRadius: "11px" }}
            />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: "26px",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  color: "#FFFFFF",
                }}
              >
                Parallax
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              borderRadius: "999px",
              border: "1px solid rgba(52, 211, 153, 0.35)",
              backgroundColor: "rgba(52, 211, 153, 0.12)",
              padding: "8px 16px",
              fontSize: "15px",
              fontWeight: 700,
              color: "#6EE7B7",
            }}
          >
            Solana Copy-Trade Forensics
          </div>
        </div>

        {/* Main Split Content */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "44px",
            width: "100%",
          }}
        >
          {/* Left Copy */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: "600px",
              gap: "18px",
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: "48px",
                fontWeight: 800,
                lineHeight: 1.12,
                letterSpacing: "-0.03em",
                color: "#FFFFFF",
              }}
            >
              Test if a Solana wallet&apos;s PnL survives your copy delay.
            </div>
            <div
              style={{
                display: "flex",
                fontSize: "20px",
                lineHeight: 1.45,
                color: "#C7CEEC",
              }}
            >
              Model +10s to +3m fill drag on CoinGecko 1m candles and unmask
              shared app relayers before copying.
            </div>
          </div>

          {/* Right Forensic Preview Panel */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: "430px",
              borderRadius: "24px",
              border: "1px solid rgba(255, 255, 255, 0.14)",
              backgroundColor: "#181D34",
              padding: "24px",
              gap: "14px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "13px",
                fontWeight: 700,
                color: "#9BA5CC",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
              }}
            >
              <span>$STONK Showdown · +30s</span>
              <span>1m OHLCV</span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderRadius: "14px",
                backgroundColor: "rgba(52, 211, 153, 0.12)",
                border: "1px solid rgba(52, 211, 153, 0.3)",
                padding: "14px 16px",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <span style={{ fontSize: "16px", fontWeight: 800, color: "#FFFFFF" }}>
                  Human Whale · #1 Pick
                </span>
                <span style={{ fontSize: "13px", color: "#6EE7B7" }}>
                  Copyable Cadence · -0.41% drag
                </span>
              </div>
              <span style={{ fontSize: "24px", fontWeight: 800, color: "#34D399" }}>
                75/100
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderRadius: "14px",
                backgroundColor: "rgba(251, 191, 36, 0.1)",
                border: "1px solid rgba(251, 191, 36, 0.28)",
                padding: "14px 16px",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <span style={{ fontSize: "16px", fontWeight: 800, color: "#FFFFFF" }}>
                  Narrow Sample Trader
                </span>
                <span style={{ fontSize: "13px", color: "#FCD34D" }}>
                  1-Token Caution · -2.96% drag
                </span>
              </div>
              <span style={{ fontSize: "24px", fontWeight: 800, color: "#FBBF24" }}>
                68/100
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderRadius: "14px",
                backgroundColor: "rgba(244, 63, 94, 0.12)",
                border: "1px solid rgba(244, 63, 94, 0.3)",
                padding: "14px 16px",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <span style={{ fontSize: "16px", fontWeight: 800, color: "#FFFFFF" }}>
                  Shared App Relayer
                </span>
                <span style={{ fontSize: "13px", color: "#FDA4AF" }}>
                  Disqualified · Not 1 trader
                </span>
              </div>
              <span style={{ fontSize: "24px", fontWeight: 800, color: "#FB7185" }}>
                12/100
              </span>
            </div>
          </div>
        </div>

        {/* Footer Provenance Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255, 255, 255, 0.12)",
            paddingTop: "20px",
            fontSize: "15px",
            color: "#9BA5CC",
            width: "100%",
          }}
        >
          <span>parallax.tatthang.io</span>
          <span>Data by CoinGecko Onchain API · Solana Mainnet RPC Verified</span>
          <span style={{ color: "#6EE7B7", fontWeight: 700 }}>
            Read-Only · Zero Signing
          </span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
