"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Play, ShieldAlert, ShieldCheck, Wallet } from "lucide-react";
import type { ApiXrayTrace } from "@/lib/coingecko-types";

export interface GuardedSimResultView {
  mint: string;
  sizeUsd: number;
  side: "buy";
  slippageBps: number;
  mode: "guarded" | "stress_compare";
  verdict: "PASS" | "REVERT" | "NOT_SIMULATED" | "BLOCKED_BY_SIZE_GATE";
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
  sizeGateStatus: "ok" | "tight" | "exceeds" | "unavailable";
  sizeGateBypassedForStressTest: boolean;
  flowSource?: "client_supplied" | "missing";
  upstreamCalls: number;
  readOnly: boolean;
  nothingSigned: boolean;
}

interface GuardedSimCardProps {
  mint: string | null;
  tokenSymbol: string;
  safeSizeUsd: number;
  medianPoolFlowUsd1m: number | null;
  connectedAddress?: string | null;
  onAppendXray?: (trace: ApiXrayTrace) => void;
}

function verdictBadge(sim: GuardedSimResultView): {
  label: string;
  cls: string;
} {
  switch (sim.verdict) {
    case "PASS":
      return {
        label: "RPC PASS",
        cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
      };
    case "BLOCKED_BY_SIZE_GATE":
      return {
        label: "BLOCKED BY 10% SIZE GATE",
        cls: "border-indigo-200 bg-indigo-50 text-indigo-700",
      };
    case "REVERT":
      return {
        label:
          sim.reason === "SLIPPAGE_REVERT"
            ? `REVERT (${sim.errorCode ?? "6001"})`
            : `REVERT (${sim.errorCode ?? "ERR"})`,
        cls: "border-rose-200 bg-rose-50 text-rose-700",
      };
    default:
      return {
        label: "NOT SIMULATED",
        cls: "border-amber-200 bg-amber-50 text-amber-800",
      };
  }
}

export function GuardedSimCard({
  mint,
  tokenSymbol,
  safeSizeUsd,
  medianPoolFlowUsd1m,
  connectedAddress = null,
  onAppendXray,
}: GuardedSimCardProps) {
  const [stressBypass, setStressBypass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [simState, setSimState] = useState<{
    ctx: string;
    safeRes: GuardedSimResultView | null;
    stressRes: GuardedSimResultView | null;
    error: string | null;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const normalizedSafeSize =
    Number.isFinite(safeSizeUsd) && safeSizeUsd >= 10
      ? Math.min(Math.round(safeSizeUsd), 250)
      : 25;
  const stressSizeUsd = 1000;
  const currentCtx = `${mint ?? "none"}:${normalizedSafeSize}:${medianPoolFlowUsd1m ?? "none"}:${connectedAddress ?? "none"}:${stressBypass}`;

  const latestCtxRef = useRef(currentCtx);

  useEffect(() => {
    latestCtxRef.current = currentCtx;
    const controller = abortRef.current;
    return () => {
      controller?.abort();
    };
  }, [currentCtx]);

  if (!mint) {
    return null;
  }

  const activeError = simState?.ctx === currentCtx ? simState.error : null;
  const safeRes = simState?.ctx === currentCtx ? simState.safeRes : null;
  const stressRes = simState?.ctx === currentCtx ? simState.stressRes : null;

  async function runComparison() {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const reqCtx = currentCtx;
    setLoading(true);
    setSimState({ ctx: reqCtx, safeRes: null, stressRes: null, error: null });
    const startedAt = Date.now();

    try {
      const makeReq = (
        sizeUsd: number,
        mode: "guarded" | "stress_compare"
      ) =>
        fetch("/api/simulate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            mint,
            sizeUsd,
            slippageBps: 50,
            medianPoolFlowUsd1m,
            mode,
            payerAddress: connectedAddress || null,
          }),
        });

      const [r1, r2] = await Promise.all([
        makeReq(normalizedSafeSize, "guarded"),
        makeReq(stressSizeUsd, stressBypass ? "stress_compare" : "guarded"),
      ]);

      const d1 = (await r1.json()) as {
        simulation?: GuardedSimResultView;
        error?: string;
      };
      const d2 = (await r2.json()) as {
        simulation?: GuardedSimResultView;
        error?: string;
      };

      if (!r1.ok || !d1.simulation) {
        const msg =
          r1.status === 429
            ? "Rate limit reached (3 requests/min per IP). Wait ~60s before re-running."
            : d1.error || `Simulation HTTP ${r1.status}`;
        throw new Error(msg);
      }
      if (!r2.ok || !d2.simulation) {
        const msg =
          r2.status === 429
            ? "Rate limit reached (3 requests/min per IP). Wait ~60s before re-running."
            : d2.error || `$1,000 simulation HTTP ${r2.status}`;
        throw new Error(msg);
      }

      if (reqCtx !== latestCtxRef.current) return;
      setSimState({
        ctx: reqCtx,
        safeRes: d1.simulation,
        stressRes: d2.simulation,
        error: null,
      });

      onAppendXray?.({
        label: `Solana RPC Simulate ($${normalizedSafeSize} vs $1,000 · ${tokenSymbol})`,
        endpoint: "/api/simulate",
        latencyMs: Date.now() - startedAt,
        fetchedAt: new Date().toISOString(),
        docsUrl: "https://solana.com/docs/rpc/http/simulatetransaction",
        ok: true,
        note: `Safe=${d1.simulation.verdict} · $1k=${d2.simulation.verdict} · 0 CG calls`,
      });
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      if (reqCtx !== latestCtxRef.current) return;
      setSimState({
        ctx: reqCtx,
        safeRes: null,
        stressRes: null,
        error:
          err instanceof Error
            ? err.message
            : "Execution simulation failed. Please retry.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-white/90 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#111526]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#4F5BFF]" />
            <span>
              Non-Custodial Mainnet Execution Check ({tokenSymbol})
            </span>
          </div>
          <p className="text-[10px] text-slate-500">
            Read-Only · sigVerify: false · Nothing is signed or broadcast · Uses wallet-level median 1m flow from this audit (limit 3 req/min per IP).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void runComparison()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#111526] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1e2540] disabled:opacity-60 transition cursor-pointer"
        >
          {loading ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Play className="h-3 w-3" />
          )}
          <span>
            Simulate ${normalizedSafeSize} vs $1,000 (Mainnet RPC)
          </span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={stressBypass}
            onChange={(e) => {
              abortRef.current?.abort();
              setSimState(null);
              setStressBypass(e.target.checked);
            }}
            className="h-3 w-3 rounded border-slate-300 text-[#4F5BFF]"
          />
          <span>
            Bypass 10% flow gate on $1,000 (stress-compare Jupiter quote + RPC)
          </span>
        </label>
        <span className="inline-flex items-center gap-1 font-mono">
          <Wallet className="h-3 w-3 text-slate-400" />
          {connectedAddress
            ? `Payer: ${connectedAddress.slice(0, 4)}...${connectedAddress.slice(-4)}`
            : "No payer connected (quote-only dry-run unless dry-run payer set)"}
        </span>
      </div>

      {activeError ? (
        <div className="flex items-center gap-1.5 rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{activeError}</span>
        </div>
      ) : null}

      {safeRes || stressRes ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[safeRes, stressRes].map((sim, idx) => {
            if (!sim) return null;
            const badge = verdictBadge(sim);
            return (
              <div
                key={`${sim.sizeUsd}-${idx}`}
                className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono font-bold text-[#111526]">
                    ${sim.sizeUsd.toLocaleString("en-US")} {tokenSymbol}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wide ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-slate-600 font-mono">
                  <span>
                    Slot: {sim.slot !== null ? sim.slot.toLocaleString("en-US") : "N/A"}
                  </span>
                  <span>
                    CU: {sim.unitsConsumed !== null ? sim.unitsConsumed.toLocaleString("en-US") : "N/A"}
                  </span>
                  <span>
                    Impact:{" "}
                    {sim.priceImpactPct !== null
                      ? `${sim.priceImpactPct.toFixed(2)}%`
                      : "N/A"}
                  </span>
                  <span>Calls: {sim.upstreamCalls}</span>
                </div>
                {sim.routeLabels.length > 0 ? (
                  <div className="text-[10px] text-slate-500 truncate">
                    Route: {sim.routeLabels.join(" -> ")}
                  </div>
                ) : null}
                {sim.errorLabel ? (
                  <div className="text-[10px] text-slate-600 leading-snug">
                    {sim.errorLabel}
                  </div>
                ) : null}
                {sim.verdict === "PASS" && sim.simulatedOutputAtaBalanceRaw ? (
                  <div className="text-[10px] text-slate-500 font-mono truncate">
                    Post-sim ATA balance (raw): {sim.simulatedOutputAtaBalanceRaw}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
