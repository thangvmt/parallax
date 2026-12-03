import { Suspense } from "react";
import { ParallaxApp } from "@/components/ParallaxApp";
import { isCoinGeckoConfigured } from "@/lib/coingecko";
import { getDemoTokenAudit, getRealityIndexSummary } from "@/lib/reality-index";

export default function Home() {
  const summary = getRealityIndexSummary();
  const initialServerMode = isCoinGeckoConfigured() ? "live" : "demo";
  const initialTokenAudit = getDemoTokenAudit(
    "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx"
  );

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F4F5F9] text-sm font-semibold text-slate-500">
          Loading Parallax...
        </div>
      }
    >
      <ParallaxApp
        initialIndex={summary}
        initialServerMode={initialServerMode}
        initialTokenAudit={initialTokenAudit}
      />
    </Suspense>
  );
}
