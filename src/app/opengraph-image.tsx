import { ImageResponse } from "next/og";

export const alt = "Parallax — Solana Copy-Trade Forensics";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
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
            <svg width="44" height="44" viewBox="0 0 36 36" fill="none">
              <rect
                x="1"
                y="1"
                width="34"
                height="34"
                rx="10"
                fill="#151A2E"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.5"
              />
              <path
                d="M8.5 11.5L20 7.5V22.5L8.5 26.5V11.5Z"
                fill="rgba(52,211,153,0.32)"
                stroke="#34D399"
                strokeWidth="1.6"
              />
              <path
                d="M15.5 13.5L27.5 9.5V24.5L15.5 28.5V13.5Z"
                fill="#4F5BFF"
                stroke="#818CF8"
                strokeWidth="1.4"
              />
              <path
                d="M10.5 22L25.5 14"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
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
