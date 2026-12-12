import rawCalibration from "../../retest/calibration.json";

export interface CalibrationBootstrapCi {
  resamples: number;
  clusterCount: number;
  coverage95Ci: [number, number] | null;
  maeBps95Ci: [number, number] | null;
}

export interface CalibrationSlice {
  horizonSec: number;
  sizeUsd: number;
  pairedCount: number;
  noRouteCount: number;
  lateCount: number;
  errorCount: number;
  missingOhlcvCount: number;
  conservativeCoverage: number | null;
  underestimateCount: number;
  underestimateP90Bps: number | null;
  maeBps: number | null;
  medianSignedErrorBps: number | null;
  medianRealizedDragBps: number | null;
  medianModeledDragBps: number | null;
  bootstrap95Ci: CalibrationBootstrapCi;
}

export interface CalibrationConfusion {
  sizesUsd: number[];
  thresholdSharePct: number;
  actualFailRule: string;
  total: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number | null;
  recall: number | null;
  accuracy: number | null;
}

export interface CalibrationFlat35Baseline {
  horizonSec: number;
  sizeUsd: number;
  pairedCount: number;
  modelMaeBps: number | null;
  flat35MaeBps: number | null;
  modelCoverage: number | null;
  flat35Coverage: number | null;
  aboveFloorCount: number;
  aboveFloorCoveredCount: number;
  note: string;
}

export interface EmpiricalCalibrationReport {
  version: string;
  generatedAt: string;
  qualification: "full" | "pilot";
  label: string;
  gates: {
    minPaired30s100: number;
    minActivePools: number;
    minActiveDexes: number;
    observedPaired30s100: number;
    observedActivePools: number;
    observedActiveDexes: number;
  };
  chain: {
    planSha256: string;
    headHash: string;
    verifiedRecords: number;
  };
  collection: {
    swapEvents: number;
    alignedPoolMintEvents: number;
    poolStreamEvents: number;
    watchlistEvents: number;
    sessionStartedAt: string | null;
    sessionEndedAt: string | null;
    sessionDurationHours: number;
    exclusionCount: number;
    exclusionsByReason: Record<string, number>;
    postAuditFilter: {
      missingPool: number;
      unlistedPool: number;
      wrongMint: number;
      missingCandle: number;
      priceScaleExcluded: number;
    };
    wsGapCount: number;
    manifestPoolCount: number;
    activePoolCount: number;
    activeDexCount: number;
    deadPools: Array<{
      symbol: string;
      poolAddress: string;
      dex: string;
      tier: string;
    }>;
  };
  primary: {
    horizon30s_100usd: CalibrationSlice;
    horizon30s_25usd: CalibrationSlice;
    horizon30s_1000usd: CalibrationSlice;
  };
  matrix: Record<string, CalibrationSlice>;
  sizeGateConfusion: {
    usd1000At30s: CalibrationConfusion;
    usd25At30s: CalibrationConfusion;
    combined25And1000At30s: CalibrationConfusion;
  };
  supplemental?: {
    flat35Baseline30s100: CalibrationFlat35Baseline;
  };
}

export function getEmpiricalCalibrationSummary(): EmpiricalCalibrationReport {
  return rawCalibration as unknown as EmpiricalCalibrationReport;
}
