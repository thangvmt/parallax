import {
  type LatencyPresetSeconds,
  type TokenAuditResult,
  type WalletAuditResult,
  formatCompactUsd,
  formatTokenPriceUsd,
  sanitizeDisplayText,
} from "./forensics";
import type { CohortId, RealityIndexSummary } from "./reality-index";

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

async function resolveCanvasFont(): Promise<string> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness check failure
    }
  }
  if (typeof window !== "undefined" && document.body) {
    const computed = window.getComputedStyle(document.body).fontFamily;
    if (computed && computed.trim()) {
      return computed;
    }
  }
  return "system-ui, -apple-system, sans-serif";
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

  ctx.fillStyle = "#F4F5F9";
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(1040, 40, 20, 1040, 40, 560);
  grad.addColorStop(0, "rgba(79, 91, 255, 0.08)");
  grad.addColorStop(1, "rgba(79, 91, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  return { canvas, ctx, w, h };
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  fontFamily: string,
  h: number,
  subtitle: string
) {
  const prefix = "Data by CoinGecko API";
  ctx.fillStyle = "#334155";
  ctx.font = `700 12px ${fontFamily}`;
  ctx.fillText(prefix, 48, h - 28);
  const prefixWidth = ctx.measureText(prefix).width;

  ctx.fillStyle = "#64748B";
  ctx.font = `500 12px ${fontFamily}`;
  ctx.fillText(subtitle, 48 + prefixWidth + 6, h - 28);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function exportTokenReceiptPng(audit: TokenAuditResult) {
  const fontFamily = await resolveCanvasFont();
  const { canvas, ctx, w, h } = setupCanvas();
  const safeSymbol = sanitizeDisplayText(audit.symbol, "TOKEN", 16);

  ctx.fillStyle = "#181C2E";
  ctx.font = `800 34px ${fontFamily}`;
  ctx.fillText(`$${safeSymbol} Top Trader Audit.`, 48, 68, w - 410);

  ctx.fillStyle = "#4F5BFF";
  ctx.fillText(
    `${audit.uncopyablePct}% of top ${audit.totalTradersAnalyzed} traders can't be copied.`,
    48,
    110,
    w - 410
  );

  ctx.fillStyle = "#64748B";
  ctx.font = `500 14px ${fontFamily}`;
  ctx.fillText(
    `Token: ${audit.tokenAddress.slice(0, 6)}...${audit.tokenAddress.slice(-6)} · MC ${formatCompactUsd(audit.marketCapUsd)} · 24h Vol ${formatCompactUsd(audit.volume24hUsd)}`,
    48,
    140,
    w - 410
  );

  // Dark Navy Summary Badge top-right with measured horizontal layout
  const badgeX = w - 348;
  const badgeY = 34;
  const badgeW = 300;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, 92, 16);
  ctx.fillStyle = "#181C2E";
  ctx.fill();

  ctx.fillStyle = "#94A3B8";
  ctx.font = `700 10px ${fontFamily}`;
  ctx.fillText("PARALLAX AUDIT · SOLANA", badgeX + 20, badgeY + 26);

  let cursorX = badgeX + 20;
  const pctNum = `${audit.uncopyablePct}%`;
  ctx.fillStyle = "#F87171";
  ctx.font = `800 22px ${fontFamily}`;
  ctx.fillText(pctNum, cursorX, badgeY + 64);
  cursorX += ctx.measureText(pctNum).width + 6;

  ctx.fillStyle = "#CBD5E1";
  ctx.font = `600 12.5px ${fontFamily}`;
  ctx.fillText("Uncopyable", cursorX, badgeY + 63);
  cursorX += ctx.measureText("Uncopyable").width + 16;

  const humanNum = `${audit.humanCount}/${audit.totalTradersAnalyzed}`;
  ctx.fillStyle = "#34D399";
  ctx.font = `800 22px ${fontFamily}`;
  ctx.fillText(humanNum, cursorX, badgeY + 64);
  cursorX += ctx.measureText(humanNum).width + 6;

  ctx.fillStyle = "#CBD5E1";
  ctx.font = `600 12.5px ${fontFamily}`;
  ctx.fillText("Human", cursorX, badgeY + 63);

  // Clipped Ceramic Table Card
  ctx.save();
  drawRoundedRect(ctx, 48, 166, w - 96, 444, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(48, 166, w - 96, 42);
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
      ctx.fillRect(48, y, w - 96, 49);
    } else if (row.category === "ZERO_BUY_DUMPER") {
      ctx.fillStyle = "#FFF5F5";
      ctx.fillRect(48, y, w - 96, 49);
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
    ctx.fillText(sanitizeDisplayText(row.label, "Classified", 32), 910, y + 30, 225);
  });
  ctx.restore();

  drawRoundedRect(ctx, 48, 166, w - 96, 444, 20);
  ctx.strokeStyle = "rgba(24,28,46,0.08)";
  ctx.lineWidth = 1;
  ctx.stroke();

  drawFooter(
    ctx,
    fontFamily,
    h,
    "· Parallax Solana Analytics · Heuristic estimate · informational only, not financial advice"
  );

  const symbolSlug =
    safeSymbol
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "")
      .slice(0, 24) || "token";
  triggerDownload(canvas, `parallax-${symbolSlug}-audit.png`);
}

export async function exportWalletReceiptPng(
  audit: WalletAuditResult,
  selectedDelaySec: LatencyPresetSeconds
) {
  const fontFamily = await resolveCanvasFont();
  const { canvas, ctx, w, h } = setupCanvas();
  const preset =
    audit.latencyPresets.find((p) => p.delaySec === selectedDelaySec) ??
    audit.latencyPresets[1];

  const dragPctText =
    preset.dragPct !== null ? `-${preset.dragPct.toFixed(2)}%` : "N/A";
  const costText =
    preset.estimatedCostPer1000Usd !== null
      ? `-$${preset.estimatedCostPer1000Usd}`
      : "N/A";
  const scoreHeadline =
    audit.copyabilityScore !== null
      ? `Copyable score ${audit.copyabilityScore}/100`
      : sanitizeDisplayText(audit.verdictLabel, "Insufficient Data", 32);

  ctx.fillStyle = "#181C2E";
  ctx.font = `800 34px ${fontFamily}`;
  ctx.fillText(
    `Wallet ${audit.walletAddress.slice(0, 4)}...${audit.walletAddress.slice(-4)}`,
    48,
    68
  );

  ctx.fillStyle = "#4F5BFF";
  ctx.fillText(
    `${scoreHeadline} · ${preset.label} latency drag ${dragPctText}`,
    48,
    110,
    w - 96
  );

  ctx.fillStyle = "#64748B";
  ctx.font = `500 14px ${fontFamily}`;
  ctx.fillText(
    `Lifetime Realized PnL: ${formatCompactUsd(audit.lifetime.realizedPnlUsd, true)} · Win Rate: ${audit.lifetime.winRatePct ?? "N/A"}% · Est. Cost / $1,000 Copied: ${costText}`,
    48,
    140,
    w - 96
  );

  drawRoundedRect(ctx, 48, 170, w - 96, 150, 20);
  ctx.fillStyle = "#181C2E";
  ctx.fill();

  const realizedColor =
    audit.lifetime.realizedPnlUsd === null
      ? "#94A3B8"
      : audit.lifetime.realizedPnlUsd >= 0
        ? "#34D399"
        : "#F87171";

  const metrics = [
    {
      label: "LIFETIME REALIZED PNL",
      val: formatCompactUsd(audit.lifetime.realizedPnlUsd, true),
      color: realizedColor,
    },
    {
      label: `${preset.label} LATENCY DRAG`,
      val: dragPctText,
      color: "#F87171",
    },
    {
      label: "COST PER $1K COPIED",
      val: costText,
      color: "#FBBF24",
    },
    {
      label: "INBOUND FUNDED SELLS",
      val:
        audit.coverage.transfers === "ok"
          ? `${audit.transfers.inboundFundedSymbols.length}`
          : "N/A",
      color:
        audit.coverage.transfers !== "ok"
          ? "#94A3B8"
          : audit.transfers.inboundFundedSymbols.length > 0
            ? "#F87171"
            : "#34D399",
    },
  ];

  metrics.forEach((m, i) => {
    const x = 84 + i * 270;
    ctx.fillStyle = "#94A3B8";
    ctx.font = `700 11px ${fontFamily}`;
    ctx.fillText(m.label, x, 214);
    ctx.fillStyle = m.color;
    ctx.font = `800 30px ${fontFamily}`;
    ctx.fillText(m.val, x, 260);
  });

  drawRoundedRect(ctx, 48, 344, w - 96, 266, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "rgba(24,28,46,0.08)";
  ctx.stroke();

  ctx.fillStyle = "#64748B";
  ctx.font = `700 11px ${fontFamily}`;
  ctx.fillText(
    audit.coverage.degraded
      ? "PARALLAX FORENSIC FLAGS (PARTIAL UPSTREAM COVERAGE)"
      : "PARALLAX FORENSIC FLAGS",
    80,
    382
  );

  ctx.fillStyle = "#181C2E";
  ctx.font = `600 15.5px ${fontFamily}`;
  let y = 418;
  for (const rawFlag of audit.flags.slice(0, 4)) {
    const safeFlag = sanitizeDisplayText(rawFlag, "", 140);
    if (!safeFlag) continue;
    const wrapped = wrapLines(ctx, `• ${safeFlag}`, w - 160);
    for (const line of wrapped) {
      if (y > 588) break;
      ctx.fillText(line, 80, y);
      y += 24;
    }
    y += 10;
  }

  drawFooter(
    ctx,
    fontFamily,
    h,
    "· Parallax Latency Simulator · Heuristic estimate · informational only, not financial advice"
  );

  const walletSlug =
    audit.walletAddress.replace(/[^1-9A-HJ-NP-Za-km-z]/g, "").slice(0, 8) ||
    "wallet";
  triggerDownload(canvas, `parallax-wallet-${walletSlug}.png`);
}

export async function exportRealityIndexPng(
  summary: RealityIndexSummary,
  activeCohortId: CohortId
) {
  const fontFamily = await resolveCanvasFont();
  const { canvas, ctx, w, h } = setupCanvas();
  const cohort = summary.cohorts[activeCohortId];
  const cohortTitle = sanitizeDisplayText(cohort.label, "Solana Cohort", 36);

  ctx.fillStyle = "#181C2E";
  ctx.font = `800 32px ${fontFamily}`;
  ctx.fillText(`Solana Top Traders: ${cohortTitle}`, 48, 66, w - 410);

  ctx.fillStyle = "#4F5BFF";
  ctx.fillText(
    `${cohort.uncopyablePnlPct}% of ${formatCompactUsd(cohort.headlinePnlUsd)} leaderboard profit can't be copied.`,
    48,
    108,
    w - 410
  );

  ctx.fillStyle = "#64748B";
  ctx.font = `500 14px ${fontFamily}`;
  ctx.fillText(
    `Snapshot ${summary.meta.snapshotAt.slice(0, 10)} · ${cohort.tokenCount} Pools · ${cohort.totalSlots} Top-20 Slots · ${cohort.humanSlots} Human Candidates (${(100 - cohort.uncopyableSlotPct).toFixed(1)}%)`,
    48,
    140,
    w - 410
  );

  // Dark Navy Summary Badge top-right
  const badgeX = w - 348;
  const badgeY = 34;
  const badgeW = 300;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, 92, 16);
  ctx.fillStyle = "#181C2E";
  ctx.fill();

  ctx.fillStyle = "#94A3B8";
  ctx.font = `700 10px ${fontFamily}`;
  ctx.fillText("PARALLAX REALITY INDEX", badgeX + 20, badgeY + 26);

  let cursorX = badgeX + 20;
  const pctNum = `${cohort.uncopyablePnlPct}%`;
  ctx.fillStyle = "#F87171";
  ctx.font = `800 22px ${fontFamily}`;
  ctx.fillText(pctNum, cursorX, badgeY + 64);
  cursorX += ctx.measureText(pctNum).width + 6;

  ctx.fillStyle = "#CBD5E1";
  ctx.font = `600 12px ${fontFamily}`;
  ctx.fillText("Uncopyable PnL", cursorX, badgeY + 63);
  cursorX += ctx.measureText("Uncopyable PnL").width + 14;

  const humNum = `${cohort.humanSlots}/${cohort.totalSlots}`;
  ctx.fillStyle = "#34D399";
  ctx.font = `800 22px ${fontFamily}`;
  ctx.fillText(humNum, cursorX, badgeY + 64);

  // Dark Navy KPI Strip
  drawRoundedRect(ctx, 48, 168, w - 96, 128, 20);
  ctx.fillStyle = "#181C2E";
  ctx.fill();

  const kpis = [
    {
      label: "HEADLINE LEADERBOARD PNL",
      val: formatCompactUsd(cohort.headlinePnlUsd),
      color: "#FFFFFF",
    },
    {
      label: "HUMAN-COPYABLE PNL",
      val: formatCompactUsd(cohort.humanCopyablePnlUsd),
      color: "#34D399",
    },
    {
      label: "BOTS / ROUTERS SLOTS",
      val: `${cohort.botRouterSlots} (${cohort.totalSlots > 0 ? Math.round((cohort.botRouterSlots / cohort.totalSlots) * 100) : 0}%)`,
      color: "#FBBF24",
    },
    {
      label: "CROSS-TOKEN REPEAT BOTS",
      val: `${summary.overallAggregates.repeatOffenderWallets} (${summary.overallAggregates.repeatOffenderPnlPct}% PnL)`,
      color: "#F87171",
    },
  ];
  kpis.forEach((k, i) => {
    const x = 80 + i * 272;
    ctx.fillStyle = "#94A3B8";
    ctx.font = `700 11px ${fontFamily}`;
    ctx.fillText(k.label, x, 208);
    ctx.fillStyle = k.color;
    ctx.font = `800 26px ${fontFamily}`;
    ctx.fillText(k.val, x, 250, 250);
  });

  // Ceramic Card: Category Survival Breakdown
  drawRoundedRect(ctx, 48, 316, w - 96, 294, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "rgba(24,28,46,0.08)";
  ctx.stroke();

  ctx.fillStyle = "#64748B";
  ctx.font = `700 11px ${fontFamily}`;
  ctx.fillText("SURVIVAL FUNNEL BY TRADER ARCHETYPE", 80, 354);

  const visibleCats = cohort.categoryBreakdown.filter((c) => c.slots > 0);
  const labelMap: Record<string, { name: string; color: string }> = {
    HFT_BOT: { name: "HFT Bots (>=1,500 swaps)", color: "#EF4444" },
    UNBOUGHT_INVENTORY: { name: "Unbought Supply / Sold Lower", color: "#F97316" },
    ZERO_BUY_DUMPER: { name: "Zero-Buy Transfer Dumpers", color: "#DC2626" },
    PRICE_ANOMALY_ROUTER: { name: "Router / Arb Anomalies", color: "#F59E0B" },
    HIGH_FREQ_TRADER: { name: "High-Freq Bots", color: "#D97706" },
    HUMAN_COPYABLE: { name: "Human-Paced Candidates", color: "#10B981" },
  };

  visibleCats.slice(0, 6).forEach((cat, idx) => {
    const y = 388 + idx * 36;
    const meta = labelMap[cat.category] ?? { name: cat.category, color: "#64748B" };

    ctx.fillStyle = "#181C2E";
    ctx.font = `700 13px ${fontFamily}`;
    ctx.fillText(meta.name, 80, y);

    const barX = 365;
    const barW = 470;
    ctx.fillStyle = "#F1F5F9";
    drawRoundedRect(ctx, barX, y - 12, barW, 14, 7);
    ctx.fill();

    const fillW = Math.max(8, Math.round((cat.slotPct / 100) * barW));
    ctx.fillStyle = meta.color;
    drawRoundedRect(ctx, barX, y - 12, fillW, 14, 7);
    ctx.fill();

    ctx.fillStyle = "#475569";
    ctx.font = `700 12.5px ${fontFamily}`;
    ctx.fillText(
      `${cat.slots} slots (${cat.slotPct}%) · ${formatCompactUsd(cat.realizedPnlUsd)} (${cat.pnlPct}%)`,
      855,
      y,
      275
    );
  });

  drawFooter(
    ctx,
    fontFamily,
    h,
    "· Parallax Solana Reality Index · Heuristic estimate · informational only, not financial advice"
  );

  triggerDownload(canvas, `parallax-reality-index-${activeCohortId}.png`);
}
