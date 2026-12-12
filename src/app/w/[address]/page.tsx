import { Suspense } from "react";
import type { Metadata } from "next";
import { ParallaxApp } from "@/components/ParallaxApp";
import { isCoinGeckoConfigured } from "@/lib/coingecko";
import { isBase58String, isValidSolDomain } from "@/lib/forensics";
import {
  getDemoTokenAudit,
  getDemoWalletAudit,
  getDemoWalletsSnapshotAt,
  getRealityIndexSummary,
  getShowdownWalletSnapshots,
} from "@/lib/reality-index";

const SHOWDOWN_WALLETS = [
  "3WxibuvNHxSfMY5mBXfzqmbA3svtKpWBUtCqan33PxJS",
  "GZetT3iRmhuzuT1gkSk69MXMe8hRJZJGz1PPdKW1J2vq",
  "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
];

function normalizeRouteTarget(raw: string): string {
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ address: string }>;
}): Promise<Metadata> {
  const resolved = await params;
  const target = normalizeRouteTarget(resolved.address);
  const validAddr = isBase58String(target, 32, 44);
  const validDomain = !validAddr && isValidSolDomain(target);
  const snap = validAddr ? getDemoWalletAudit(target) : null;

  let title = "Parallax · Solana Wallet Audit";
  let description =
    "Check copyability score, +10s to +3m delay drag, relayer masking, and 1m pool flow capacity on Parallax.";
  if (snap?.audit) {
    const score =
      snap.audit.copyabilityScore !== null
        ? `${snap.audit.copyabilityScore}/100`
        : "Unscored";
    const snapIso = snap.audit.fetchedAt || getDemoWalletsSnapshotAt();
    const snapLabel = `${snapIso.slice(0, 10)} ${snapIso.slice(11, 16)} UTC`;
    const shortW = `${target.slice(0, 5)}...${target.slice(-4)}`;
    title = `Parallax: ${shortW} · ${score} ${snap.audit.verdictLabel}`;
    const baseDesc = snap.audit.flags?.[0] ?? description;
    description = `${baseDesc} (Snapshot as of ${snapLabel})`;
  } else if (validAddr || validDomain) {
    const shortW = validAddr
      ? `${target.slice(0, 5)}...${target.slice(-4)}`
      : target;
    title = `Parallax Audit · ${shortW}`;
  }

  const ogPath = validAddr
    ? `/api/og?wallet=${encodeURIComponent(target)}`
    : "/api/og";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `https://parallax.tatthang.io/w/${encodeURIComponent(target)}`,
      siteName: "Parallax",
      type: "website",
      images: [{ url: ogPath, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogPath],
    },
  };
}

async function WalletShareContent({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const resolved = await params;
  const target = normalizeRouteTarget(resolved.address);
  const validTarget =
    isBase58String(target, 32, 44) || isValidSolDomain(target) ? target : "";

  const summary = getRealityIndexSummary();
  const initialServerMode = isCoinGeckoConfigured() ? "live" : "demo";
  const initialTokenAudit = getDemoTokenAudit(
    "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx"
  );
  const baseSnapshots = getShowdownWalletSnapshots(SHOWDOWN_WALLETS);
  const extraTargetSnap =
    validTarget && !baseSnapshots[validTarget]
      ? getDemoWalletAudit(validTarget)
      : null;
  const initialCompareSnapshots = extraTargetSnap
    ? { ...baseSnapshots, [validTarget]: extraTargetSnap }
    : baseSnapshots;
  const initialCompareSnapshotAt = getDemoWalletsSnapshotAt();

  return (
    <ParallaxApp
      initialIndex={summary}
      initialServerMode={initialServerMode}
      initialTokenAudit={initialTokenAudit}
      initialCompareSnapshots={initialCompareSnapshots}
      initialCompareSnapshotAt={initialCompareSnapshotAt}
      initialWalletOverride={validTarget}
    />
  );
}

export default function WalletSharePage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F4F5F9] text-sm font-semibold text-slate-500">
          Loading Parallax Wallet Audit...
        </div>
      }
    >
      <WalletShareContent params={params} />
    </Suspense>
  );
}
