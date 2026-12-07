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
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/35 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl border-l border-[#E6E3DC]">
        <div className="flex items-center justify-between border-b border-[#E6E3DC] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E]">
              <Radar className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#1C1917]">
                CoinGecko, Jupiter &amp; Solana RPC Trace
              </h2>
              <p className="text-xs text-[#6B665E]">
                Every recorded or live endpoint powering this view
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B665E] hover:bg-[#F3F1EC] hover:text-[#1C1917]"
            aria-label="Close API X-Ray drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {traces.length === 0 ? (
            <p className="text-sm text-[#6B665E]">
              Run any token or wallet audit to inspect live CoinGecko Analyst
              API requests and timings.
            </p>
          ) : (
            traces.map((trace, idx) => (
              <div
                key={`${trace.endpoint}-${idx}`}
                className="rounded-xl border border-[#E6E3DC] bg-[#FAF9F6] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1C1917]">
                    {trace.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                        trace.ok
                          ? "bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]"
                          : "bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]"
                      }`}
                    >
                      {trace.ok ? `${trace.latencyMs}ms` : "Skipped / N/A"}
                    </span>
                    <a
                      href={trace.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                    >
                      Docs <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
                <div className="rounded-lg border border-[#E6E3DC] bg-white px-3 py-2 font-mono text-xs text-[#1C1917] break-all">
                  {trace.endpoint.startsWith("GET ") ||
                  trace.endpoint.startsWith("POST ")
                    ? trace.endpoint
                    : `${trace.endpoint.startsWith("Solana RPC") ? "POST" : "GET"} ${trace.endpoint}`}
                </div>
                {trace.note ? (
                  <p className="text-xs text-[#B45309]">{trace.note}</p>
                ) : null}
              </div>
            ))
          )}
        </div>

        <div className="border-t border-[#E6E3DC] bg-[#F3F1EC] px-6 py-3 text-xs text-[#57534E] flex items-center justify-between">
          <span>
            <strong className="text-[#1C1917]">Data by CoinGecko API</strong>{" "}
            (Analyst Plan)
          </span>
          <span>Server-only proxy</span>
        </div>
      </div>
    </div>
  );
}
