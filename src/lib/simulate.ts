import "server-only";
import { PublicKey } from "@solana/web3.js";
import {
  type CopySizeCapacityAssessment,
  evaluateCopySizeCapacity,
} from "./forensics";
import {
  DEFAULT_JUPITER_QUOTE_URL,
  USDC_MINT,
  validateJupiterQuoteUrl,
} from "./jupiter";
import { CoalescedCache } from "./rate-limit";
import { isValidSolanaAddress, validateSolanaRpcUrl } from "./solana";

const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";
const ALLOWED_JUPITER_HOSTS = new Set(["api.jup.ag", "lite-api.jup.ag"]);
const ATA_PROGRAM_ID = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
);
const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export type SimulationVerdict =
  | "PASS"
  | "REVERT"
  | "NOT_SIMULATED"
  | "BLOCKED_BY_SIZE_GATE";

export type SimulationMode = "guarded" | "stress_compare";

export interface GuardedSwapSimulationRequest {
  mint: string;
  sizeUsd: number;
  side?: "buy";
  slippageBps?: number;
  medianPoolFlowUsd1m?: number | null;
  mode?: SimulationMode;
  payerAddress?: string | null;
  deadlineMs?: number;
}

export interface GuardedSwapSimulationResult {
  mint: string;
  sizeUsd: number;
  side: "buy";
  slippageBps: number;
  mode: SimulationMode;
  verdict: SimulationVerdict;
  reason: string | null;
  errorCode: string | null;
  errorLabel: string | null;
  logExcerpt: string[];
  slot: number | null;
  unitsConsumed: number | null;
  quotedOutAmountRaw: string | null;
  simulatedInputAtaBalanceRaw: string | null;
  simulatedOutputAtaBalanceRaw: string | null;
  priceImpactPct: number | null;
  routeLabels: string[];
  outputTokenProgramId: string | null;
  payerUsed: string | null;
  capacityAssessment: CopySizeCapacityAssessment | null;
  sizeGateStatus: CopySizeCapacityAssessment["status"];
  sizeGateBypassedForStressTest: boolean;
  flowSource: "client_supplied" | "missing";
  upstreamCalls: number;
  readOnly: true;
  nothingSigned: true;
}

let simulateCache = new CoalescedCache<GuardedSwapSimulationResult>(100);

export function resetSimulateCacheForTests() {
  simulateCache = new CoalescedCache<GuardedSwapSimulationResult>(100);
}

export function getSimulateCache(): CoalescedCache<GuardedSwapSimulationResult> {
  return simulateCache;
}

export function validateJupiterSwapUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== "https:") {
    throw new Error("JUPITER_SWAP_URL must use https://.");
  }
  if (!ALLOWED_JUPITER_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      "JUPITER_SWAP_URL must target api.jup.ag or lite-api.jup.ag."
    );
  }
  if (parsed.port !== "") {
    throw new Error("JUPITER_SWAP_URL must use default HTTPS port.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error(
      "JUPITER_SWAP_URL must not contain credentials, query params, or hash fragments."
    );
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  if (cleanPath !== "/swap/v1/swap") {
    throw new Error("JUPITER_SWAP_URL path must be /swap/v1/swap.");
  }
  return `${parsed.origin}${cleanPath}`;
}

export function decodeSplTokenAccountAmount(
  base64Data: string | null | undefined
): string | null {
  if (typeof base64Data !== "string" || base64Data.length === 0) {
    return null;
  }
  try {
    const buf = Buffer.from(base64Data, "base64");
    if (buf.length < 72) {
      return null;
    }
    return buf.readBigUInt64LE(64).toString();
  } catch {
    return null;
  }
}

function sanitizeSimulationLogs(logs: unknown): string[] {
  if (!Array.isArray(logs)) return [];
  const clean = logs
    .filter((line): line is string => typeof line === "string")
    .map((line) =>
      line.replace(/[A-Za-z0-9+/=_-]{44,}/g, "[redacted]").trim()
    )
    .filter((line) => line.length > 0);

  const priority = clean.filter(
    (line) =>
      /error|failed|slippage|insufficient|custom|0x1771/i.test(line)
  );
  const picked = (priority.length > 0 ? priority : clean).slice(0, 3);
  return picked.map((line) =>
    line.length > 160 ? `${line.slice(0, 157)}...` : line
  );
}

function extractCustomErrorCode(
  err: unknown,
  logs: string[]
): string | null {
  const errStr = JSON.stringify(err ?? "");
  const customMatch = /"Custom":\s*(\d+)/.exec(errStr);
  if (customMatch) {
    return customMatch[1];
  }
  for (const line of logs) {
    const hexMatch = /custom program error:\s*0x([0-9a-f]+)/i.exec(line);
    if (hexMatch) {
      return String(parseInt(hexMatch[1], 16));
    }
  }
  return null;
}

export function classifySimulationOutcome(
  err: unknown,
  logs?: unknown
): {
  verdict: "PASS" | "REVERT" | "NOT_SIMULATED";
  reason: string | null;
  errorCode: string | null;
  errorLabel: string | null;
  logExcerpt: string[];
} {
  const logExcerpt = sanitizeSimulationLogs(logs);
  if (err === null) {
    return {
      verdict: "PASS",
      reason: null,
      errorCode: null,
      errorLabel: null,
      logExcerpt,
    };
  }
  if (err === undefined) {
    return {
      verdict: "NOT_SIMULATED",
      reason: "INCOMPLETE_RPC_RESPONSE",
      errorCode: "INCOMPLETE_RPC_RESPONSE",
      errorLabel: "Solana RPC omitted simulation err field",
      logExcerpt,
    };
  }

  const errText = JSON.stringify(err);
  const joinedLogs = Array.isArray(logs)
    ? logs.filter((l): l is string => typeof l === "string").join("\n")
    : "";
  const combined = `${errText}\n${joinedLogs}`;
  const customCode = extractCustomErrorCode(err, Array.isArray(logs) ? logs : []);

  const isUnfunded =
    /InsufficientFundsForFee|AccountNotFound|Attempt to debit an account|insufficient lamports|insufficient funds/i.test(
      combined
    ) ||
    (customCode === "1" && /token|0x1\b|insufficient/i.test(combined));

  if (isUnfunded) {
    return {
      verdict: "NOT_SIMULATED",
      reason: "UNFUNDED_PAYER",
      errorCode: "UNFUNDED_PAYER",
      errorLabel:
        "Payer wallet lacks USDC balance, SOL fee reserve, or initialized ATA",
      logExcerpt,
    };
  }

  const isSlippage =
    customCode === "6001" ||
    customCode === "6024" ||
    /0x1771|0x1788|SlippageToleranceExceeded|ExceedsDesiredSlippageLimit/i.test(
      combined
    );

  if (isSlippage) {
    return {
      verdict: "REVERT",
      reason: "SLIPPAGE_REVERT",
      errorCode: customCode || "6001",
      errorLabel: `SlippageToleranceExceeded (${customCode || "6001"})`,
      logExcerpt,
    };
  }

  return {
    verdict: "REVERT",
    reason: "INSTRUCTION_ERROR",
    errorCode: customCode || "INSTRUCTION_ERROR",
    errorLabel: customCode
      ? `Swap instruction reverted (Custom: ${customCode})`
      : "Swap instruction reverted in simulation",
    logExcerpt,
  };
}

function parsePriceImpactPct(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100 * 10_000) / 10_000;
}

function extractRouteLabels(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") return [];
  const plan = (raw as { routePlan?: unknown }).routePlan;
  if (!Array.isArray(plan)) return [];
  const labels: string[] = [];
  for (const step of plan) {
    const label =
      typeof (step as { swapInfo?: { label?: unknown } })?.swapInfo?.label ===
      "string"
        ? (step as { swapInfo: { label: string } }).swapInfo.label.trim()
        : "";
    if (label && !labels.includes(label)) {
      labels.push(label);
      if (labels.length >= 4) break;
    }
  }
  return labels;
}

export async function simulateGuardedSwap(
  params: GuardedSwapSimulationRequest,
  fetchImpl: typeof fetch = fetch
): Promise<GuardedSwapSimulationResult> {
  const mint = params.mint.trim();
  if (!isValidSolanaAddress(mint) || mint === USDC_MINT) {
    throw new Error("Provide a valid non-USDC Solana token mint address.");
  }

  const sizeUsd = Number(params.sizeUsd);
  if (!Number.isFinite(sizeUsd) || sizeUsd <= 0 || sizeUsd > 50_000) {
    throw new Error("sizeUsd must be a positive number up to 50000.");
  }

  const slippageBps =
    params.slippageBps !== undefined ? Math.round(params.slippageBps) : 50;
  if (!Number.isInteger(slippageBps) || slippageBps < 10 || slippageBps > 2500) {
    throw new Error("slippageBps must be an integer between 10 and 2500.");
  }

  const mode: SimulationMode =
    params.mode === "stress_compare" ? "stress_compare" : "guarded";

  const hasFlow =
    typeof params.medianPoolFlowUsd1m === "number" &&
    Number.isFinite(params.medianPoolFlowUsd1m) &&
    params.medianPoolFlowUsd1m >= 0;
  const flowSource: "client_supplied" | "missing" = hasFlow
    ? "client_supplied"
    : "missing";
  const capacityAssessment = hasFlow
    ? evaluateCopySizeCapacity(sizeUsd, params.medianPoolFlowUsd1m, 1)
    : null;
  const sizeGateStatus = capacityAssessment?.status ?? "unavailable";
  const isGateBlocking =
    capacityAssessment !== null &&
    sizeGateStatus !== "ok" &&
    sizeGateStatus !== "unavailable";
  const sizeGateBypassedForStressTest =
    mode === "stress_compare" && isGateBlocking;

  let upstreamCalls = 0;
  let quotedOutAmountRaw: string | null = null;
  let priceImpactPct: number | null = null;
  let routeLabels: string[] = [];
  let outputTokenProgramId: string | null = null;
  let payerUsed: string | null = null;

  const makeResult = (
    overrides: Partial<GuardedSwapSimulationResult> &
      Pick<GuardedSwapSimulationResult, "verdict">
  ): GuardedSwapSimulationResult => ({
    mint,
    sizeUsd,
    side: "buy",
    slippageBps,
    mode,
    reason: null,
    errorCode: null,
    errorLabel: null,
    logExcerpt: [],
    slot: null,
    unitsConsumed: null,
    quotedOutAmountRaw,
    simulatedInputAtaBalanceRaw: null,
    simulatedOutputAtaBalanceRaw: null,
    priceImpactPct,
    routeLabels,
    outputTokenProgramId,
    payerUsed,
    capacityAssessment,
    sizeGateStatus,
    sizeGateBypassedForStressTest,
    flowSource,
    upstreamCalls,
    readOnly: true,
    nothingSigned: true,
    ...overrides,
  });

  // Enforce missing-flow fail-closed guard BEFORE making any external call in guarded mode
  if (mode === "guarded" && !hasFlow) {
    return makeResult({
      verdict: "NOT_SIMULATED",
      reason: "FLOW_DATA_REQUIRED",
      errorCode: "FLOW_DATA_REQUIRED",
      errorLabel:
        "Guarded mode requires client-supplied 1m pool flow; use stress_compare to bypass the size gate",
      sizeGateBypassedForStressTest: false,
      upstreamCalls: 0,
    });
  }

  // Enforce Parallax 10% flow size gate strictly BEFORE making any external call
  if (mode === "guarded" && isGateBlocking) {
    return makeResult({
      verdict: "BLOCKED_BY_SIZE_GATE",
      reason: "EXCEEDS_10PCT_POOL_FLOW",
      errorLabel:
        capacityAssessment?.headline ??
        "Order size exceeds 10% sampled 1m pool flow threshold",
      sizeGateBypassedForStressTest: false,
      upstreamCalls: 0,
    });
  }

  const quoteBaseUrl = validateJupiterQuoteUrl(
    process.env.JUPITER_QUOTE_URL || DEFAULT_JUPITER_QUOTE_URL
  );
  const swapBaseUrl = validateJupiterSwapUrl(
    process.env.JUPITER_SWAP_URL ||
      quoteBaseUrl.replace(/\/quote$/, "/swap")
  );
  const rpcUrl = validateSolanaRpcUrl(
    process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC
  );

  const callerPayer = params.payerAddress?.trim() || "";
  const envPayer = process.env.PARALLAX_SIM_DRY_RUN_PAYER?.trim() || "";
  const payerAddress = isValidSolanaAddress(callerPayer)
    ? callerPayer
    : isValidSolanaAddress(envPayer)
      ? envPayer
      : null;
  payerUsed = payerAddress;

  const deadlineMs = params.deadlineMs ?? Date.now() + 11_000;
  const timeoutLeft = () => Math.max(800, deadlineMs - Date.now());

  // 1. Live Jupiter Swap v1 Quote (USDC ExactIn)
  const amountRaw = String(Math.max(1, Math.round(sizeUsd * 1_000_000)));
  const quoteUrl = `${quoteBaseUrl}?inputMint=${encodeURIComponent(
    USDC_MINT
  )}&outputMint=${encodeURIComponent(mint)}&amount=${encodeURIComponent(
    amountRaw
  )}&slippageBps=${slippageBps}`;

  let quoteJson: {
    outAmount?: unknown;
    priceImpactPct?: unknown;
    routePlan?: unknown;
  };
  try {
    upstreamCalls += 1;
    const qRes = await fetchImpl(quoteUrl, {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(Math.min(4_000, timeoutLeft())),
    });
    if (!qRes.ok) {
      return makeResult({
        verdict: "NOT_SIMULATED",
        reason: "NO_ROUTE",
        errorCode: `QUOTE_HTTP_${qRes.status}`,
        errorLabel: `Jupiter quote unavailable (HTTP ${qRes.status})`,
      });
    }
    quoteJson = (await qRes.json()) as {
      outAmount?: unknown;
      priceImpactPct?: unknown;
      routePlan?: unknown;
    };
  } catch {
    return makeResult({
      verdict: "NOT_SIMULATED",
      reason: "NO_ROUTE",
      errorCode: "QUOTE_ERROR",
      errorLabel: "Jupiter quote request failed or timed out",
    });
  }

  quotedOutAmountRaw =
    typeof quoteJson?.outAmount === "string" && /^\d+$/.test(quoteJson.outAmount)
      ? quoteJson.outAmount
      : null;
  priceImpactPct = parsePriceImpactPct(quoteJson?.priceImpactPct);
  routeLabels = extractRouteLabels(quoteJson);

  if (!quotedOutAmountRaw) {
    return makeResult({
      verdict: "NOT_SIMULATED",
      reason: "NO_ROUTE",
      errorCode: "NO_ROUTE",
      errorLabel: "No executable Jupiter Swap v1 route found for size",
    });
  }

  if (!payerAddress) {
    return makeResult({
      verdict: "NOT_SIMULATED",
      reason: "NO_PAYER_ADDRESS",
      errorCode: "NO_PAYER_ADDRESS",
      errorLabel:
        "Quote fetched; connect a read-only wallet or provide a payer public address to run simulateTransaction",
      payerUsed: null,
    });
  }

  // 2. Build unsigned swap transaction strictly server-side (NEVER return bytes to client)
  let rawSwapTx: string | null = null;
  try {
    upstreamCalls += 1;
    const swapRes = await fetchImpl(swapBaseUrl, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        quoteResponse: quoteJson,
        userPublicKey: payerAddress,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        skipUserAccountsRpcCalls: true,
      }),
      signal: AbortSignal.timeout(Math.min(4_500, timeoutLeft())),
    });
    if (!swapRes.ok) {
      return makeResult({
        verdict: "NOT_SIMULATED",
        reason: "SWAP_BUILD_ERROR",
        errorCode: `SWAP_HTTP_${swapRes.status}`,
        errorLabel: `Jupiter /swap/v1/swap build failed (HTTP ${swapRes.status})`,
      });
    }
    const swapJson = (await swapRes.json()) as { swapTransaction?: unknown };
    rawSwapTx =
      typeof swapJson?.swapTransaction === "string" &&
      swapJson.swapTransaction.length > 20
        ? swapJson.swapTransaction
        : null;
  } catch {
    return makeResult({
      verdict: "NOT_SIMULATED",
      reason: "SWAP_BUILD_ERROR",
      errorCode: "SWAP_BUILD_ERROR",
      errorLabel: "Jupiter unsigned swap builder failed or timed out",
    });
  }

  if (!rawSwapTx) {
    return makeResult({
      verdict: "NOT_SIMULATED",
      reason: "SWAP_BUILD_ERROR",
      errorCode: "MISSING_UNSIGNED_TX",
      errorLabel: "Jupiter /swap/v1/swap did not return a serialized tx",
    });
  }

  // 3. Detect output mint Token Program (SPL Token vs Token-2022) and derive ATAs
  outputTokenProgramId = TOKEN_PROGRAM_ID;
  try {
    upstreamCalls += 1;
    const mintInfoRes = await fetchImpl(rpcUrl, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [mint, { encoding: "jsonParsed" }],
      }),
      signal: AbortSignal.timeout(Math.min(3_000, timeoutLeft())),
    });
    if (mintInfoRes.ok) {
      const mintInfoJson = (await mintInfoRes.json()) as {
        result?: { value?: { owner?: unknown } | null };
      };
      const owner = mintInfoJson?.result?.value?.owner;
      if (owner === TOKEN_2022_PROGRAM_ID || owner === TOKEN_PROGRAM_ID) {
        outputTokenProgramId = owner;
      }
    }
  } catch {
    // Fallback to classic SPL Token if mint owner probe times out
  }

  const payerPk = new PublicKey(payerAddress);
  const [inputAtaPk] = await PublicKey.findProgramAddress(
    [
      payerPk.toBytes(),
      new PublicKey(TOKEN_PROGRAM_ID).toBytes(),
      new PublicKey(USDC_MINT).toBytes(),
    ],
    ATA_PROGRAM_ID
  );
  const [outputAtaPk] = await PublicKey.findProgramAddress(
    [
      payerPk.toBytes(),
      new PublicKey(outputTokenProgramId).toBytes(),
      new PublicKey(mint).toBytes(),
    ],
    ATA_PROGRAM_ID
  );

  // 4. Read-only Solana RPC simulateTransaction (sigVerify: false, replaceRecentBlockhash: true)
  let simJson: {
    error?: { message?: string };
    result?: {
      context?: { slot?: number };
      value?: {
        err?: unknown;
        logs?: unknown;
        unitsConsumed?: number;
        accounts?: Array<{ data?: [string, string] | null } | null>;
      };
    };
  };
  try {
    upstreamCalls += 1;
    const simRes = await fetchImpl(rpcUrl, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "simulateTransaction",
        params: [
          rawSwapTx,
          {
            encoding: "base64",
            sigVerify: false,
            replaceRecentBlockhash: true,
            innerInstructions: true,
            accounts: {
              encoding: "base64",
              addresses: [inputAtaPk.toBase58(), outputAtaPk.toBase58()],
            },
          },
        ],
      }),
      signal: AbortSignal.timeout(Math.min(4_500, timeoutLeft())),
    });
    if (!simRes.ok) {
      return makeResult({
        verdict: "NOT_SIMULATED",
        reason: "RPC_ERROR",
        errorCode: `RPC_HTTP_${simRes.status}`,
        errorLabel: `Solana RPC simulateTransaction failed (HTTP ${simRes.status})`,
      });
    }
    simJson = (await simRes.json()) as typeof simJson;
  } catch {
    return makeResult({
      verdict: "NOT_SIMULATED",
      reason: "RPC_ERROR",
      errorCode: "RPC_TIMEOUT",
      errorLabel: "Solana RPC simulateTransaction timed out or failed",
    });
  }

  const simVal = simJson?.result?.value;
  if (!simVal || typeof simVal !== "object" || simJson?.error) {
    return makeResult({
      verdict: "NOT_SIMULATED",
      reason: "RPC_ERROR",
      errorCode: "RPC_ERROR",
      errorLabel: "Solana RPC returned a simulation error",
      slot:
        typeof simJson?.result?.context?.slot === "number"
          ? simJson.result.context.slot
          : null,
    });
  }

  const hasErrField = Object.prototype.hasOwnProperty.call(simVal, "err");
  const parsedSlot =
    typeof simJson.result?.context?.slot === "number" &&
    Number.isInteger(simJson.result.context.slot) &&
    simJson.result.context.slot > 0
      ? simJson.result.context.slot
      : null;
  const parsedCu =
    typeof simVal.unitsConsumed === "number" &&
    Number.isInteger(simVal.unitsConsumed) &&
    simVal.unitsConsumed >= 0
      ? simVal.unitsConsumed
      : null;

  if (!hasErrField || (simVal.err === null && (parsedSlot === null || parsedCu === null))) {
    return makeResult({
      verdict: "NOT_SIMULATED",
      reason: "INCOMPLETE_RPC_RESPONSE",
      errorCode: "INCOMPLETE_RPC_RESPONSE",
      errorLabel: "Solana RPC response lacked required slot, compute units, or err field",
      logExcerpt: sanitizeSimulationLogs(simVal.logs),
      slot: parsedSlot,
      unitsConsumed: parsedCu,
    });
  }

  const classified = classifySimulationOutcome(simVal.err, simVal.logs);
  const simulatedInputAtaBalanceRaw = decodeSplTokenAccountAmount(
    simVal.accounts?.[0]?.data?.[0]
  );
  const simulatedOutputAtaBalanceRaw = decodeSplTokenAccountAmount(
    simVal.accounts?.[1]?.data?.[0]
  );

  return makeResult({
    verdict: classified.verdict,
    reason: classified.reason,
    errorCode: classified.errorCode,
    errorLabel: classified.errorLabel,
    logExcerpt: classified.logExcerpt,
    slot: parsedSlot,
    unitsConsumed: parsedCu,
    simulatedInputAtaBalanceRaw,
    simulatedOutputAtaBalanceRaw,
  });
}
