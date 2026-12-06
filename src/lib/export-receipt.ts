import {
  type LatencyPresetSeconds,
  type TokenAuditResult,
  type WalletAuditResult,
  type WalletCompareRanking,
  derivePoolFlowSummary,
  estimateSafeCopySizeUsd,
  evaluateCopySizeCapacity,
  formatCompactUsd,
  formatTicker,
  sanitizeDisplayText,
  summarizeUniqueTradeReplays,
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

export async function exportTokenReceiptPng(
  audit: TokenAuditResult,
  mode: "live" | "demo" = "live"
) {
  const fontFamily = await resolveCanvasFont();
  const { canvas, ctx, w, h } = setupCanvas();
  const safeSymbol = sanitizeDisplayText(audit.symbol, "TOKEN", 16);
  const modeTag = mode === "live" ? "LIVE" : "SNAPSHOT";
  const checks = audit.preBuyChecks;

  ctx.fillStyle = "#181C2E";
  ctx.font = `800 32px ${fontFamily}`;
  ctx.fillText(`${formatTicker(safeSymbol)} Pre-Buy Check.`, 48, 66, w - 410);

  ctx.fillStyle =
    checks.verdict.tone === "red"
      ? "#DC2626"
      : checks.verdict.tone === "amber"
        ? "#D97706"
        : checks.verdict.tone === "neutral"
          ? "#4F5BFF"
          : "#059669";
  ctx.font = `800 24px ${fontFamily}`;
  ctx.fillText(
    sanitizeDisplayText(checks.verdict.title, "Parallax Pre-Buy Verdict", 48),
    48,
    106,
    w - 410
  );

  ctx.fillStyle = "#64748B";
  ctx.font = `500 13.5px ${fontFamily}`;
  ctx.fillText(
    `Mint: ${audit.tokenAddress.slice(0, 6)}...${audit.tokenAddress.slice(-6)} · MC ${formatCompactUsd(audit.marketCapUsd)} · LP ${formatCompactUsd(audit.safety.poolReserveUsd)} · 24h Vol ${formatCompactUsd(audit.volume24hUsd)}`,
    48,
    138,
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
  ctx.fillText(`PARALLAX · ${modeTag}`, badgeX + 20, badgeY + 26);

  let cursorX = badgeX + 20;
  const humanNum = `${audit.humanCount}/${audit.totalTradersAnalyzed}`;
  ctx.fillStyle = "#34D399";
  ctx.font = `800 22px ${fontFamily}`;
  ctx.fillText(humanNum, cursorX, badgeY + 64);
  cursorX += ctx.measureText(humanNum).width + 6;

  ctx.fillStyle = "#CBD5E1";
  ctx.font = `600 12.5px ${fontFamily}`;
  ctx.fillText("Humans", cursorX, badgeY + 63);
  cursorX += ctx.measureText("Humans").width + 16;

  const pctNum = `${checks.humanHolding.stillHoldingCount}`;
  ctx.fillStyle = "#93C5FD";
  ctx.font = `800 22px ${fontFamily}`;
  ctx.fillText(pctNum, cursorX, badgeY + 64);
  cursorX += ctx.measureText(pctNum).width + 6;

  ctx.fillStyle = "#CBD5E1";
  ctx.font = `600 12.5px ${fontFamily}`;
  ctx.fillText("Holding", cursorX, badgeY + 63);

  // 4 Pre-Buy Check Strip
  const cardW = (w - 96 - 36) / 4;
  const checkCards = [
    { label: "RECENT BUYS", item: checks.makerBot },
    { label: "CLONE & LP", item: checks.cloneAndLiquidity },
    { label: "TOP 20 HUMANS", item: checks.leaderboardQuality },
    { label: "STILL HOLDING", item: checks.humanHolding },
  ];
  checkCards.forEach((c, idx) => {
    const cx = 48 + idx * (cardW + 12);
    drawRoundedRect(ctx, cx, 160, cardW, 74, 14);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "rgba(24,28,46,0.08)";
    ctx.stroke();

    ctx.fillStyle =
      c.item.status === "pass"
        ? "#059669"
        : c.item.status === "fail"
          ? "#DC2626"
          : c.item.status === "warn"
            ? "#D97706"
            : "#64748B";
    ctx.font = `700 10px ${fontFamily}`;
    ctx.fillText(`${c.label} · ${c.item.status.toUpperCase()}`, cx + 14, 182);

    ctx.fillStyle = "#181C2E";
    ctx.font = `700 12.5px ${fontFamily}`;
    ctx.fillText(sanitizeDisplayText(c.item.headline, "Check", 42), cx + 14, 212, cardW - 28);
  });

  // Clipped Ceramic Table Card
  ctx.save();
  drawRoundedRect(ctx, 48, 250, w - 96, 362, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(48, 250, w - 96, 40);
  ctx.fillStyle = "#64748B";
  ctx.font = `700 11px ${fontFamily}`;
  ctx.fillText("#", 74, 275);
  ctx.fillText("WALLET", 118, 275);
  ctx.fillText("REALIZED PNL", 330, 275);
  ctx.fillText("BUYS / SELLS", 500, 275);
  ctx.fillText("HOLDING (RPC)", 690, 275);
  ctx.fillText("HEURISTIC LABEL", 910, 275);

  const rows = audit.traders.slice(0, 7);
  rows.forEach((row, idx) => {
    const y = 294 + idx * 45;
    if (row.copyable) {
      ctx.fillStyle = "#F2FCF6";
      ctx.fillRect(48, y, w - 96, 45);
    } else if (row.category === "ZERO_BUY_DUMPER") {
      ctx.fillStyle = "#FFF5F5";
      ctx.fillRect(48, y, w - 96, 45);
    }

    ctx.strokeStyle = "#EEF1F6";
    ctx.beginPath();
    ctx.moveTo(48, y + 45);
    ctx.lineTo(w - 48, y + 45);
    ctx.stroke();

    ctx.fillStyle = row.copyable ? "#047857" : "#64748B";
    ctx.font = `700 13px ${fontFamily}`;
    ctx.fillText(`${row.rank}`, 74, y + 28);

    ctx.fillStyle = "#181C2E";
    ctx.font = `700 13.5px ${fontFamily}`;
    ctx.fillText(
      `${row.address.slice(0, 4)}...${row.address.slice(-4)}`,
      118,
      y + 28
    );

    ctx.font = `800 13.5px ${fontFamily}`;
    ctx.fillText(formatCompactUsd(row.realizedPnlUsd, true), 330, y + 28);

    ctx.fillStyle = row.buyCount === 0 ? "#B91C1C" : "#475569";
    ctx.font = `${row.buyCount === 0 ? "800" : "600"} 12.5px ${fontFamily}`;
    ctx.fillText(
      `${row.buyCount.toLocaleString("en-US")} / ${row.sellCount.toLocaleString("en-US")}`,
      500,
      y + 28
    );

    const holdingVerified = row.holdingSource === "rpc_ata";
    const onchainVal = row.onchainHoldingUsd ?? 0;
    const onchainAmt = row.onchainBalance ?? 0;
    ctx.fillStyle =
      holdingVerified && onchainVal >= 100 ? "#047857" : "#64748B";
    ctx.font = `600 12.5px ${fontFamily}`;
    ctx.fillText(
      !holdingVerified
        ? "Unverified"
        : onchainVal >= 100
          ? formatCompactUsd(onchainVal)
          : onchainAmt > 0
            ? "< $100"
            : "0 on-chain",
      690,
      y + 28
    );

    ctx.fillStyle =
      row.severity === "green"
        ? "#047857"
        : row.severity === "amber"
          ? "#B45309"
          : "#B91C1C";
    ctx.font = `700 12px ${fontFamily}`;
    ctx.fillText(sanitizeDisplayText(row.label, "Flagged", 32), 910, y + 28, 225);
  });
  ctx.restore();

  drawRoundedRect(ctx, 48, 250, w - 96, 362, 20);
  ctx.strokeStyle = "rgba(24,28,46,0.08)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const ts = new Date().toISOString().slice(0, 16) + "Z";
  drawFooter(
    ctx,
    fontFamily,
    h,
    `· ${modeTag} (${ts}) · Flagged by Parallax heuristics · Informational only`
  );

  const symbolSlug =
    safeSymbol
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "")
      .slice(0, 24) || "token";
  triggerDownload(canvas, `parallax-${symbolSlug}-check.png`);
}

export async function exportWalletReceiptPng(
  audit: WalletAuditResult,
  selectedDelaySec: LatencyPresetSeconds,
  mode: "live" | "demo" = "live"
) {
  const fontFamily = await resolveCanvasFont();
  const { canvas, ctx, w, h } = setupCanvas();
  const modeTag = mode === "live" ? "LIVE" : "SNAPSHOT";
  const preset =
    audit.latencyPresets.find((p) => p.delaySec === selectedDelaySec) ??
    audit.latencyPresets[1];

  const dragPct = preset.medianDragPct ?? preset.dragPct;
  const dragPctText =
    dragPct !== null ? `-${dragPct.toFixed(2)}%` : "No candle";
  const presetSampleCount =
    typeof preset.modeledCount === "number"
      ? preset.modeledCount
      : audit.uniqueMeasuredTxCount;
  const exTop1Text = formatCompactUsd(audit.exTop1.realizedPnlExTop1Usd, true);
  const scoreHeadline =
    audit.copyabilityScore !== null
      ? `${audit.copyabilityScore}/100 · ${sanitizeDisplayText(audit.verdictLabel, "Checked", 34)}`
      : sanitizeDisplayText(audit.verdictLabel, "Insufficient Data", 34);

  ctx.fillStyle = "#181C2E";
  ctx.font = `800 32px ${fontFamily}`;
  ctx.fillText(
    `Wallet ${audit.walletAddress.slice(0, 4)}...${audit.walletAddress.slice(-4)} · Pre-Copy Check`,
    48,
    66
  );

  ctx.fillStyle =
    audit.verdictTone === "red"
      ? "#DC2626"
      : audit.verdictTone === "amber"
        ? "#D97706"
        : "#059669";
  ctx.font = `800 24px ${fontFamily}`;
  ctx.fillText(scoreHeadline, 48, 108, w - 96);

  ctx.fillStyle = "#64748B";
  ctx.font = `500 13.5px ${fontFamily}`;
  ctx.fillText(
    `Realized PnL: ${formatCompactUsd(audit.lifetime.realizedPnlUsd, true)} · Ex-Top1 (Top 30): ${exTop1Text} · 1m OHLCV Unique Txs: ${audit.uniqueMeasuredTxCount}/${audit.uniqueRecentTxCount}`,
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
      label: "PNL EXCL. TOP 1 COIN",
      val: exTop1Text,
      color:
        (audit.exTop1.realizedPnlExTop1Usd ?? 0) > 0 ? "#34D399" : "#FBBF24",
    },
    {
      label:
        dragPct !== null && presetSampleCount > 0
          ? `1M MODELED ${preset.label} (n=${presetSampleCount})`
          : `1M MODELED ${preset.label}`,
      val: dragPctText,
      color: dragPct !== null ? "#F87171" : "#94A3B8",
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
    ctx.font = `800 28px ${fontFamily}`;
    ctx.fillText(m.val, x, 260, 245);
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
      ? "PARALLAX PRE-COPY SIGNALS (PARTIAL COVERAGE)"
      : "PARALLAX PRE-COPY SIGNALS",
    80,
    382
  );

  ctx.fillStyle = "#181C2E";
  ctx.font = `600 15px ${fontFamily}`;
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

  const ts = new Date().toISOString().slice(0, 16) + "Z";
  drawFooter(
    ctx,
    fontFamily,
    h,
    `· ${modeTag} (${ts}) · Flagged by Parallax heuristics · Informational only`
  );

  const walletSlug =
    audit.walletAddress.replace(/[^1-9A-HJ-NP-Za-km-z]/g, "").slice(0, 8) ||
    "wallet";
  triggerDownload(canvas, `parallax-wallet-${walletSlug}.png`);
}

export async function exportRealityIndexPng(
  summary: RealityIndexSummary,
  activeCohortId: CohortId,
  mode: "live" | "demo" = "live"
) {
  const fontFamily = await resolveCanvasFont();
  const { canvas, ctx, w, h } = setupCanvas();
  const cohort = summary.cohorts[activeCohortId];
  const cohortTitle = sanitizeDisplayText(cohort.label, "Solana Cohort", 36);
  const tier = cohort.threeTier;
  const modeTag = mode === "live" ? "LIVE" : "SNAPSHOT";

  ctx.fillStyle = "#181C2E";
  ctx.font = `800 30px ${fontFamily}`;
  ctx.fillText(`Solana 30-Pool Scan Log: ${cohortTitle}`, 48, 66, w - 410);

  ctx.fillStyle = "#4F5BFF";
  ctx.font = `800 22px ${fontFamily}`;
  ctx.fillText(
    `${tier.botsAndAppsPnlPct}% Bots · ${tier.noDexBuyPnlPct}% Non-DEX PnL · ${tier.realHumansPnlPct}% Human-Paced (Upper Bound)`,
    48,
    108,
    w - 410
  );

  ctx.fillStyle = "#64748B";
  ctx.font = `500 13.5px ${fontFamily}`;
  ctx.fillText(
    `Snapshot ${summary.meta.snapshotAt.slice(0, 10)} · ${cohort.tokenCount} Pools · ${cohort.totalSlots} Top-20 Slots · ${cohort.humanSlots} Human-Paced Slots`,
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
  ctx.fillText(`PARALLAX SCAN LOG · ${modeTag}`, badgeX + 20, badgeY + 26);

  let cursorX = badgeX + 20;
  const pctNum = `${cohort.uncopyablePnlPct}%`;
  ctx.fillStyle = "#F87171";
  ctx.font = `800 22px ${fontFamily}`;
  ctx.fillText(pctNum, cursorX, badgeY + 64);
  cursorX += ctx.measureText(pctNum).width + 6;

  ctx.fillStyle = "#CBD5E1";
  ctx.font = `600 12px ${fontFamily}`;
  ctx.fillText("Non-Human PnL", cursorX, badgeY + 63);
  cursorX += ctx.measureText("Non-Human PnL").width + 14;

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
      label: "COHORT HEADLINE PNL",
      val: formatCompactUsd(cohort.headlinePnlUsd),
      color: "#FFFFFF",
    },
    {
      label: "BOTS & APP RELAYERS",
      val: `${formatCompactUsd(tier.botsAndAppsPnlUsd)} (${tier.botsAndAppsPnlPct}%)`,
      color: "#F87171",
    },
    {
      label: "NON-DEX / UNBOUGHT PNL",
      val: `${formatCompactUsd(tier.noDexBuyPnlUsd)} (${tier.noDexBuyPnlPct}%)`,
      color: "#FBBF24",
    },
    {
      label: "HUMAN-PACED (UPPER BOUND)",
      val: `${formatCompactUsd(tier.realHumansPnlUsd)} (${tier.realHumansPnlPct}%)`,
      color: "#34D399",
    },
  ];
  kpis.forEach((k, i) => {
    const x = 80 + i * 272;
    ctx.fillStyle = "#94A3B8";
    ctx.font = `700 11px ${fontFamily}`;
    ctx.fillText(k.label, x, 208);
    ctx.fillStyle = k.color;
    ctx.font = `800 24px ${fontFamily}`;
    ctx.fillText(k.val, x, 250, 250);
  });

  // Ceramic Card: 3 Plain Groups Breakdown
  drawRoundedRect(ctx, 48, 316, w - 96, 294, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "rgba(24,28,46,0.08)";
  ctx.stroke();

  ctx.fillStyle = "#64748B";
  ctx.font = `700 11px ${fontFamily}`;
  ctx.fillText("3-GROUP BREAKDOWN (FLAGGED BY PARALLAX HEURISTICS)", 80, 354);

  const threeGroups = [
    {
      name: "Bots & App Relayers (>=1,000 swaps)",
      slots: tier.botsAndAppsSlots,
      slotPct: tier.botsAndAppsSlotPct,
      pnl: tier.botsAndAppsPnlUsd,
      pnlPct: tier.botsAndAppsPnlPct,
      color: "#EF4444",
    },
    {
      name: "No DEX Buy / Transfer & Router PnL",
      slots: tier.noDexBuySlots,
      slotPct: tier.noDexBuySlotPct,
      pnl: tier.noDexBuyPnlUsd,
      pnlPct: tier.noDexBuyPnlPct,
      color: "#F59E0B",
    },
    {
      name: "Real Humans (Upper Bound, Paced DEX)",
      slots: tier.realHumansSlots,
      slotPct: tier.realHumansSlotPct,
      pnl: tier.realHumansPnlUsd,
      pnlPct: tier.realHumansPnlPct,
      color: "#10B981",
    },
  ];

  threeGroups.forEach((grp, idx) => {
    const y = 408 + idx * 62;
    ctx.fillStyle = "#181C2E";
    ctx.font = `700 14px ${fontFamily}`;
    ctx.fillText(grp.name, 80, y);

    const barX = 410;
    const barW = 410;
    ctx.fillStyle = "#F1F5F9";
    drawRoundedRect(ctx, barX, y - 13, barW, 16, 8);
    ctx.fill();

    const fillW = Math.max(8, Math.round((grp.slotPct / 100) * barW));
    ctx.fillStyle = grp.color;
    drawRoundedRect(ctx, barX, y - 13, fillW, 16, 8);
    ctx.fill();

    ctx.fillStyle = "#475569";
    ctx.font = `700 13px ${fontFamily}`;
    ctx.fillText(
      `${grp.slots} slots (${grp.slotPct}%) · ${formatCompactUsd(grp.pnl)} (${grp.pnlPct}%)`,
      840,
      y,
      290
    );
  });

  const ts = summary.meta.snapshotAt.slice(0, 16) + "Z";
  drawFooter(
    ctx,
    fontFamily,
    h,
    `· ${modeTag} (${ts}) · Flagged by Parallax heuristics · Informational only`
  );

  triggerDownload(canvas, `parallax-scan-log-${activeCohortId}.png`);
}

/**
 * Escapes a single CSV cell safely, neutralizing formula-injection prefixes
 * (`=`, `+`, `-`, `@`, tab, CR) on non-numeric strings while keeping numbers intact.
 */
export function escapeCsvCell(
  value: string | number | null | undefined
): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  let text = String(value).replace(/\r\n|\r|\n/g, " ");
  if (/^[=+\-@\t\r]/.test(text.trimStart())) {
    text = `'${text}`;
  }
  if (/[",]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = "text/csv;charset=utf-8"
) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildWalletReplaysCsv(
  audit: WalletAuditResult,
  selectedDelaySec: LatencyPresetSeconds,
  copySizeUsd: number
): string {
  const uniqueReplays = summarizeUniqueTradeReplays(
    audit.replays,
    selectedDelaySec
  ).uniqueReplays;
  const headers = [
    "wallet",
    "delay_sec",
    "copy_size_usd",
    "timestamp_utc",
    "token",
    "side",
    "dex",
    "size_usd",
    "wallet_price_usd",
    "delayed_copy_price_usd",
    "modeled_drag_bps",
    "est_cost_usd",
    "candle_status",
    "tx_hash",
  ];
  const rows = uniqueReplays.map((r) => {
    const dragBps = r.dragBpsBySec[selectedDelaySec] ?? null;
    const delayedPrice = r.delayedPriceBySec[selectedDelaySec] ?? null;
    const estCostUsd =
      dragBps !== null ? Number(((-copySizeUsd * dragBps) / 10_000).toFixed(2)) : "";
    const status =
      r.candleResolutionBySec?.[selectedDelaySec] ?? r.matchMode ?? "";
    return [
      audit.walletAddress,
      selectedDelaySec,
      copySizeUsd,
      r.timestamp ?? "",
      r.tokenSymbol ?? "",
      r.kind ?? "",
      r.poolDex ?? "",
      r.volumeUsd ?? "",
      r.walletPriceUsd ?? "",
      delayedPrice ?? "",
      dragBps ?? "",
      estCostUsd,
      status,
      r.txHash ?? "",
    ].map(escapeCsvCell).join(",");
  });
  return [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}

export function buildWalletJson(
  audit: WalletAuditResult,
  selectedDelaySec: LatencyPresetSeconds,
  copySizeUsd: number
): string {
  const poolFlow = derivePoolFlowSummary(audit);
  const safeSizeUsd = estimateSafeCopySizeUsd(poolFlow.medianCandleVolumeUsd);
  const preset = audit.latencyPresets.find((p) => p.delaySec === selectedDelaySec);
  return JSON.stringify(
    {
      walletAddress: audit.walletAddress,
      copyabilityScore: audit.copyabilityScore,
      verdictLabel: audit.verdictLabel,
      selectedDelaySec,
      copySizeUsd,
      medianModeledDragPct: preset?.medianDragPct ?? preset?.dragPct ?? null,
      medianModeledDragBps: preset?.medianDragBps ?? null,
      median1mExWalletPoolVolUsd: poolFlow.medianCandleVolumeUsd,
      estMaxSafeCopySizeUsd: safeSizeUsd,
      exTop1RealizedPnlUsd: audit.exTop1.realizedPnlExTop1Usd,
      lifetimeRealizedPnlUsd: audit.lifetime.realizedPnlUsd,
      winRatePct: audit.lifetime.winRatePct,
      flags: audit.flags,
      scoreBreakdown: audit.scoreBreakdown,
      replaysSampled: audit.uniqueMeasuredTxCount,
      uniqueRecentTxCount: audit.uniqueRecentTxCount,
      fetchedAt: audit.fetchedAt,
    },
    null,
    2
  );
}

export function buildCompareCsv(
  ranking: WalletCompareRanking,
  auditByAddress: Map<string, WalletAuditResult>,
  selectedDelaySec: LatencyPresetSeconds,
  copySizeUsd: number,
  options?: { mode?: "live" | "snapshot" }
): string {
  const mode = options?.mode ?? "live";
  const headers = [
    "rank",
    "wallet_address",
    "eligible_winner",
    "delay_adjusted_score",
    "base_score",
    "verdict",
    "selected_delay_sec",
    "copy_size_usd",
    "mode",
    "fetched_at",
    "participation_status",
    "median_drag_pct",
    "est_drag_cost_usd",
    "median_1m_pool_vol_usd",
    "max_safe_copy_size_usd",
    "ex_top1_pnl_usd",
    "lifetime_realized_pnl_usd",
    "win_rate_pct",
    "horizon_modeled_txs",
    "horizon_exact_txs",
    "horizon_carry_fwd_txs",
    "measured_txs",
    "unique_recent_txs",
  ];
  const rows = ranking.entries.map((entry) => {
    const audit = auditByAddress.get(entry.walletAddress);
    const activePreset = audit?.latencyPresets.find(
      (p) => p.delaySec === selectedDelaySec
    );
    const horizonExact =
      typeof activePreset?.exactCandleCount === "number"
        ? activePreset.exactCandleCount
        : null;
    const horizonCarry =
      typeof activePreset?.carryForwardCount === "number"
        ? activePreset.carryForwardCount
        : null;
    const poolFlow = audit ? derivePoolFlowSummary(audit) : null;
    const safeSizeUsd = estimateSafeCopySizeUsd(
      poolFlow?.medianCandleVolumeUsd
    );
    const capacity = evaluateCopySizeCapacity(
      copySizeUsd,
      poolFlow?.medianCandleVolumeUsd,
      poolFlow?.sampleCount
    );
    const estCostUsd =
      entry.selectedDelayDragBps !== null
        ? Number(((-copySizeUsd * entry.selectedDelayDragBps) / 10_000).toFixed(2))
        : "";
    return [
      entry.rank,
      entry.walletAddress,
      entry.eligibleWinner ? "true" : "false",
      entry.delayAdjustedScore ?? "",
      entry.copyabilityScore ?? "",
      entry.verdictLabel,
      selectedDelaySec,
      copySizeUsd,
      mode,
      audit?.fetchedAt ?? "",
      capacity.status,
      entry.selectedDelayDragPct ?? "",
      estCostUsd,
      poolFlow?.medianCandleVolumeUsd ?? "",
      safeSizeUsd ?? "",
      entry.exTop1PnlUsd ?? "",
      entry.realizedPnlUsd ?? "",
      audit?.lifetime.winRatePct ?? "",
      activePreset?.modeledCount ?? 0,
      horizonExact ?? "",
      horizonCarry ?? "",
      entry.uniqueMeasuredTxCount,
      entry.uniqueRecentTxCount,
    ].map(escapeCsvCell).join(",");
  });
  return [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}

export function buildCompareJson(
  ranking: WalletCompareRanking,
  auditByAddress: Map<string, WalletAuditResult>,
  selectedDelaySec: LatencyPresetSeconds,
  copySizeUsd: number,
  options?: { mode?: "live" | "snapshot" }
): string {
  const mode = options?.mode ?? "live";
  return JSON.stringify(
    {
      mode,
      selectedDelaySec,
      copySizeUsd,
      winnerAddress: ranking.winnerAddress,
      winnerReason: ranking.winnerReason,
      entries: ranking.entries.map((entry) => {
        const audit = auditByAddress.get(entry.walletAddress);
        const activePreset = audit?.latencyPresets.find(
          (p) => p.delaySec === selectedDelaySec
        );
        const horizonExact =
          typeof activePreset?.exactCandleCount === "number"
            ? activePreset.exactCandleCount
            : null;
        const horizonCarry =
          typeof activePreset?.carryForwardCount === "number"
            ? activePreset.carryForwardCount
            : null;
        const poolFlow = audit ? derivePoolFlowSummary(audit) : null;
        const capacity = evaluateCopySizeCapacity(
          copySizeUsd,
          poolFlow?.medianCandleVolumeUsd,
          poolFlow?.sampleCount
        );
        return {
          rank: entry.rank,
          walletAddress: entry.walletAddress,
          eligibleWinner: entry.eligibleWinner,
          delayAdjustedScore: entry.delayAdjustedScore,
          baseScore: entry.copyabilityScore,
          verdictLabel: entry.verdictLabel,
          fetchedAt: audit?.fetchedAt ?? null,
          participationStatus: capacity.status,
          selectedDelayDragPct: entry.selectedDelayDragPct,
          selectedDelayDragBps: entry.selectedDelayDragBps,
          median1mExWalletPoolVolUsd: poolFlow?.medianCandleVolumeUsd ?? null,
          estMaxSafeCopySizeUsd: estimateSafeCopySizeUsd(
            poolFlow?.medianCandleVolumeUsd
          ),
          exTop1PnlUsd: entry.exTop1PnlUsd,
          realizedPnlUsd: entry.realizedPnlUsd,
          horizonModeledTxs: activePreset?.modeledCount ?? 0,
          horizonExactTxs: horizonExact,
          horizonCarryFwdTxs: horizonCarry,
          measuredTxs: entry.uniqueMeasuredTxCount,
          uniqueRecentTxCount: entry.uniqueRecentTxCount,
        };
      }),
    },
    null,
    2
  );
}
