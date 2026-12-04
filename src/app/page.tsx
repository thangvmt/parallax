import { Suspense } from "react";
import { ParallaxApp } from "@/components/ParallaxApp";
import { isCoinGeckoConfigured } from "@/lib/coingecko";
import {
  getDemoTokenAudit,
  getDemoWalletsSnapshotAt,
  getRealityIndexSummary,
  getShowdownWalletSnapshots,
} from "@/lib/reality-index";

const SHOWDOWN_WALLETS = [
  "AEtL29wgARtujVynpgoDtUMLvM7NmZ6WALcjD2NjU8Dk",
  "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
  "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
];

export default function Home() {
  const summary = getRealityIndexSummary();
  const initialServerMode = isCoinGeckoConfigured() ? "live" : "demo";
  const initialTokenAudit = getDemoTokenAudit(
    "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx"
  );
  const initialCompareSnapshots = getShowdownWalletSnapshots(SHOWDOWN_WALLETS);
  const initialCompareSnapshotAt = getDemoWalletsSnapshotAt();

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
        initialCompareSnapshots={initialCompareSnapshots}
        initialCompareSnapshotAt={initialCompareSnapshotAt}
      />
    </Suspense>
  );
}
