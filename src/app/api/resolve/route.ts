import { NextRequest, NextResponse } from "next/server";
import {
  CoinGeckoApiError,
  getSolanaTokenOverview,
  isCoinGeckoConfigured,
} from "@/lib/coingecko";
import {
  CoalescedCache,
  applyCacheHeaders,
  checkRateLimit,
  checkSameOriginRequest,
  forbiddenOriginResponse,
  getClientIp,
  noStoreJson,
  rateLimitResponse,
  recordUsageMetric,
} from "@/lib/rate-limit";
import {
  getDemoTokenAudit,
  getDemoWalletAudit,
} from "@/lib/reality-index";
import { validateTokenOverviewPayload } from "@/lib/schemas";
import {
  inspectSolanaAccount,
  isValidSolanaAddress,
  normalizeSolDomain,
  resolveSolDomainToAddress,
} from "@/lib/solana";

export const maxDuration = 15;

interface ResolveResult {
  kind: "token" | "wallet";
  degraded: boolean;
  resolvedAddress?: string;
  resolvedAt?: string;
  ownerVerified?: boolean;
  emptyAccount?: boolean;
  programRejected?: boolean;
  unsupportedDomainReason?:
    | "off_curve_owner"
    | "non_wallet_target"
    | "empty_owner_account"
    | "unverified_owner_account"
    | null;
}

function isValidSharedResolveResult(value: unknown): value is ResolveResult {
  if (!value || typeof value !== "object") return false;
  const v = value as ResolveResult;
  return (
    (v.kind === "token" || v.kind === "wallet") &&
    v.degraded === false &&
    (v.resolvedAddress === undefined ||
      (typeof v.resolvedAddress === "string" &&
        isValidSolanaAddress(v.resolvedAddress))) &&
    !v.emptyAccount &&
    !v.programRejected &&
    !v.unsupportedDomainReason
  );
}

const resolveCache = new CoalescedCache<ResolveResult>(500, {
  sharedNamespace: "resolve:v4",
  sharedTtlSec: 120,
  validateShared: isValidSharedResolveResult,
});

export async function GET(request: NextRequest) {
  const originCheck = checkSameOriginRequest(request);
  if (!originCheck.allowed) {
    return forbiddenOriginResponse();
  }

  const rl = checkRateLimit("resolve", getClientIp(request), 30);
  if (!rl.allowed) {
    return rateLimitResponse(rl.resetSec);
  }

  const rawAddress = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  const solDomain = normalizeSolDomain(rawAddress);

  if (solDomain) {
    if (!isCoinGeckoConfigured()) {
      return noStoreJson(
        {
          error:
            "Cannot resolve .sol domains in offline Zero-Key Demo Mode. Add COINGECKO_API_KEY to .env.local or paste a pre-verified Base58 address.",
          mode: "demo",
          demoMode: true,
        },
        503
      );
    }

    let metricOutcome: "ok" | "error" = "error";

    try {
      const snsResult = await resolveCache.getOrRun(`sns:${solDomain}`, async () => {
      const deadlineMs = Date.now() + 7_000;
      const resolved = await resolveSolDomainToAddress(solDomain, deadlineMs);
      if (resolved.rpcErrored) {
        return {
          cacheable: false,
          ttlMs: 0,
          value: { kind: "wallet" as const, degraded: true },
        };
      }
      if (resolved.unsupportedReason === "off_curve_owner") {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            kind: "wallet" as const,
            degraded: false,
            unsupportedDomainReason: "off_curve_owner" as const,
          },
        };
      }
      if (resolved.notFound || !resolved.resolvedAddress) {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            kind: "wallet" as const,
            degraded: false,
            emptyAccount: true,
          },
        };
      }

      const ownerCheck = await inspectSolanaAccount(
        resolved.resolvedAddress,
        Math.min(deadlineMs, Date.now() + 3_000)
      );
      if (ownerCheck.rpcErrored) {
        return {
          cacheable: false,
          ttlMs: 0,
          value: { kind: "wallet" as const, degraded: true },
        };
      }
      if (ownerCheck.kind === "mint" || ownerCheck.kind === "program") {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            kind: "wallet" as const,
            degraded: false,
            unsupportedDomainReason: "non_wallet_target" as const,
          },
        };
      }
      if (ownerCheck.kind === "empty") {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            kind: "wallet" as const,
            degraded: false,
            unsupportedDomainReason: "empty_owner_account" as const,
          },
        };
      }
      if (ownerCheck.kind !== "wallet") {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            kind: "wallet" as const,
            degraded: false,
            unsupportedDomainReason: "unverified_owner_account" as const,
          },
        };
      }

      return {
        cacheable: true,
        ttlMs: 120_000,
        value: {
          kind: "wallet" as const,
          degraded: false,
          ownerVerified: true,
          resolvedAddress: resolved.resolvedAddress,
          resolvedAt: resolved.resolvedAt ?? new Date().toISOString(),
        },
      };
    });

    if (snsResult.degraded) {
      return noStoreJson(
        {
          error: `Solana RPC could not resolve '${solDomain}' right now. Please retry or paste the Base58 wallet address.`,
          mode: "live",
          demoMode: false,
        },
        503
      );
    }
    if (snsResult.unsupportedDomainReason === "off_curve_owner") {
      return noStoreJson(
        {
          error: `Unsupported .sol domain ('${solDomain}'): owner is an off-curve PDA (likely NFT-wrapped or program-owned). Only classic un-wrapped .sol registry owners are supported; paste the underlying Base58 wallet address.`,
          mode: "live",
          demoMode: false,
        },
        422
      );
    }
    if (snsResult.unsupportedDomainReason === "non_wallet_target") {
      return noStoreJson(
        {
          error: `Unsupported .sol domain ('${solDomain}'): registry owner resolves to a token mint or executable program, not a trader wallet.`,
          mode: "live",
          demoMode: false,
        },
        422
      );
    }
    if (snsResult.unsupportedDomainReason === "empty_owner_account") {
      return noStoreJson(
        {
          error: `Unverified .sol owner ('${solDomain}'): resolved owner has no funded System Program account on-chain. Paste a verified Base58 wallet address if intentional.`,
          mode: "live",
          demoMode: false,
        },
        422
      );
    }
    if (snsResult.unsupportedDomainReason === "unverified_owner_account") {
      return noStoreJson(
        {
          error: `Unsupported .sol domain ('${solDomain}'): resolved owner account is not a verified System Program wallet.`,
          mode: "live",
          demoMode: false,
        },
        422
      );
    }
    if (snsResult.emptyAccount || !snsResult.resolvedAddress) {
      return noStoreJson(
        {
          error: `No registered Solana wallet found for '${solDomain}'.`,
          mode: "live",
          demoMode: false,
        },
        404
      );
    }

      metricOutcome = "ok";
      return applyCacheHeaders(
        NextResponse.json({
          address: snsResult.resolvedAddress,
          resolvedFromDomain: solDomain,
          resolvedAt: snsResult.resolvedAt ?? new Date().toISOString(),
          resolutionScope: "classic_registry_owner",
          ownerVerified: Boolean(snsResult.ownerVerified),
          kind: "wallet",
          mode: "live",
          demoMode: false,
        }),
        60,
        120
      );
    } finally {
      await recordUsageMetric(request, {
        route: "resolve",
        outcome: metricOutcome,
        ...(metricOutcome === "ok" ? { target: solDomain } : {}),
      });
    }
  }

  const address = rawAddress;
  if (!isValidSolanaAddress(address)) {
    return noStoreJson(
      {
        error:
          "Please enter a valid Solana token mint, wallet address, or .sol domain.",
      },
      400
    );
  }

  if (!isCoinGeckoConfigured()) {
    if (getDemoTokenAudit(address)) {
      return noStoreJson({ address, kind: "token", mode: "demo", demoMode: true }, 200);
    }
    if (getDemoWalletAudit(address)) {
      return noStoreJson({ address, kind: "wallet", mode: "demo", demoMode: true }, 200);
    }
    return noStoreJson(
      {
        error:
          "Address is not in the offline Zero-Key Demo Snapshot. Add COINGECKO_API_KEY to .env.local to check any arbitrary Solana token or wallet live.",
        mode: "demo",
        demoMode: true,
      },
      503
    );
  }

  let metricOutcome: "ok" | "error" = "error";

  try {
    const result = await resolveCache.getOrRun(address, async () => {
    const deadlineMs = Date.now() + 10_000;
    const inspection = await inspectSolanaAccount(
      address,
      Math.min(deadlineMs, Date.now() + 3_500)
    );

    if (inspection.kind === "mint") {
      return {
        cacheable: true,
        ttlMs: 120_000,
        value: { kind: "token", degraded: false },
      };
    }
    if (inspection.kind === "program") {
      return {
        cacheable: false,
        ttlMs: 0,
        value: { kind: "wallet", degraded: false, programRejected: true },
      };
    }
    if (inspection.kind === "wallet") {
      return {
        cacheable: true,
        ttlMs: 120_000,
        value: { kind: "wallet", degraded: false },
      };
    }

    if (inspection.rpcErrored) {
      return {
        cacheable: false,
        ttlMs: 0,
        value: { kind: "wallet", degraded: true },
      };
    }

    if (deadlineMs - Date.now() >= 2_500) {
      try {
        const tokenRes = await getSolanaTokenOverview(address, {
          deadlineMs,
          allowRetry: false,
        });
        const validated = validateTokenOverviewPayload(tokenRes.data);
        if (validated) {
          return {
            cacheable: true,
            ttlMs: 120_000,
            value: { kind: "token", degraded: false },
          };
        }
        // Valid 200 but incomplete schema: return degraded wallet fallback without caching
        return {
          cacheable: false,
          ttlMs: 0,
          value: { kind: "wallet", degraded: true },
        };
      } catch (err) {
        const notFound =
          err instanceof CoinGeckoApiError &&
          (err.status === 400 || err.status === 404 || err.status === 422);
        if (!notFound) {
          return {
            cacheable: false,
            ttlMs: 0,
            value: { kind: "wallet", degraded: true },
          };
        }
      }
    } else {
      return {
        cacheable: false,
        ttlMs: 0,
        value: { kind: "wallet", degraded: true },
      };
    }

    return {
      cacheable: inspection.kind !== "empty",
      ttlMs: inspection.kind !== "empty" ? 120_000 : 0,
      value: {
        kind: "wallet",
        degraded: false,
        emptyAccount: inspection.kind === "empty",
      },
    };
  });

  if (result.programRejected) {
    return noStoreJson(
      {
        error:
          "This is an executable Solana program address, not a token mint or trader wallet.",
        mode: "live",
        demoMode: false,
      },
      400
    );
  }

  metricOutcome = "ok";
  if (result.degraded || result.emptyAccount) {
    return noStoreJson(
      {
        address,
        kind: result.kind,
        degraded: result.degraded,
        emptyAccount: Boolean(result.emptyAccount),
        mode: "live",
        demoMode: false,
      },
      200
    );
  }

  return applyCacheHeaders(
    NextResponse.json({
      address,
      kind: result.kind,
      mode: "live",
      demoMode: false,
    }),
    300,
    600
  );
  } finally {
    await recordUsageMetric(request, {
      route: "resolve",
      outcome: metricOutcome,
      ...(metricOutcome === "ok" ? { target: address } : {}),
    });
  }
}
