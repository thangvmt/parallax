import type {
  LatencyPresetSeconds,
  TokenAuditResult,
  WalletAuditResult,
} from "./forensics";
import { formatCompactUsd, formatTokenPriceUsd } from "./forensics";

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function triggerDownload(canvas: HTMLCanvasElement, filename: string) {
  const url = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function setupCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
} {
  const w = 1200;
  const h = 675;
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize 2D canvas context.");
  }
  ctx.scale(scale, scale);

  // Tactile off-white canvas
  ctx.fillStyle = "#F4F5F9";
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(1040, 40, 20, 1040, 40, 560);
  grad.addColorStop(0, "rgba(79, 91, 255, 0.08)");
  grad.addColorStop(1, "rgba(79, 91, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  return { canvas, ctx, w, h };
}

export function exportTokenReceiptPng(audit: TokenAuditResult) {
  const { canvas, ctx, w, h } = setupCanvas();
  const fontFamily = "'Plus Jakarta Sans', system-ui, sans-serif";

  // Header two-tone headline
  ctx.fillStyle = "#181C2E";
  ctx.font = `800 34px ${fontFamily}`;
  ctx.fillText(`$${audit.symbol} Top Trader Audit.`, 48, 68);

  ctx.fillStyle = "#4F5BFF";
  ctx.fillText(
    `${audit.uncopyablePct}% of top ${audit.totalTradersAnalyzed} traders can't be copied.`,
    48,
    110
  );

  ctx.fillStyle = "#64748B";
  ctx.font = `500 14px ${fontFamily}`;
  ctx.fillText(
    `Token: ${audit.tokenAddress.slice(0, 6)}...${audit.tokenAddress.slice(-6)} · MC ${formatCompactUsd(audit.marketCapUsd)} · 24h Vol ${formatCompactUsd(audit.volume24hUsd)}`,
    48,
    140
  );

  // Dark Navy Summary Badge top-right
  drawRoundedRect(ctx, w - 340, 34, 292, 92, 16);
  ctx.fillStyle = "#181C2E";
  ctx.fill();

  ctx.fillStyle = "#94A3B8";
  ctx.font = `700 10px ${fontFamily}`;
  ctx.fillText("PARALLAX AUDIT · SOLANA", w - 318, 60);

  ctx.fillStyle = "#F87171";
  ctx.font = `800 24px ${fontFamily}`;
  ctx.fillText(`${audit.uncopyablePct}%`, w - 318, 98);
  ctx.fillStyle = "#CBD5E1";
  ctx.font = `600 13px ${fontFamily}`;
  ctx.fillText("Uncopyable", w - 252, 97);

  ctx.fillStyle = "#34D399";
  ctx.font = `800 24px ${fontFamily}`;
  ctx.fillText(`${audit.humanCount}/${audit.totalTradersAnalyzed}`, w - 154, 98);
  ctx.fillStyle = "#CBD5E1";
  ctx.font = `600 13px ${fontFamily}`;
  ctx.fillText("Human", w - 102, 97);

  // Ceramic card
  drawRoundedRect(ctx, 48, 166, w - 96, 444, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "rgba(24,28,46,0.08)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Table header
  ctx.fillStyle = "#F8FAFC";
  drawRoundedRect(ctx, 48, 166, w - 96, 42, 20);
  ctx.fill();
  ctx.fillStyle = "#64748B";
  ctx.font = `700 11px ${fontFamily}`;
  ctx.fillText("#", 74, 192);
  ctx.fillText("WALLET", 118, 192);
  ctx.fillText("REALIZED PNL", 330, 192);
  ctx.fillText("BUYS / SELLS", 500, 192);
  ctx.fillText("AVG BUY → SELL", 690, 192);
  ctx.fillText("REALITY CHECK", 910, 192);

  const rows = audit.traders.slice(0, 8);
  rows.forEach((row, idx) => {
    const y = 212 + idx * 49;
    if (row.copyable) {
      ctx.fillStyle = "#F2FCF6";
      ctx.fillRect(49, y, w - 98, 49);
    } else if (row.category === "ZERO_BUY_DUMPER") {
      ctx.fillStyle = "#FFF5F5";
      ctx.fillRect(49, y, w - 98, 49);
    }

    ctx.strokeStyle = "#EEF1F6";
    ctx.beginPath();
    ctx.moveTo(48, y + 49);
    ctx.lineTo(w - 48, y + 49);
    ctx.stroke();

    ctx.fillStyle = row.copyable ? "#047857" : "#64748B";
    ctx.font = `700 13px ${fontFamily}`;
    ctx.fillText(`${row.rank}`, 74, y + 30);

    ctx.fillStyle = "#181C2E";
    ctx.font = `700 14px ${fontFamily}`;
    ctx.fillText(
      `${row.address.slice(0, 4)}...${row.address.slice(-4)}`,
      118,
      y + 30
    );

    ctx.font = `800 14px ${fontFamily}`;
    ctx.fillText(formatCompactUsd(row.realizedPnlUsd, true), 330, y + 30);

    ctx.fillStyle = row.buyCount === 0 ? "#B91C1C" : "#475569";
    ctx.font = `${row.buyCount === 0 ? "800" : "600"} 13px ${fontFamily}`;
    ctx.fillText(
      `${row.buyCount.toLocaleString("en-US")} / ${row.sellCount.toLocaleString("en-US")}`,
      500,
      y + 30
    );

    ctx.fillStyle = "#475569";
    ctx.font = `500 13px ${fontFamily}`;
    ctx.fillText(
      `${formatTokenPriceUsd(row.avgBuyPriceUsd)} → ${formatTokenPriceUsd(row.avgSellPriceUsd)}`,
      690,
      y + 30
    );

    ctx.fillStyle =
      row.severity === "green"
        ? "#047857"
        : row.severity === "amber"
          ? "#B45309"
          : "#B91C1C";
    ctx.font = `700 12.5px ${fontFamily}`;
    ctx.fillText(row.label, 910, y + 30);
  });

  // Footer
  ctx.fillStyle = "#334155";
  ctx.font = `700 12px ${fontFamily}`;
  ctx.fillText("Data by CoinGecko API", 48, h - 28);
  ctx.fillStyle = "#64748B";
  ctx.font = `500 12px ${fontFamily}`;
  ctx.fillText(
    " · Parallax Solana Analytics · Informational only, not financial advice",
    185,
    h - 28
  );

  triggerDownload(canvas, `parallax-${audit.symbol.toLowerCase()}-audit.png`);
}

export function exportWalletReceiptPng(
  audit: WalletAuditResult,
  selectedDelaySec: LatencyPresetSeconds
) {
  const { canvas, ctx, w, h } = setupCanvas();
  const fontFamily = "'Plus Jakarta Sans', system-ui, sans-serif";
  const preset =
    audit.latencyPresets.find((p) => p.delaySec === selectedDelaySec) ??
    audit.latencyPresets[1];

  ctx.fillStyle = "#181C2E";
  ctx.font = `800 34px ${fontFamily}`;
  ctx.fillText(
    `Wallet ${audit.walletAddress.slice(0, 4)}...${audit.walletAddress.slice(-4)}`,
    48,
    68
  );

  ctx.fillStyle = "#4F5BFF";
  ctx.fillText(
    `Copyable score ${audit.copyabilityScore}/100 · ${preset.label} latency drag -${preset.dragPct.toFixed(2)}%`,
    48,
    110
  );

  ctx.fillStyle = "#64748B";
  ctx.font = `500 14px ${fontFamily}`;
  ctx.fillText(
    `Lifetime Realized PnL: ${formatCompactUsd(audit.lifetime.realizedPnlUsd, true)} · Win Rate: ${audit.lifetime.winRatePct ?? "N/A"}% · Estimated Slippage Cost: -$${preset.estimatedCostPer1000Usd} per $1,000 copied`,
    48,
    140
  );

  // Dark Navy card
  drawRoundedRect(ctx, 48, 170, w - 96, 150, 20);
  ctx.fillStyle = "#181C2E";
  ctx.fill();

  const metrics = [
    {
      label: "LIFETIME REALIZED PNL",
      val: formatCompactUsd(audit.lifetime.realizedPnlUsd, true),
      color: audit.lifetime.realizedPnlUsd >= 0 ? "#34D399" : "#F87171",
    },
    {
      label: `${preset.label} LATENCY DRAG`,
      val: `-${preset.dragPct.toFixed(2)}%`,
      color: "#F87171",
    },
    {
      label: "COST PER $1K COPIED",
      val: `-$${preset.estimatedCostPer1000Usd}`,
      color: "#FBBF24",
    },
    {
      label: "INBOUND FUNDED SELLS",
      val: `${audit.transfers.inboundFundedSymbols.length}`,
      color: audit.transfers.inboundFundedSymbols.length > 0 ? "#F87171" : "#34D399",
    },
  ];

  metrics.forEach((m, i) => {
    const x = 84 + i * 275;
    ctx.fillStyle = "#94A3B8";
    ctx.font = `700 11px ${fontFamily}`;
    ctx.fillText(m.label, x, 214);
    ctx.fillStyle = m.color;
    ctx.font = `800 30px ${fontFamily}`;
    ctx.fillText(m.val, x, 260);
  });

  // Findings ceramic card
  drawRoundedRect(ctx, 48, 344, w - 96, 266, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "rgba(24,28,46,0.08)";
  ctx.stroke();

  ctx.fillStyle = "#64748B";
  ctx.font = `700 11px ${fontFamily}`;
  ctx.fillText("PARALLAX FORENSIC FLAGS", 80, 382);

  audit.flags.slice(0, 4).forEach((flag, idx) => {
    ctx.fillStyle = "#181C2E";
    ctx.font = `600 16px ${fontFamily}`;
    ctx.fillText(`• ${flag}`, 80, 424 + idx * 42);
  });

  ctx.fillStyle = "#334155";
  ctx.font = `700 12px ${fontFamily}`;
  ctx.fillText("Data by CoinGecko API", 48, h - 28);
  ctx.fillStyle = "#64748B";
  ctx.font = `500 12px ${fontFamily}`;
  ctx.fillText(
    " · Parallax Latency Simulator · Informational only, not financial advice",
    185,
    h - 28
  );

  triggerDownload(
    canvas,
    `parallax-wallet-${audit.walletAddress.slice(0, 6)}.png`
  );
}
