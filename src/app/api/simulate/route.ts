import { NextRequest } from "next/server";
import { evaluateCopySizeCapacity } from "@/lib/forensics";
import { USDC_MINT } from "@/lib/jupiter";
import {
  acquireAuditSlot,
  checkRateLimit,
  checkSameOriginRequest,
  consumeSharedUpstreamBudget,
  forbiddenOriginResponse,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
  recordUsageMetric,
} from "@/lib/rate-limit";
import {
  getSimulateCache,
  type SimulationMode,
  simulateGuardedSwap,
} from "@/lib/simulate";
import { isValidSolanaAddress } from "@/lib/solana";

export const maxDuration = 15;

export async function POST(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("simulate", getClientIp(request), 3);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return noStoreJson({ error: "Provide a valid JSON request object." }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return noStoreJson({ error: "Invalid JSON request body." }, 400);
  }

  const mint = typeof body.mint === "string" ? body.mint.trim() : "";
  if (!isValidSolanaAddress(mint) || mint === USDC_MINT) {
    return noStoreJson(
      { error: "Provide a valid non-USDC Solana token mint address." },
      400
    );
  }

  const sizeUsd =
    typeof body.sizeUsd === "number" ? body.sizeUsd : Number(body.sizeUsd);
  if (!Number.isFinite(sizeUsd) || sizeUsd <= 0 || sizeUsd > 50_000) {
    return noStoreJson(
      { error: "sizeUsd must be a positive number up to 50000." },
      400
    );
  }

  let slippageBps = 50;
  if (body.slippageBps !== undefined && body.slippageBps !== null) {
    const parsedSlip =
      typeof body.slippageBps === "number"
        ? body.slippageBps
        : Number(body.slippageBps);
    if (
      !Number.isInteger(parsedSlip) ||
      parsedSlip < 10 ||
      parsedSlip > 2500
    ) {
      return noStoreJson(
        { error: "slippageBps must be an integer between 10 and 2500." },
        400
      );
    }
    slippageBps = parsedSlip;
  }

  let medianPoolFlowUsd1m: number | null = null;
  if (
    body.medianPoolFlowUsd1m !== undefined &&
    body.medianPoolFlowUsd1m !== null
  ) {
    const parsedFlow =
      typeof body.medianPoolFlowUsd1m === "number"
        ? body.medianPoolFlowUsd1m
        : Number(body.medianPoolFlowUsd1m);
    if (!Number.isFinite(parsedFlow) || parsedFlow < 0) {
      return noStoreJson(
        { error: "medianPoolFlowUsd1m must be a non-negative number." },
        400
      );
    }
    medianPoolFlowUsd1m = parsedFlow;
  }

  let mode: SimulationMode = "guarded";
  if (body.mode !== undefined && body.mode !== null) {
    if (body.mode !== "guarded" && body.mode !== "stress_compare") {
      return noStoreJson(
        { error: "mode must be guarded or stress_compare." },
        400
      );
    }
    mode = body.mode;
  }

  let payerAddress: string | null = null;
  if (body.payerAddress !== undefined && body.payerAddress !== null) {
    if (typeof body.payerAddress !== "string") {
      return noStoreJson({ error: "Invalid payerAddress." }, 400);
    }
    const trimmed = body.payerAddress.trim();
    if (trimmed.length > 0) {
      if (!isValidSolanaAddress(trimmed)) {
        return noStoreJson(
          { error: "payerAddress must be a valid Solana public address." },
          400
        );
      }
      payerAddress = trimmed;
    }
  }

  // Zero-upstream-budget fast paths for guarded mode: missing flow or blocked size gate
  if (mode === "guarded") {
    if (medianPoolFlowUsd1m === null) {
      const missingFlow = await simulateGuardedSwap({
        mint,
        sizeUsd,
        slippageBps,
        medianPoolFlowUsd1m: null,
        mode,
        payerAddress,
      });
      return noStoreJson({
        simulation: missingFlow,
        xray: {
          label: "Parallax 10% Pool-Flow Guard (Flow Data Required)",
          upstreamCalls: 0,
          coingeckoCalls: 0,
          cacheHit: false,
        },
      });
    }
    const cap = evaluateCopySizeCapacity(sizeUsd, medianPoolFlowUsd1m, 1);
    if (cap.status !== "ok" && cap.status !== "unavailable") {
      const blocked = await simulateGuardedSwap({
        mint,
        sizeUsd,
        slippageBps,
        medianPoolFlowUsd1m,
        mode,
        payerAddress,
      });
      return noStoreJson({
        simulation: blocked,
        xray: {
          label: "Parallax 10% Pool-Flow Guard (Blocked Before RPC)",
          upstreamCalls: 0,
          coingeckoCalls: 0,
          cacheHit: false,
        },
      });
    }
  }

  const releaseSlot = acquireAuditSlot();
  if (!releaseSlot) {
    const resp = noStoreJson(
      { error: "Simulation capacity reached. Please retry shortly." },
      503
    );
    resp.headers.set("Retry-After", "3");
    return resp;
  }

  let metricOutcome: "ok" | "error" = "error";
  try {
    const budget = await consumeSharedUpstreamBudget(2);
    if (!budget.allowed) {
      if (budget.backend === "redis_error") {
        return noStoreJson(
          { error: "Shared rate budget backend unavailable. Retry shortly." },
          503
        );
      }
      return rateLimitResponse(budget.resetSec);
    }

    const amountRaw = String(Math.max(1, Math.round(sizeUsd * 1_000_000)));
    const flowKey =
      medianPoolFlowUsd1m !== null
        ? String(Math.round(medianPoolFlowUsd1m * 100))
        : "none";
    const cacheKey = `${mint}:${amountRaw}:${slippageBps}:${mode}:${flowKey}:${payerAddress ?? "none"}`;
    let executedLive = false;
    const simulation = await getSimulateCache().getOrRun(cacheKey, async () => {
      executedLive = true;
      const result = await simulateGuardedSwap({
        mint,
        sizeUsd,
        slippageBps,
        medianPoolFlowUsd1m,
        mode,
        payerAddress,
        deadlineMs: Date.now() + 11_000,
      });
      return {
        value: result,
        cacheable:
          result.verdict === "PASS" ||
          result.verdict === "REVERT" ||
          result.reason === "NO_PAYER_ADDRESS",
        ttlMs: 15_000,
        shareInRedis: false,
      };
    });

    const cacheHit = !executedLive;
    metricOutcome = "ok";
    return noStoreJson({
      simulation,
      xray: {
        label:
          mode === "stress_compare"
            ? "Solana RPC simulateTransaction (Size-Gate Bypass Stress Compare)"
            : "Solana RPC Guarded Execution Simulation (sigVerify: false)",
        upstreamCalls: cacheHit ? 0 : simulation.upstreamCalls,
        coingeckoCalls: 0,
        cacheHit,
      },
    });
  } catch {
    return noStoreJson({ error: "Failed to run execution simulation." }, 502);
  } finally {
    releaseSlot();
    await recordUsageMetric(request, {
      route: "simulate",
      outcome: metricOutcome,
      target: mint,
    });
  }
}
