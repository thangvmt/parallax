"use client";

import { ExternalLink, Radar, X } from "lucide-react";
import type { ApiXrayTrace } from "@/lib/coingecko-types";

interface ApiXrayDrawerProps {
  open: boolean;
  onClose: () => void;
  traces: ApiXrayTrace[];
}

export function ApiXrayDrawer({ open, onClose, traces }: ApiXrayDrawerProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#181C2E]/35 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl border-l border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#EEF0FF] text-[#4F5BFF]">
              <Radar className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#181C2E]">
                CoinGecko, Jupiter &amp; Solana RPC Trace
              </h2>
              <p className="text-xs text-slate-500">
                Every live endpoint powering the current screen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close API X-Ray drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {traces.length === 0 ? (
            <p className="text-sm text-slate-500">
              Run any token or wallet audit to inspect live CoinGecko Analyst
              API requests and timings.
            </p>
          ) : (
            traces.map((trace, idx) => (
              <div
                key={`${trace.endpoint}-${idx}`}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#181C2E]">
                    {trace.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        trace.ok
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {trace.ok ? `${trace.latencyMs}ms` : "Skipped / N/A"}
                    </span>
                    <a
                      href={trace.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4F5BFF] hover:underline"
                    >
                      Docs <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
                <div className="rounded-xl bg-[#181C2E] px-3 py-2 font-mono text-[11px] text-slate-200 break-all">
                  {trace.endpoint.startsWith("GET ") ||
                  trace.endpoint.startsWith("POST ")
                    ? trace.endpoint
                    : `${trace.endpoint.startsWith("Solana RPC") ? "POST" : "GET"} ${trace.endpoint}`}
                </div>
                {trace.note ? (
                  <p className="text-xs text-amber-700">{trace.note}</p>
                ) : null}
              </div>
            ))
          )}
        </div>

        <div className="border-t border-slate-200 bg-slate-50 px-6 py-3 text-xs text-slate-500 flex items-center justify-between">
          <span>
            <strong className="text-slate-700">Data by CoinGecko API</strong>{" "}
            (Analyst Plan)
          </span>
          <span>Server-only proxy</span>
        </div>
      </div>
    </div>
  );
}
