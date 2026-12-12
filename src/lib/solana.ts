import { createHash } from "node:crypto";
import {
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { CoalescedCache } from "./rate-limit";

const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";
const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";

export function parseSplAuthorityPresence(value: unknown): boolean | undefined {
  if (value === null) return false;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  return trimmed !== SYSTEM_PROGRAM_ID;
}
const ATA_PROGRAM_ID = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
);
const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const TOKEN_PROGRAMS = new Set([TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]);

const SNS_PROGRAM_ID_STR = "namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX";
const SNS_PROGRAM_ID = new PublicKey(SNS_PROGRAM_ID_STR);
const SOL_TLD_STR = "58PwtjSDuFHuUkYjH9BYnnQKHfwo9reZhC2zMJv9JPkx";
const SOL_TLD_AUTHORITY = new PublicKey(SOL_TLD_STR);
const SOL_DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.sol$/i;

const COMPUTE_BUDGET_PROGRAM_ID =
  "ComputeBudget111111111111111111111111111111";
const JUPITER_V6_PROGRAM_ID = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
const JUPITER_ATTESTATION_SIGNER =
  "sighWH8KaiT7QhtV4w29ReVF8kG6D5yG3EQP1KYyGVF";
const HIGH_JITO_TIP_LAMPORTS = 3_000_000;
const ELEVATED_PRIORITY_FEE_LAMPORTS = 1_000_000;

const JITO_TIP_ACCOUNTS = new Set([
  "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5",
  "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe",
  "Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY",
  "ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49",
  "DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh",
  "ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt",
  "DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL",
  "3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT",
]);

const SOLANA_DEX_PROGRAMS: Record<string, string> = {
  JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4: "Jupiter v6",
  JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB: "Jupiter v4",
  "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P": "Pump.fun",
  pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA: "PumpSwap",
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": "Raydium AMM v4",
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: "Raydium CLMM",
  CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: "Raydium CPMM",
  LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo: "Meteora DLMM",
  cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG: "Meteora DAMM v2",
  Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB: "Meteora Pools",
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: "Orca Whirlpool",
  PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY: "Phoenix",
  opnb2LAfJYbRMAHHvqjCwQxanZn7ReEHp1k81EohpZb: "OpenBook v2",
  ZERor4xhbUycZ6gb9ntrhqscUcZmAbQDjEAtCf4hbZY: "ZeroFi",
  proVF4pMXVaYqmy4NjniPh4pqKNfMmsihgd4wdkCX3u: "OKX DEX",
  DF1ow4tspfHX9JwWJsAb9epbkA8hmpSEAtxXy1V27QBH: "DFlow",
};

export interface Token2022ExtensionsSummary {
  status: "verified_present" | "verified_none" | "unknown";
  transferFeeBps: number | null;
  olderTransferFeeBps?: number | null;
  newerTransferFeeBps?: number | null;
  newerTransferFeeEpoch?: number | null;
  transferFeeRatesDiffer?: boolean;
  permanentDelegate: boolean;
  transferHook: boolean;
  pausable: boolean;
  defaultAccountStateFrozen: boolean;
  scaledUiAmount: boolean;
  scaledUiAmountMultiplier?: number | null;
  scaledUiAmountNewMultiplier?: number | null;
  scaledUiAmountEffectiveAt?: number | null;
  names: string[];
}

export interface SolanaAccountInspection {
  kind: "mint" | "wallet" | "program" | "empty" | "unknown";
  tokenProgramId?: string;
  decimals?: number;
  executable?: boolean;
  mintAuthorityPresent?: boolean;
  freezeAuthorityPresent?: boolean;
  tokenExtensions?: Token2022ExtensionsSummary;
  rpcErrored: boolean;
}

export interface RelayerUnmaskResult {
  txHash: string;
  realSigner: string | null;
  coSigners: string[];
  attestationSigners?: string[];
  relayerInTx: boolean;
  relayerRole: "fee_payer" | "signer" | "account_only" | "absent";
  feePayer: string | null;
  feePayerSponsor: string | null;
  blockTime: number | null;
  rpcErrored: boolean;
  errorReason: string | null;
}

const BASE58_SIG_REGEX = /^[1-9A-HJ-NP-Za-km-z]{64,96}$/;

function isDisallowedRpcHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "::" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd")
  ) {
    return true;
  }

  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }

  return false;
}

export function validateSolanaRpcUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid SOLANA_RPC_URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("SOLANA_RPC_URL must use https://.");
  }
  if (parsed.username || parsed.password || parsed.hash) {
    throw new Error("SOLANA_RPC_URL must not contain credentials or fragments.");
  }
  if (isDisallowedRpcHost(parsed.hostname)) {
    throw new Error("SOLANA_RPC_URL host is not permitted.");
  }

  return parsed.toString();
}

export function isValidSolanaAddress(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length < 32 || trimmed.length > 44) {
    return false;
  }
  try {
    const pk = new PublicKey(trimmed);
    return pk.toBase58() === trimmed;
  } catch {
    return false;
  }
}

export function shortenAddress(address: string, head = 4, tail = 4): string {
  if (address.length <= head + tail + 3) {
    return address;
  }
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}

function parseTransferFeeEntry(
  rawEntry: unknown
): { bps: number | null; epoch: number | null } {
  if (!rawEntry || typeof rawEntry !== "object") {
    return { bps: null, epoch: null };
  }
  const entry = rawEntry as {
    transferFeeBasisPoints?: unknown;
    epoch?: unknown;
  };
  const rawBps = entry.transferFeeBasisPoints;
  const bps =
    typeof rawBps === "number" &&
    Number.isFinite(rawBps) &&
    rawBps >= 0 &&
    rawBps <= 10_000
      ? Math.round(rawBps)
      : null;
  const rawEpoch = entry.epoch;
  const epoch =
    typeof rawEpoch === "number" && Number.isFinite(rawEpoch) && rawEpoch >= 0
      ? Math.round(rawEpoch)
      : null;
  return { bps, epoch };
}

function parseToken2022Extensions(
  rawExtensions: unknown
): Token2022ExtensionsSummary {
  if (!Array.isArray(rawExtensions)) {
    return {
      status: "unknown",
      transferFeeBps: null,
      permanentDelegate: false,
      transferHook: false,
      pausable: false,
      defaultAccountStateFrozen: false,
      scaledUiAmount: false,
      names: [],
    };
  }

  let transferFeeBps: number | null = null;
  let olderTransferFeeBps: number | null = null;
  let newerTransferFeeBps: number | null = null;
  let newerTransferFeeEpoch: number | null = null;
  let transferFeeRatesDiffer = false;
  let permanentDelegate = false;
  let transferHook = false;
  let pausable = false;
  let defaultAccountStateFrozen = false;
  let scaledUiAmount = false;
  let scaledUiAmountMultiplier: number | null = null;
  let scaledUiAmountNewMultiplier: number | null = null;
  let scaledUiAmountEffectiveAt: number | null = null;
  let unreadableCount = 0;
  const names: string[] = [];

  for (const item of rawExtensions) {
    if (!item || typeof item !== "object") {
      unreadableCount += 1;
      continue;
    }
    const extObj = item as {
      extension?: unknown;
      state?: Record<string, unknown>;
    };
    const extName =
      typeof extObj.extension === "string" ? extObj.extension.trim() : "";
    if (!extName) {
      unreadableCount += 1;
      continue;
    }
    if (names.length < 8 && !names.includes(extName)) {
      names.push(extName);
    }
    const st =
      extObj.state && typeof extObj.state === "object" ? extObj.state : {};

    if (extName === "transferFeeConfig") {
      const newer = parseTransferFeeEntry(st.newerTransferFee);
      const older = parseTransferFeeEntry(st.olderTransferFee);
      olderTransferFeeBps = older.bps;
      newerTransferFeeBps = newer.bps;
      newerTransferFeeEpoch = newer.epoch;
      if (older.bps !== null && newer.bps !== null) {
        if (older.bps !== newer.bps) {
          transferFeeRatesDiffer = true;
          transferFeeBps = null;
        } else {
          transferFeeRatesDiffer = false;
          transferFeeBps = newer.bps;
        }
      } else if (older.bps !== null) {
        transferFeeRatesDiffer = false;
        transferFeeBps = older.bps;
      } else if (newer.bps !== null) {
        if (newer.epoch !== null && newer.epoch > 0) {
          transferFeeRatesDiffer = true;
          transferFeeBps = null;
        } else {
          transferFeeRatesDiffer = false;
          transferFeeBps = newer.bps;
        }
      }
    } else if (extName === "permanentDelegate") {
      if (typeof st.delegate === "string" && st.delegate.trim().length > 0) {
        permanentDelegate = true;
      }
    } else if (extName === "transferHook") {
      if (typeof st.programId === "string" && st.programId.trim().length > 0) {
        transferHook = true;
      }
    } else if (extName === "pausableConfig" || extName === "pausable") {
      pausable = true;
    } else if (extName === "defaultAccountState") {
      if (
        typeof st.accountState === "string" &&
        st.accountState.toLowerCase() === "frozen"
      ) {
        defaultAccountStateFrozen = true;
      }
    } else if (extName === "scaledUiAmountConfig") {
      scaledUiAmount = true;
      const parsePositiveNum = (v: unknown): number | null => {
        if (typeof v === "number") {
          return Number.isFinite(v) && v > 0 ? v : null;
        }
        if (typeof v === "string" && v.trim().length > 0) {
          const parsed = Number(v.trim());
          return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
        }
        return null;
      };
      const curMult = parsePositiveNum(st.multiplier);
      const nextMult = parsePositiveNum(st.newMultiplier);
      const effRaw = st.newMultiplierEffectiveTimestamp;
      const effTs =
        typeof effRaw === "number" && Number.isFinite(effRaw) && effRaw > 0
          ? Math.floor(effRaw)
          : null;
      scaledUiAmountNewMultiplier = nextMult;
      scaledUiAmountEffectiveAt = effTs;
      const nowSec = Math.floor(Date.now() / 1000);
      scaledUiAmountMultiplier =
        nextMult !== null && effTs !== null && nowSec >= effTs
          ? nextMult
          : curMult ?? nextMult;
    }
  }

  if (names.length === 0) {
    return {
      status: unreadableCount > 0 ? "unknown" : "verified_none",
      transferFeeBps: null,
      permanentDelegate: false,
      transferHook: false,
      pausable: false,
      defaultAccountStateFrozen: false,
      scaledUiAmount: false,
      names: [],
    };
  }

  return {
    status: "verified_present",
    transferFeeBps,
    ...(olderTransferFeeBps !== null ? { olderTransferFeeBps } : {}),
    ...(newerTransferFeeBps !== null ? { newerTransferFeeBps } : {}),
    ...(newerTransferFeeEpoch !== null ? { newerTransferFeeEpoch } : {}),
    ...(transferFeeRatesDiffer
      ? { transferFeeRatesDiffer: true }
      : olderTransferFeeBps !== null || newerTransferFeeBps !== null
        ? { transferFeeRatesDiffer: false }
        : {}),
    permanentDelegate,
    transferHook,
    pausable,
    defaultAccountStateFrozen,
    scaledUiAmount,
    ...(scaledUiAmountMultiplier !== null ? { scaledUiAmountMultiplier } : {}),
    ...(scaledUiAmountNewMultiplier !== null ? { scaledUiAmountNewMultiplier } : {}),
    ...(scaledUiAmountEffectiveAt !== null ? { scaledUiAmountEffectiveAt } : {}),
    names,
  };
}

export async function inspectSolanaAccount(
  address: string,
  deadlineMs?: number
): Promise<SolanaAccountInspection> {
  if (!isValidSolanaAddress(address)) {
    return { kind: "unknown", rpcErrored: false };
  }

  let rpcUrl: string;
  try {
    rpcUrl = validateSolanaRpcUrl(
      process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC
    );
  } catch {
    return { kind: "unknown", rpcErrored: true };
  }

  const remainingMs =
    deadlineMs !== undefined ? deadlineMs - Date.now() : 4_000;
  if (remainingMs < 500) {
    return { kind: "unknown", rpcErrored: true };
  }
  const timeoutMs = Math.min(4_000, remainingMs);

  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [address, { encoding: "jsonParsed" }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return { kind: "unknown", rpcErrored: true };
    }
    const json = (await res.json()) as {
      error?: unknown;
      result?: {
        value?: {
          owner?: string;
          executable?: boolean;
          data?: {
            parsed?: {
              type?: string;
              info?: {
                decimals?: number;
                mintAuthority?: string | null;
                freezeAuthority?: string | null;
                extensions?: unknown[];
              };
            };
          };
        } | null;
      };
    };

    if (!json || typeof json !== "object" || json.error || !("result" in json)) {
      return { kind: "unknown", rpcErrored: true };
    }

    if (address === SYSTEM_PROGRAM_ID || TOKEN_PROGRAMS.has(address)) {
      return { kind: "program", executable: true, rpcErrored: false };
    }

    const info = json.result?.value;
    if (!info) {
      return { kind: "empty", rpcErrored: false };
    }
    if (info.executable) {
      return { kind: "program", executable: true, rpcErrored: false };
    }
    if (
      info.owner &&
      TOKEN_PROGRAMS.has(info.owner) &&
      info.data?.parsed?.type === "mint"
    ) {
      const parsedInfo = info.data.parsed.info;
      const decimals =
        typeof parsedInfo?.decimals === "number" &&
        Number.isInteger(parsedInfo.decimals) &&
        parsedInfo.decimals >= 0 &&
        parsedInfo.decimals <= 18
          ? parsedInfo.decimals
          : undefined;
      const mintAuthorityPresent = parseSplAuthorityPresence(parsedInfo?.mintAuthority);
      const freezeAuthorityPresent = parseSplAuthorityPresence(parsedInfo?.freezeAuthority);
      return {
        kind: "mint",
        tokenProgramId: info.owner,
        ...(decimals !== undefined ? { decimals } : {}),
        ...(mintAuthorityPresent !== undefined ? { mintAuthorityPresent } : {}),
        ...(freezeAuthorityPresent !== undefined ? { freezeAuthorityPresent } : {}),
        ...(info.owner === TOKEN_2022_PROGRAM_ID
          ? { tokenExtensions: parseToken2022Extensions(parsedInfo?.extensions) }
          : {}),
        rpcErrored: false,
      };
    }
    if (info.owner === SYSTEM_PROGRAM_ID) {
      return { kind: "wallet", rpcErrored: false };
    }
    return { kind: "unknown", rpcErrored: false };
  } catch {
    return { kind: "unknown", rpcErrored: true };
  }
}

let mintDecimalsCache = new CoalescedCache<number | null>(300);

export function resetMintDecimalsCacheForTests() {
  mintDecimalsCache = new CoalescedCache<number | null>(300);
}

export async function getSolanaMintDecimals(
  mintAddress: string,
  deadlineMs?: number
): Promise<number | null> {
  if (!isValidSolanaAddress(mintAddress)) {
    return null;
  }
  return mintDecimalsCache.getOrRun(mintAddress, async () => {
    const info = await inspectSolanaAccount(mintAddress, deadlineMs);
    if (!info.rpcErrored && info.kind === "mint" && typeof info.decimals === "number") {
      return {
        cacheable: true,
        ttlMs: 600_000,
        value: info.decimals,
      };
    }
    return {
      cacheable: false,
      ttlMs: 0,
      value: null,
    };
  });
}

export async function getBatchSplAtaBalances(params: {
  owners: string[];
  mintAddress: string;
  tokenProgramId?: string;
  deadlineMs?: number;
}): Promise<{
  balancesByOwner: Record<string, number>;
  rpcErrored: boolean;
  latencyMs: number;
}> {
  const startedAt = Date.now();
  const validOwners = params.owners.filter(
    (o, idx, arr) => isValidSolanaAddress(o) && arr.indexOf(o) === idx
  );
  if (validOwners.length === 0 || !isValidSolanaAddress(params.mintAddress)) {
    return { balancesByOwner: {}, rpcErrored: false, latencyMs: 0 };
  }

  let rpcUrl: string;
  try {
    rpcUrl = validateSolanaRpcUrl(
      process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC
    );
  } catch {
    return {
      balancesByOwner: {},
      rpcErrored: true,
      latencyMs: Date.now() - startedAt,
    };
  }

  const remainingMs =
    params.deadlineMs !== undefined ? params.deadlineMs - Date.now() : 3_500;
  if (remainingMs < 500) {
    return {
      balancesByOwner: {},
      rpcErrored: true,
      latencyMs: Date.now() - startedAt,
    };
  }

  const progId =
    params.tokenProgramId && TOKEN_PROGRAMS.has(params.tokenProgramId)
      ? params.tokenProgramId
      : TOKEN_PROGRAM_ID;

  try {
    const mintPk = new PublicKey(params.mintAddress);
    const progPk = new PublicKey(progId);
    const ataAddresses = await Promise.all(
      validOwners.map(async (owner) => {
        const [pda] = await PublicKey.findProgramAddress(
          [new PublicKey(owner).toBytes(), progPk.toBytes(), mintPk.toBytes()],
          ATA_PROGRAM_ID
        );
        return pda.toBase58();
      })
    );

    const balancesByOwner: Record<string, number> = {};
    for (let i = 0; i < ataAddresses.length; i += 100) {
      const ownerSlice = validOwners.slice(i, i + 100);
      const ataSlice = ataAddresses.slice(i, i + 100);
      const batchRemaining =
        params.deadlineMs !== undefined
          ? params.deadlineMs - Date.now()
          : 3_500;
      if (batchRemaining < 400) {
        return {
          balancesByOwner: {},
          rpcErrored: true,
          latencyMs: Date.now() - startedAt,
        };
      }

      const res = await fetch(rpcUrl, {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: i + 1,
          method: "getMultipleAccounts",
          params: [
            ataSlice,
            { encoding: "jsonParsed", commitment: "confirmed" },
          ],
        }),
        signal: AbortSignal.timeout(Math.min(3_500, batchRemaining)),
      });
      if (!res.ok) {
        return {
          balancesByOwner: {},
          rpcErrored: true,
          latencyMs: Date.now() - startedAt,
        };
      }

      const json = (await res.json()) as {
        error?: unknown;
        result?: {
          value?: Array<{
            data?: {
              parsed?: {
                info?: {
                  tokenAmount?: {
                    uiAmount?: number | null;
                    uiAmountString?: string;
                  };
                };
              };
            };
          } | null>;
        };
      };
      if (
        !json ||
        typeof json !== "object" ||
        json.error ||
        !Array.isArray(json.result?.value)
      ) {
        return {
          balancesByOwner: {},
          rpcErrored: true,
          latencyMs: Date.now() - startedAt,
        };
      }

      json.result.value.forEach((acc, idx) => {
        const owner = ownerSlice[idx];
        const ta = acc?.data?.parsed?.info?.tokenAmount;
        const rawNum =
          ta?.uiAmountString !== undefined
            ? Number(ta.uiAmountString)
            : typeof ta?.uiAmount === "number"
              ? ta.uiAmount
              : 0;
        balancesByOwner[owner] =
          Number.isFinite(rawNum) && rawNum > 0 ? rawNum : 0;
      });
    }

    return {
      balancesByOwner,
      rpcErrored: false,
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return {
      balancesByOwner: {},
      rpcErrored: true,
      latencyMs: Date.now() - startedAt,
    };
  }
}

export function isValidSolanaSignature(input: string): boolean {
  const trimmed = input.trim();
  return BASE58_SIG_REGEX.test(trimmed);
}

function createConfirmedTxCache() {
  return new CoalescedCache<{
    tx: RawTransactionShape | null;
    rpcErrored: boolean;
    errorReason: string | null;
  }>(300);
}

let confirmedTxCache = createConfirmedTxCache();

export function resetSolanaTxCacheForTests() {
  confirmedTxCache = createConfirmedTxCache();
}

function sanitizeRpcErrorReason(code?: number, httpStatus?: number): string {
  if (httpStatus === 429 || code === -32005 || code === 429) {
    return "RPC rate-limited (429) — retry shortly";
  }
  if (httpStatus !== undefined) {
    return `Solana RPC HTTP ${httpStatus}`;
  }
  if (typeof code === "number" && Number.isFinite(code)) {
    return `Solana RPC error (${code})`;
  }
  return "Solana RPC error response";
}

function resolveAccountKeysWithLoaded(tx: RawTransactionShape): Array<{
  pubkey?: string;
  signer?: boolean;
}> {
  const rawKeys = Array.isArray(tx.transaction?.message?.accountKeys)
    ? tx.transaction.message.accountKeys
    : [];
  const baseKeys = rawKeys.map((k) =>
    typeof k === "string" ? { pubkey: k, signer: false } : k
  );
  const preBalances = Array.isArray(tx.meta?.preBalances)
    ? tx.meta.preBalances
    : null;
  const loaded = tx.meta?.loadedAddresses;
  const writable = Array.isArray(loaded?.writable) ? loaded.writable : [];
  const readonly = Array.isArray(loaded?.readonly) ? loaded.readonly : [];
  if (
    preBalances &&
    (writable.length > 0 || readonly.length > 0) &&
    baseKeys.length < preBalances.length &&
    baseKeys.length + writable.length + readonly.length === preBalances.length
  ) {
    return [
      ...baseKeys,
      ...writable.map((pubkey) => ({ pubkey, signer: false })),
      ...readonly.map((pubkey) => ({ pubkey, signer: false })),
    ];
  }
  return baseKeys;
}

async function fetchConfirmedTransactionRaw(
  txHash: string,
  deadlineMs?: number
): Promise<{
  tx: RawTransactionShape | null;
  rpcErrored: boolean;
  errorReason: string | null;
}> {
  const cleanHash = txHash.trim();
  let rpcUrl: string;
  try {
    rpcUrl = validateSolanaRpcUrl(
      process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC
    );
  } catch {
    return {
      tx: null,
      rpcErrored: true,
      errorReason: "Invalid SOLANA_RPC_URL configuration",
    };
  }

  return confirmedTxCache.getOrRun(cleanHash, async () => {
    const remainingMs =
      deadlineMs !== undefined ? deadlineMs - Date.now() : 4_000;
    if (remainingMs < 500) {
      return {
        cacheable: false,
        ttlMs: 0,
        value: {
          tx: null,
          rpcErrored: true,
          errorReason: "Request latency budget exceeded",
        },
      };
    }

    try {
      const res = await fetch(rpcUrl, {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getTransaction",
          params: [
            cleanHash,
            {
              encoding: "jsonParsed",
              maxSupportedTransactionVersion: 1,
              commitment: "confirmed",
            },
          ],
        }),
        signal: AbortSignal.timeout(Math.min(4_000, remainingMs)),
      });

      if (!res.ok) {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            tx: null,
            rpcErrored: true,
            errorReason: sanitizeRpcErrorReason(undefined, res.status),
          },
        };
      }

      const json = (await res.json()) as {
        error?: { code?: number; message?: string } | unknown;
        result?: RawTransactionShape | null;
      };

      if (!json || typeof json !== "object" || json.error || !("result" in json)) {
        const errObj =
          json && typeof json.error === "object" && json.error
            ? (json.error as { code?: number })
            : null;
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            tx: null,
            rpcErrored: true,
            errorReason: sanitizeRpcErrorReason(errObj?.code),
          },
        };
      }

      const tx = json.result ?? null;
      if (!tx) {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            tx: null,
            rpcErrored: false,
            errorReason: "Transaction not found on RPC",
          },
        };
      }

      const hasStructure =
        Boolean(tx.meta && typeof tx.meta === "object") &&
        Array.isArray(tx.transaction?.message?.accountKeys) &&
        tx.transaction.message.accountKeys.length > 0;
      if (!hasStructure) {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            tx: null,
            rpcErrored: false,
            errorReason: "Incomplete Solana transaction payload",
          },
        };
      }

      if (!tx.meta || !("err" in tx.meta) || tx.meta.err === undefined) {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            tx: null,
            rpcErrored: false,
            errorReason: "Missing Solana transaction outcome (meta.err)",
          },
        };
      }

      if (tx.meta.err !== null) {
        return {
          cacheable: false,
          ttlMs: 0,
          value: {
            tx: null,
            rpcErrored: false,
            errorReason: "Transaction failed on-chain",
          },
        };
      }

      return {
        cacheable: true,
        ttlMs: 120_000,
        value: {
          tx,
          rpcErrored: false,
          errorReason: null,
        },
      };
    } catch (err) {
      return {
        cacheable: false,
        ttlMs: 0,
        value: {
          tx: null,
          rpcErrored: true,
          errorReason:
            err instanceof Error && err.name === "TimeoutError"
              ? "Solana RPC request timed out"
              : "Solana RPC connection error",
        },
      };
    }
  });
}

function isKnownJupiterAttesterInTx(
  allIxs: RawParsedInstruction[],
  addr: string
): boolean {
  if (addr !== JUPITER_ATTESTATION_SIGNER) {
    return false;
  }
  const jupIxs = allIxs.filter((ix) => ix?.programId === JUPITER_V6_PROGRAM_ID);
  if (jupIxs.length === 0) {
    return false;
  }
  const hasExplicitAccounts = jupIxs.some((ix) => Array.isArray(ix.accounts));
  if (hasExplicitAccounts) {
    return jupIxs.some(
      (ix) => Array.isArray(ix.accounts) && ix.accounts.includes(addr)
    );
  }
  return true;
}

export async function unmaskRelayerTransaction(
  txHash: string,
  relayerAddress: string,
  deadlineMs?: number
): Promise<RelayerUnmaskResult> {
  if (!isValidSolanaSignature(txHash) || !isValidSolanaAddress(relayerAddress)) {
    return {
      txHash,
      realSigner: null,
      coSigners: [],
      attestationSigners: [],
      relayerInTx: false,
      relayerRole: "absent",
      feePayer: null,
      feePayerSponsor: null,
      blockTime: null,
      rpcErrored: false,
      errorReason: "Invalid transaction signature or relayer address",
    };
  }

  const fetched = await fetchConfirmedTransactionRaw(txHash, deadlineMs);
  if (!fetched.tx || fetched.rpcErrored || fetched.errorReason) {
    return {
      txHash,
      realSigner: null,
      coSigners: [],
      attestationSigners: [],
      relayerInTx: false,
      relayerRole: "absent",
      feePayer: null,
      feePayerSponsor: null,
      blockTime: null,
      rpcErrored: fetched.rpcErrored,
      errorReason: fetched.errorReason ?? "Transaction not found on RPC",
    };
  }

  const tx = fetched.tx;
  if (!tx.meta || !("err" in tx.meta) || tx.meta.err === undefined) {
    return {
      txHash,
      realSigner: null,
      coSigners: [],
      attestationSigners: [],
      relayerInTx: false,
      relayerRole: "absent",
      feePayer: null,
      feePayerSponsor: null,
      blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
      rpcErrored: false,
      errorReason: "Missing Solana transaction outcome (meta.err)",
    };
  }
  if (tx.meta.err !== null) {
    return {
      txHash,
      realSigner: null,
      coSigners: [],
      attestationSigners: [],
      relayerInTx: false,
      relayerRole: "absent",
      feePayer: null,
      feePayerSponsor: null,
      blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
      rpcErrored: false,
      errorReason: "Transaction failed on-chain",
    };
  }

  const accountKeys = resolveAccountKeysWithLoaded(tx);
  const feePayer =
    typeof accountKeys[0]?.pubkey === "string" ? accountKeys[0].pubkey : null;
  const relayerInTx = accountKeys.some((k) => k?.pubkey === relayerAddress);
  if (!relayerInTx) {
    return {
      txHash,
      realSigner: null,
      coSigners: [],
      attestationSigners: [],
      relayerInTx: false,
      relayerRole: "absent",
      feePayer,
      feePayerSponsor: null,
      blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
      rpcErrored: false,
      errorReason: "Relayer address did not participate in this transaction",
    };
  }

  const signerAddresses = accountKeys
    .filter((k) => Boolean(k?.signer) && typeof k?.pubkey === "string")
    .map((k) => k.pubkey as string)
    .filter((addr, idx, arr) => arr.indexOf(addr) === idx);
  const relayerIsSigner = signerAddresses.includes(relayerAddress);
  if (!relayerIsSigner) {
    return {
      txHash,
      realSigner: null,
      coSigners: [],
      attestationSigners: [],
      relayerInTx: true,
      relayerRole: "account_only",
      feePayer,
      feePayerSponsor: null,
      blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
      rpcErrored: false,
      errorReason: "Relayer appeared in accounts only (did not sign this tx)",
    };
  }

  const relayerRole: RelayerUnmaskResult["relayerRole"] =
    feePayer === relayerAddress ? "fee_payer" : "signer";
  const feePayerSponsor =
    feePayer && feePayer !== relayerAddress ? feePayer : null;

  const outerIxs = Array.isArray(tx.transaction?.message?.instructions)
    ? tx.transaction.message.instructions
    : [];
  const innerIxs = Array.isArray(tx.meta?.innerInstructions)
    ? tx.meta.innerInstructions.flatMap((grp) =>
        Array.isArray(grp?.instructions) ? grp.instructions : []
      )
    : [];
  const allIxs = [...outerIxs, ...innerIxs];

  const allOtherSigners = signerAddresses.filter(
    (addr) => addr !== relayerAddress && isValidSolanaAddress(addr)
  );

  const attestationSigners = allOtherSigners.filter((addr) =>
    isKnownJupiterAttesterInTx(allIxs, addr)
  );
  const coSigners = allOtherSigners.filter(
    (addr) => !attestationSigners.includes(addr)
  );

  return {
    txHash,
    realSigner: null,
    coSigners,
    attestationSigners,
    relayerInTx: true,
    relayerRole,
    feePayer,
    feePayerSponsor,
    blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
    rpcErrored: false,
    errorReason: null,
  };
}

export async function getSolanaAccountKind(
  address: string
): Promise<"mint" | "wallet" | "unknown"> {
  const res = await inspectSolanaAccount(address);
  if (res.kind === "mint" || res.kind === "wallet") {
    return res.kind;
  }
  return "unknown";
}

export interface SolDomainResolutionResult {
  domain: string;
  pda: string | null;
  resolvedAddress: string | null;
  notFound: boolean;
  unsupportedReason: "off_curve_owner" | null;
  rpcErrored: boolean;
  latencyMs: number;
  resolvedAt: string | null;
}

export interface SolanaTxExecutionRow {
  txHash: string;
  blockTime: number | null;
  feePayer: string | null;
  feePayerSponsor: string | null;
  walletInTx: boolean;
  walletRole: "fee_payer" | "signer" | "account_only" | "absent";
  coSigners: string[];
  routerAttestationSigners: string[];
  totalFeeLamports: number | null;
  baseFeeLamports: number;
  priorityFeeLamports: number | null;
  computeUnitsConsumed: number | null;
  effectiveMicroLamportsPerCu: number | null;
  jitoTipLamports: number;
  jitoTipSource: "parsed_transfer" | "balance_delta" | "none";
  usesJitoTip: boolean;
  usesComputeBudgetIx: boolean;
  usesToken2022: boolean;
  dexPrograms: string[];
  rpcErrored: boolean;
  errorReason: string | null;
}

export interface SolanaExecutionSummary {
  inspectedCount: number;
  signerTxCount: number;
  accountOnlyCount: number;
  erroredCount: number;
  jitoTxCount: number;
  avgJitoTipLamports: number | null;
  maxJitoTipLamports: number | null;
  avgJitoTipSol: number | null;
  maxJitoTipSol: number | null;
  avgPriorityFeeLamports: number | null;
  maxPriorityFeeLamports: number | null;
  avgPriorityFeeSol: number | null;
  maxPriorityFeeSol: number | null;
  avgTotalFeeSol: number | null;
  medianMicroLamportsPerCu: number | null;
  jitoTipSourceSummary: "parsed_transfer" | "balance_delta" | "mixed" | "none";
  dexPrograms: string[];
  coSigners: string[];
  routerAttestationSigners: string[];
  feePayerSponsors: string[];
  usesToken2022: boolean;
  copyCompetitionTier:
    | "high_jito_tip"
    | "jito_mev_protect"
    | "elevated_fee"
    | "no_jito_observed"
    | "unknown";
  recommendation: string;
}

export function normalizeSolDomain(input: string): string | null {
  const trimmed = input.trim().toLowerCase();
  if (!SOL_DOMAIN_RE.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export async function deriveSolDomainPda(domain: string): Promise<string | null> {
  const normalized = normalizeSolDomain(domain);
  if (!normalized) return null;
  const label = normalized.slice(0, -4);
  const hashed = createHash("sha256")
    .update(`SPL Name Service${label}`)
    .digest();
  const [pda] = await PublicKey.findProgramAddress(
    [hashed, new Uint8Array(32), SOL_TLD_AUTHORITY.toBytes()],
    SNS_PROGRAM_ID
  );
  return pda.toBase58();
}

export function parseSnsAccountOwner(
  base64Data: string,
  accountOwnerProgram: string
): string | null {
  if (accountOwnerProgram !== SNS_PROGRAM_ID_STR || !base64Data) {
    return null;
  }
  try {
    const buf = Buffer.from(base64Data, "base64");
    if (buf.length < 96) {
      return null;
    }
    const parent = new PublicKey(buf.subarray(0, 32)).toBase58();
    if (parent !== SOL_TLD_STR) {
      return null;
    }
    const owner = new PublicKey(buf.subarray(32, 64)).toBase58();
    if (!owner || owner === SYSTEM_PROGRAM_ID) {
      return null;
    }
    return isValidSolanaAddress(owner) ? owner : null;
  } catch {
    return null;
  }
}

export async function resolveSolDomainToAddress(
  rawDomain: string,
  deadlineMs?: number
): Promise<SolDomainResolutionResult> {
  const startedAt = Date.now();
  const domain = normalizeSolDomain(rawDomain);
  if (!domain) {
    return {
      domain: rawDomain.trim().toLowerCase(),
      pda: null,
      resolvedAddress: null,
      notFound: true,
      unsupportedReason: null,
      rpcErrored: false,
      latencyMs: 0,
      resolvedAt: null,
    };
  }

  let pda: string | null = null;
  try {
    pda = await deriveSolDomainPda(domain);
  } catch {
    pda = null;
  }
  if (!pda) {
    return {
      domain,
      pda: null,
      resolvedAddress: null,
      notFound: true,
      unsupportedReason: null,
      rpcErrored: false,
      latencyMs: Date.now() - startedAt,
      resolvedAt: null,
    };
  }

  let rpcUrl: string;
  try {
    rpcUrl = validateSolanaRpcUrl(
      process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC
    );
  } catch {
    return {
      domain,
      pda,
      resolvedAddress: null,
      notFound: false,
      unsupportedReason: null,
      rpcErrored: true,
      latencyMs: Date.now() - startedAt,
      resolvedAt: null,
    };
  }

  const remainingMs =
    deadlineMs !== undefined ? deadlineMs - Date.now() : 4_000;
  if (remainingMs < 500) {
    return {
      domain,
      pda,
      resolvedAddress: null,
      notFound: false,
      unsupportedReason: null,
      rpcErrored: true,
      latencyMs: Date.now() - startedAt,
      resolvedAt: null,
    };
  }

  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [pda, { encoding: "base64", commitment: "confirmed" }],
      }),
      signal: AbortSignal.timeout(Math.min(4_000, remainingMs)),
    });
    if (!res.ok) {
      return {
        domain,
        pda,
        resolvedAddress: null,
        notFound: false,
        unsupportedReason: null,
        rpcErrored: true,
        latencyMs: Date.now() - startedAt,
        resolvedAt: null,
      };
    }

    const json = (await res.json()) as {
      error?: unknown;
      result?: {
        value?: {
          owner?: string;
          data?: [string, string] | string;
        } | null;
      };
    };
    if (!json || typeof json !== "object" || json.error || !("result" in json)) {
      return {
        domain,
        pda,
        resolvedAddress: null,
        notFound: false,
        unsupportedReason: null,
        rpcErrored: true,
        latencyMs: Date.now() - startedAt,
        resolvedAt: null,
      };
    }

    const val = json.result?.value;
    if (!val) {
      return {
        domain,
        pda,
        resolvedAddress: null,
        notFound: true,
        unsupportedReason: null,
        rpcErrored: false,
        latencyMs: Date.now() - startedAt,
        resolvedAt: null,
      };
    }

    const base64Data = Array.isArray(val.data)
      ? typeof val.data[0] === "string"
        ? val.data[0]
        : ""
      : typeof val.data === "string"
        ? val.data
        : "";
    const rawOwner = parseSnsAccountOwner(
      base64Data,
      typeof val.owner === "string" ? val.owner : ""
    );

    if (!rawOwner) {
      return {
        domain,
        pda,
        resolvedAddress: null,
        notFound: true,
        unsupportedReason: null,
        rpcErrored: false,
        latencyMs: Date.now() - startedAt,
        resolvedAt: null,
      };
    }

    let onCurve = false;
    try {
      onCurve = PublicKey.isOnCurve(new PublicKey(rawOwner).toBytes());
    } catch {
      onCurve = false;
    }

    if (!onCurve) {
      return {
        domain,
        pda,
        resolvedAddress: null,
        notFound: false,
        unsupportedReason: "off_curve_owner",
        rpcErrored: false,
        latencyMs: Date.now() - startedAt,
        resolvedAt: null,
      };
    }

    return {
      domain,
      pda,
      resolvedAddress: rawOwner,
      notFound: false,
      unsupportedReason: null,
      rpcErrored: false,
      latencyMs: Date.now() - startedAt,
      resolvedAt: new Date().toISOString(),
    };
  } catch {
    return {
      domain,
      pda,
      resolvedAddress: null,
      notFound: false,
      unsupportedReason: null,
      rpcErrored: true,
      latencyMs: Date.now() - startedAt,
      resolvedAt: null,
    };
  }
}

interface RawParsedInstruction {
  programId?: string;
  program?: string;
  accounts?: string[];
  parsed?: {
    type?: string;
    info?: {
      destination?: string;
      lamports?: number;
    };
  };
}

interface RawTokenBalanceEntry {
  owner?: string;
  mint?: string;
  uiTokenAmount?: {
    amount?: string | null;
    decimals?: number | null;
    uiAmountString?: string | null;
    uiAmount?: number | null;
  };
}

interface RawTransactionShape {
  slot?: number;
  blockTime?: number | null;
  meta?: {
    err?: unknown;
    fee?: number;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: RawTokenBalanceEntry[];
    postTokenBalances?: RawTokenBalanceEntry[];
    computeUnitsConsumed?: number;
    loadedAddresses?: {
      writable?: string[];
      readonly?: string[];
    };
    innerInstructions?: Array<{
      instructions?: RawParsedInstruction[];
    }>;
  } | null;
  transaction?: {
    signatures?: string[];
    message?: {
      accountKeys?: Array<
        | {
            pubkey?: string;
            signer?: boolean;
          }
        | string
      >;
      instructions?: RawParsedInstruction[];
    };
  } | null;
}

function emptyExecutionRow(
  txHash: string,
  rpcErrored: boolean,
  errorReason: string | null,
  blockTime: number | null = null,
  feePayer: string | null = null
): SolanaTxExecutionRow {
  return {
    txHash,
    blockTime,
    feePayer,
    feePayerSponsor: null,
    walletInTx: false,
    walletRole: "absent",
    coSigners: [],
    routerAttestationSigners: [],
    totalFeeLamports: null,
    baseFeeLamports: 5_000,
    priorityFeeLamports: null,
    computeUnitsConsumed: null,
    effectiveMicroLamportsPerCu: null,
    jitoTipLamports: 0,
    jitoTipSource: "none",
    usesJitoTip: false,
    usesComputeBudgetIx: false,
    usesToken2022: false,
    dexPrograms: [],
    rpcErrored,
    errorReason,
  };
}

export function parseSolanaExecutionFromTx(
  txHash: string,
  targetWallet: string,
  rawTx: unknown
): SolanaTxExecutionRow {
  const tx = (rawTx && typeof rawTx === "object"
    ? rawTx
    : null) as RawTransactionShape | null;
  if (!tx) {
    return emptyExecutionRow(txHash, false, "Transaction not found on RPC");
  }

  const rawKeys = tx.transaction?.message?.accountKeys;
  if (!tx.meta || typeof tx.meta !== "object" || !Array.isArray(rawKeys) || rawKeys.length === 0) {
    return emptyExecutionRow(txHash, false, "Incomplete Solana transaction payload");
  }

  const blockTime = typeof tx.blockTime === "number" ? tx.blockTime : null;
  if (!("err" in tx.meta) || tx.meta.err === undefined) {
    return emptyExecutionRow(
      txHash,
      false,
      "Missing Solana transaction outcome (meta.err)",
      blockTime
    );
  }
  if (tx.meta.err !== null) {
    return emptyExecutionRow(
      txHash,
      false,
      "Transaction failed on-chain",
      blockTime
    );
  }

  const accountKeys = resolveAccountKeysWithLoaded(tx);
  const feePayer =
    typeof accountKeys[0]?.pubkey === "string" ? accountKeys[0].pubkey : null;

  const walletInTx = accountKeys.some((k) => k?.pubkey === targetWallet);
  if (!walletInTx) {
    return emptyExecutionRow(
      txHash,
      false,
      "Target wallet did not participate in this transaction",
      blockTime,
      feePayer
    );
  }

  const signerAddresses = accountKeys
    .filter((k) => Boolean(k?.signer) && typeof k?.pubkey === "string")
    .map((k) => k.pubkey as string)
    .filter((addr, idx, arr) => arr.indexOf(addr) === idx);
  const sigArrayLen = Array.isArray(tx.transaction?.signatures)
    ? tx.transaction.signatures.length
    : 0;
  const signerCount = Math.max(signerAddresses.length, sigArrayLen, 1);
  const baseFeeLamports = signerCount * 5_000;

  const walletIsSigner = signerAddresses.includes(targetWallet);
  const walletRole: SolanaTxExecutionRow["walletRole"] =
    feePayer === targetWallet && walletIsSigner
      ? "fee_payer"
      : walletIsSigner
        ? "signer"
        : "account_only";

  const outerIxs = Array.isArray(tx.transaction?.message?.instructions)
    ? tx.transaction.message.instructions
    : [];
  const innerIxs = Array.isArray(tx.meta.innerInstructions)
    ? tx.meta.innerInstructions.flatMap((grp) =>
        Array.isArray(grp?.instructions) ? grp.instructions : []
      )
    : [];
  const allIxs = [...outerIxs, ...innerIxs];

  const otherSigners = walletIsSigner
    ? signerAddresses.filter(
        (addr) => addr !== targetWallet && isValidSolanaAddress(addr)
      )
    : [];
  const routerAttestationSigners = otherSigners.filter((addr) =>
    isKnownJupiterAttesterInTx(allIxs, addr)
  );
  const coSigners = otherSigners.filter(
    (addr) => !routerAttestationSigners.includes(addr)
  );
  const feePayerSponsor =
    walletIsSigner && feePayer && feePayer !== targetWallet ? feePayer : null;

  const meta = tx.meta;
  const totalFeeLamports =
    typeof meta.fee === "number" && Number.isFinite(meta.fee) && meta.fee >= 0
      ? meta.fee
      : null;
  const priorityFeeLamports =
    totalFeeLamports !== null
      ? Math.max(0, totalFeeLamports - baseFeeLamports)
      : null;
  const computeUnitsConsumed =
    typeof meta.computeUnitsConsumed === "number" &&
    Number.isFinite(meta.computeUnitsConsumed) &&
    meta.computeUnitsConsumed > 0
      ? meta.computeUnitsConsumed
      : null;
  const effectiveMicroLamportsPerCu =
    computeUnitsConsumed !== null &&
    computeUnitsConsumed > 0 &&
    priorityFeeLamports !== null &&
    priorityFeeLamports > 0
      ? Math.round((priorityFeeLamports * 1_000_000) / computeUnitsConsumed)
      : null;

  let parsedTransferTip = 0;
  for (const ix of allIxs) {
    if (
      (ix?.programId === SYSTEM_PROGRAM_ID || ix?.program === "system") &&
      ix?.parsed?.type === "transfer" &&
      typeof ix.parsed.info?.destination === "string" &&
      JITO_TIP_ACCOUNTS.has(ix.parsed.info.destination) &&
      typeof ix.parsed.info?.lamports === "number" &&
      Number.isFinite(ix.parsed.info.lamports) &&
      ix.parsed.info.lamports > 0
    ) {
      parsedTransferTip += ix.parsed.info.lamports;
    }
  }

  let balanceDeltaTip = 0;
  const preBalances = Array.isArray(meta.preBalances) ? meta.preBalances : null;
  const postBalances = Array.isArray(meta.postBalances)
    ? meta.postBalances
    : null;
  if (
    preBalances &&
    postBalances &&
    preBalances.length === postBalances.length &&
    accountKeys.length === preBalances.length
  ) {
    accountKeys.forEach((k, idx) => {
      if (typeof k?.pubkey === "string" && JITO_TIP_ACCOUNTS.has(k.pubkey)) {
        const pre = preBalances[idx];
        const post = postBalances[idx];
        if (typeof pre === "number" && typeof post === "number" && post > pre) {
          balanceDeltaTip += post - pre;
        }
      }
    });
  }

  const jitoTipLamports =
    parsedTransferTip > 0 ? parsedTransferTip : balanceDeltaTip;
  const jitoTipSource: SolanaTxExecutionRow["jitoTipSource"] =
    parsedTransferTip > 0
      ? "parsed_transfer"
      : balanceDeltaTip > 0
        ? "balance_delta"
        : "none";

  let usesComputeBudgetIx = false;
  let usesToken2022 = false;
  const dexSeen = new Set<string>();
  const dexPrograms: string[] = [];

  for (const ix of allIxs) {
    const pid = typeof ix?.programId === "string" ? ix.programId : "";
    if (!pid) continue;
    if (pid === COMPUTE_BUDGET_PROGRAM_ID) {
      usesComputeBudgetIx = true;
    }
    if (pid === TOKEN_2022_PROGRAM_ID) {
      usesToken2022 = true;
    }
    const dexLabel = SOLANA_DEX_PROGRAMS[pid];
    if (dexLabel && !dexSeen.has(dexLabel)) {
      dexSeen.add(dexLabel);
      dexPrograms.push(dexLabel);
    }
  }

  return {
    txHash,
    blockTime,
    feePayer,
    feePayerSponsor,
    walletInTx: true,
    walletRole,
    coSigners,
    routerAttestationSigners,
    totalFeeLamports,
    baseFeeLamports,
    priorityFeeLamports,
    computeUnitsConsumed,
    effectiveMicroLamportsPerCu,
    jitoTipLamports,
    jitoTipSource,
    usesJitoTip: jitoTipLamports > 0,
    usesComputeBudgetIx,
    usesToken2022,
    dexPrograms,
    rpcErrored: false,
    errorReason: null,
  };
}

export async function inspectSolanaExecutionTransaction(
  txHash: string,
  walletAddress: string,
  deadlineMs?: number
): Promise<SolanaTxExecutionRow> {
  if (!isValidSolanaSignature(txHash) || !isValidSolanaAddress(walletAddress)) {
    return emptyExecutionRow(
      txHash,
      false,
      "Invalid transaction signature or wallet address"
    );
  }

  const fetched = await fetchConfirmedTransactionRaw(txHash, deadlineMs);
  if (!fetched.tx || fetched.rpcErrored || fetched.errorReason) {
    return emptyExecutionRow(
      txHash,
      fetched.rpcErrored,
      fetched.errorReason ?? "Transaction not found on RPC"
    );
  }

  return parseSolanaExecutionFromTx(txHash, walletAddress, fetched.tx);
}

function lamportsToSol(lamports: number): number {
  return Math.round((lamports / 1_000_000_000) * 1_000_000) / 1_000_000;
}

export function summarizeSolanaExecutionFingerprint(
  rows: SolanaTxExecutionRow[]
): SolanaExecutionSummary {
  const validRows = rows.filter(
    (r) => !r.rpcErrored && !r.errorReason && r.walletInTx
  );
  const erroredCount = rows.length - validRows.length;
  const signerRows = validRows.filter((r) => r.walletRole !== "account_only");
  const accountOnlyCount = validRows.length - signerRows.length;

  const jitoRows = signerRows.filter(
    (r) => r.usesJitoTip && r.jitoTipLamports > 0
  );
  const avgJitoTipLamports =
    jitoRows.length > 0
      ? Math.round(
          jitoRows.reduce((s, r) => s + r.jitoTipLamports, 0) / jitoRows.length
        )
      : null;
  const maxJitoTipLamports =
    jitoRows.length > 0
      ? Math.max(...jitoRows.map((r) => r.jitoTipLamports))
      : null;
  const avgJitoTipSol =
    avgJitoTipLamports !== null ? lamportsToSol(avgJitoTipLamports) : null;
  const maxJitoTipSol =
    maxJitoTipLamports !== null ? lamportsToSol(maxJitoTipLamports) : null;

  const priorityVals = signerRows
    .map((r) => r.priorityFeeLamports)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const avgPriorityFeeLamports =
    priorityVals.length > 0
      ? Math.round(
          priorityVals.reduce((s, v) => s + v, 0) / priorityVals.length
        )
      : null;
  const maxPriorityFeeLamports =
    priorityVals.length > 0 ? Math.max(...priorityVals) : null;
  const avgPriorityFeeSol =
    avgPriorityFeeLamports !== null
      ? lamportsToSol(avgPriorityFeeLamports)
      : null;
  const maxPriorityFeeSol =
    maxPriorityFeeLamports !== null
      ? lamportsToSol(maxPriorityFeeLamports)
      : null;

  const totalFeeVals = signerRows
    .map((r) => r.totalFeeLamports)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const avgTotalFeeSol =
    totalFeeVals.length > 0
      ? lamportsToSol(
          totalFeeVals.reduce((s, v) => s + v, 0) / totalFeeVals.length
        )
      : null;

  const cuPriceVals = signerRows
    .map((r) => r.effectiveMicroLamportsPerCu)
    .filter((v): v is number => v !== null && Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  let medianMicroLamportsPerCu: number | null = null;
  if (cuPriceVals.length > 0) {
    const mid = Math.floor(cuPriceVals.length / 2);
    medianMicroLamportsPerCu =
      cuPriceVals.length % 2 === 1
        ? cuPriceVals[mid]
        : Math.round((cuPriceVals[mid - 1] + cuPriceVals[mid]) / 2);
  }

  const jitoSources = new Set(jitoRows.map((r) => r.jitoTipSource));
  const jitoTipSourceSummary: SolanaExecutionSummary["jitoTipSourceSummary"] =
    jitoRows.length === 0
      ? "none"
      : jitoSources.size > 1
        ? "mixed"
        : (jitoRows[0]?.jitoTipSource ?? "none");

  const dexSet = new Set<string>();
  const dexPrograms: string[] = [];
  const coSignerSet = new Set<string>();
  const coSigners: string[] = [];
  const attSet = new Set<string>();
  const routerAttestationSigners: string[] = [];
  const sponsorSet = new Set<string>();
  const feePayerSponsors: string[] = [];
  let usesToken2022 = false;

  for (const row of validRows) {
    if (row.usesToken2022) {
      usesToken2022 = true;
    }
    for (const d of row.dexPrograms) {
      if (!dexSeenHelper(dexSet, d)) {
        dexPrograms.push(d);
      }
    }
    for (const cs of row.coSigners) {
      if (!dexSeenHelper(coSignerSet, cs)) {
        coSigners.push(cs);
      }
    }
    for (const att of row.routerAttestationSigners) {
      if (!dexSeenHelper(attSet, att)) {
        routerAttestationSigners.push(att);
      }
    }
    if (row.feePayerSponsor && !dexSeenHelper(sponsorSet, row.feePayerSponsor)) {
      feePayerSponsors.push(row.feePayerSponsor);
    }
  }

  let copyCompetitionTier: SolanaExecutionSummary["copyCompetitionTier"] =
    "unknown";
  if (signerRows.length > 0 && (jitoRows.length > 0 || priorityVals.length > 0)) {
    if (jitoRows.length > 0 && maxJitoTipLamports !== null) {
      copyCompetitionTier =
        maxJitoTipLamports >= HIGH_JITO_TIP_LAMPORTS
          ? "high_jito_tip"
          : "jito_mev_protect";
    } else if (
      maxPriorityFeeLamports !== null &&
      maxPriorityFeeLamports >= ELEVATED_PRIORITY_FEE_LAMPORTS
    ) {
      copyCompetitionTier = "elevated_fee";
    } else {
      copyCompetitionTier = "no_jito_observed";
    }
  }

  let recommendation =
    accountOnlyCount > 0 && signerRows.length === 0
      ? `Observed ${accountOnlyCount} transaction(s) where this wallet appeared as a non-signing account (keeper/delegated fill); execution fee tier is unknown.`
      : "Verified Solana RPC execution fee evidence was unavailable for these signatures.";

  if (copyCompetitionTier === "high_jito_tip") {
    recommendation = `High Jito tip observed (${jitoRows.length}/${signerRows.length} signed txs, max ${maxJitoTipSol} SOL; ${jitoTipSourceSummary === "balance_delta" ? "net balance delta" : "parsed transfer"}). Keep copy-bot MEV protection active and cap total fees relative to your copy size. Non-Jito routers (0slot/Nozomi/bloXroute) are not checked.`;
  } else if (copyCompetitionTier === "jito_mev_protect") {
    recommendation = `Small Jito tip observed (${jitoRows.length}/${signerRows.length} signed txs, avg ${avgJitoTipSol} SOL / ${avgJitoTipLamports?.toLocaleString("en-US")} lamports). Consistent with MEV-protect routing; small 1–3 tx sample cannot confirm slot race intensity, and non-Jito routers (0slot/Nozomi/bloXroute) are not checked.`;
  } else if (copyCompetitionTier === "elevated_fee") {
    recommendation = `Elevated Solana priority fee observed (avg ${avgPriorityFeeSol} SOL, max ${maxPriorityFeeSol} SOL across ${signerRows.length} signed txs). Non-Jito landing routers (0slot/Nozomi/bloXroute) are not checked; cap priority fees relative to your copy size.`;
  } else if (copyCompetitionTier === "no_jito_observed") {
    recommendation = `No Jito tip observed across ${signerRows.length} sampled signed tx(s); estimated priority fee averaged ${avgPriorityFeeSol} SOL${medianMicroLamportsPerCu !== null ? ` (${medianMicroLamportsPerCu.toLocaleString("en-US")} eff. uLam/consumed CU)` : ""}. Other landing services (0slot, Nozomi, bloXroute) are not checked — absence of Jito does not guarantee retail fees can match slot pace.`;
  }

  return {
    inspectedCount: validRows.length,
    signerTxCount: signerRows.length,
    accountOnlyCount,
    erroredCount,
    jitoTxCount: jitoRows.length,
    avgJitoTipLamports,
    maxJitoTipLamports,
    avgJitoTipSol,
    maxJitoTipSol,
    avgPriorityFeeLamports,
    maxPriorityFeeLamports,
    avgPriorityFeeSol,
    maxPriorityFeeSol,
    avgTotalFeeSol,
    medianMicroLamportsPerCu,
    jitoTipSourceSummary,
    dexPrograms,
    coSigners,
    routerAttestationSigners,
    feePayerSponsors,
    usesToken2022,
    copyCompetitionTier,
    recommendation,
  };
}

function dexSeenHelper(set: Set<string>, value: string): boolean {
  if (set.has(value)) return true;
  set.add(value);
  return false;
}

export interface SolanaTxTokenDelta {
  owner: string;
  mint: string;
  decimals: number;
  deltaRaw: string;
  deltaUiString: string;
  deltaUi: number;
}

export interface SolanaTxVerificationResult {
  txHash: string;
  verified: boolean;
  slot: number | null;
  blockTime: number | null;
  feePayer: string | null;
  signers: string[];
  walletRole: "fee_payer" | "signer" | "account_only" | "absent" | null;
  feeLamports: number | null;
  priorityFeeLamports: number | null;
  jitoTipLamports: number;
  solDeltaLamports: number | null;
  tokenChanges: SolanaTxTokenDelta[];
  tokenBalanceMetadataIncomplete: boolean;
  rpcErrored: boolean;
  errorReason: string | null;
}

function pow10BigInt(exp: number): bigint {
  let out = BigInt(1);
  for (let i = 0; i < exp; i++) {
    out *= BigInt(10);
  }
  return out;
}

function parseRawTokenAmount(
  entry: RawTokenBalanceEntry
): { raw: bigint; decimals: number } | null {
  const ta = entry.uiTokenAmount;
  if (!ta) return null;

  const rawAmtStr = typeof ta.amount === "string" ? ta.amount.trim() : "";
  const dec = ta.decimals;
  if (
    /^\d+$/.test(rawAmtStr) &&
    typeof dec === "number" &&
    Number.isInteger(dec) &&
    dec >= 0 &&
    dec <= 255
  ) {
    return { raw: BigInt(rawAmtStr), decimals: dec };
  }

  let uiStr = typeof ta.uiAmountString === "string" ? ta.uiAmountString.trim() : "";
  if (!uiStr && typeof ta.uiAmount === "number" && Number.isFinite(ta.uiAmount) && ta.uiAmount >= 0) {
    uiStr = ta.uiAmount.toString();
  }
  if (!/^\d+(?:\.\d+)?$/.test(uiStr)) {
    return null;
  }

  const [intPart, fracPart = ""] = uiStr.split(".");
  if (fracPart.length > 255) {
    const trimmedFrac = fracPart.slice(0, 255);
    return {
      raw: BigInt(`${intPart}${trimmedFrac}`),
      decimals: 255,
    };
  }
  return {
    raw: BigInt(`${intPart}${fracPart}`),
    decimals: fracPart.length,
  };
}

function formatSignedBigIntDecimal(raw: bigint, decimals: number): string {
  const neg = raw < BigInt(0);
  const absStr = (neg ? -raw : raw).toString();
  if (decimals <= 0) {
    return `${neg ? "-" : ""}${absStr}`;
  }
  const padded = absStr.padStart(decimals + 1, "0");
  const intPart = padded.slice(0, padded.length - decimals);
  const fracPart = padded.slice(padded.length - decimals).replace(/0+$/, "");
  if (!fracPart) {
    return `${neg ? "-" : ""}${intPart}`;
  }
  return `${neg ? "-" : ""}${intPart}.${fracPart}`;
}

/**
 * Parses a confirmed Solana RPC getTransaction payload into verifiable on-chain proof
 * (slot, signers, fees/Jito tips, and exact BigInt net post-pre token balance deltas).
 */
export function parseSolanaTxVerification(
  txHash: string,
  targetWallet: string | null,
  rawTx: unknown
): SolanaTxVerificationResult {
  const tx = (rawTx && typeof rawTx === "object"
    ? rawTx
    : null) as RawTransactionShape | null;
  if (!tx) {
    return {
      txHash,
      verified: false,
      slot: null,
      blockTime: null,
      feePayer: null,
      signers: [],
      walletRole: null,
      feeLamports: null,
      priorityFeeLamports: null,
      jitoTipLamports: 0,
      solDeltaLamports: null,
      tokenChanges: [],
      tokenBalanceMetadataIncomplete: false,
      rpcErrored: false,
      errorReason: "Transaction not found on RPC",
    };
  }

  const rawKeys = tx.transaction?.message?.accountKeys;
  if (
    !tx.meta ||
    typeof tx.meta !== "object" ||
    !Array.isArray(rawKeys) ||
    rawKeys.length === 0
  ) {
    return {
      txHash,
      verified: false,
      slot: typeof tx.slot === "number" ? tx.slot : null,
      blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
      feePayer: null,
      signers: [],
      walletRole: null,
      feeLamports: null,
      priorityFeeLamports: null,
      jitoTipLamports: 0,
      solDeltaLamports: null,
      tokenChanges: [],
      tokenBalanceMetadataIncomplete: false,
      rpcErrored: false,
      errorReason: "Incomplete Solana transaction payload",
    };
  }

  const blockTime = typeof tx.blockTime === "number" ? tx.blockTime : null;
  const slot =
    typeof tx.slot === "number" && Number.isFinite(tx.slot) ? tx.slot : null;

  if (!("err" in tx.meta) || tx.meta.err === undefined) {
    return {
      txHash,
      verified: false,
      slot,
      blockTime,
      feePayer: null,
      signers: [],
      walletRole: null,
      feeLamports: null,
      priorityFeeLamports: null,
      jitoTipLamports: 0,
      solDeltaLamports: null,
      tokenChanges: [],
      tokenBalanceMetadataIncomplete: false,
      rpcErrored: false,
      errorReason: "Missing Solana transaction outcome (meta.err)",
    };
  }
  if (tx.meta.err !== null) {
    return {
      txHash,
      verified: false,
      slot,
      blockTime,
      feePayer: null,
      signers: [],
      walletRole: null,
      feeLamports: null,
      priorityFeeLamports: null,
      jitoTipLamports: 0,
      solDeltaLamports: null,
      tokenChanges: [],
      tokenBalanceMetadataIncomplete: false,
      rpcErrored: false,
      errorReason: "Transaction failed on-chain",
    };
  }

  const accountKeys = resolveAccountKeysWithLoaded(tx);
  const feePayer =
    typeof accountKeys[0]?.pubkey === "string" ? accountKeys[0].pubkey : null;
  const signers = accountKeys
    .filter((k) => Boolean(k?.signer) && typeof k?.pubkey === "string")
    .map((k) => k.pubkey as string)
    .filter((addr, idx, arr) => arr.indexOf(addr) === idx);

  let walletRole: SolanaTxVerificationResult["walletRole"] = null;
  let solDeltaLamports: number | null = null;
  const preBalances = Array.isArray(tx.meta.preBalances) ? tx.meta.preBalances : null;
  const postBalances = Array.isArray(tx.meta.postBalances) ? tx.meta.postBalances : null;

  if (targetWallet) {
    const inTx = accountKeys.some((k) => k?.pubkey === targetWallet);
    if (!inTx) {
      walletRole = "absent";
    } else if (feePayer === targetWallet && signers.includes(targetWallet)) {
      walletRole = "fee_payer";
    } else if (signers.includes(targetWallet)) {
      walletRole = "signer";
    } else {
      walletRole = "account_only";
    }
    const walletIdx = accountKeys.findIndex((k) => k?.pubkey === targetWallet);
    if (
      walletIdx >= 0 &&
      preBalances &&
      postBalances &&
      walletIdx < preBalances.length &&
      walletIdx < postBalances.length
    ) {
      const pre = preBalances[walletIdx];
      const post = postBalances[walletIdx];
      if (typeof pre === "number" && typeof post === "number") {
        solDeltaLamports = post - pre;
      }
    }
  }

  const sigArrayLen = Array.isArray(tx.transaction?.signatures)
    ? tx.transaction.signatures.length
    : 0;
  const baseFeeLamports = Math.max(signers.length, sigArrayLen, 1) * 5_000;
  const feeLamports =
    typeof tx.meta.fee === "number" && Number.isFinite(tx.meta.fee) && tx.meta.fee >= 0
      ? tx.meta.fee
      : null;
  const priorityFeeLamports =
    feeLamports !== null ? Math.max(0, feeLamports - baseFeeLamports) : null;

  const outerIxs = Array.isArray(tx.transaction?.message?.instructions)
    ? tx.transaction.message.instructions
    : [];
  const innerIxs = Array.isArray(tx.meta.innerInstructions)
    ? tx.meta.innerInstructions.flatMap((grp) =>
        Array.isArray(grp?.instructions) ? grp.instructions : []
      )
    : [];
  let parsedTip = 0;
  for (const ix of [...outerIxs, ...innerIxs]) {
    if (
      (ix?.programId === SYSTEM_PROGRAM_ID || ix?.program === "system") &&
      ix?.parsed?.type === "transfer" &&
      typeof ix.parsed.info?.destination === "string" &&
      JITO_TIP_ACCOUNTS.has(ix.parsed.info.destination) &&
      typeof ix.parsed.info?.lamports === "number" &&
      Number.isFinite(ix.parsed.info.lamports) &&
      ix.parsed.info.lamports > 0
    ) {
      parsedTip += ix.parsed.info.lamports;
    }
  }
  let balanceDeltaTip = 0;
  if (
    preBalances &&
    postBalances &&
    preBalances.length === postBalances.length &&
    accountKeys.length === preBalances.length
  ) {
    accountKeys.forEach((k, idx) => {
      if (typeof k?.pubkey === "string" && JITO_TIP_ACCOUNTS.has(k.pubkey)) {
        const pre = preBalances[idx];
        const post = postBalances[idx];
        if (typeof pre === "number" && typeof post === "number" && post > pre) {
          balanceDeltaTip += post - pre;
        }
      }
    });
  }
  const jitoTipLamports = parsedTip > 0 ? parsedTip : balanceDeltaTip;

  const hasPreTokens = Array.isArray(tx.meta.preTokenBalances);
  const hasPostTokens = Array.isArray(tx.meta.postTokenBalances);
  const tokenBalanceMetadataIncomplete = !hasPreTokens || !hasPostTokens;

  const deltaMap = new Map<
    string,
    { owner: string; mint: string; decimals: number; raw: bigint }
  >();
  if (hasPreTokens && hasPostTokens) {
    const addBalanceEntries = (entries: RawTokenBalanceEntry[], sign: 1 | -1) => {
      for (const entry of entries) {
        const owner = typeof entry?.owner === "string" ? entry.owner : "";
        const mint = typeof entry?.mint === "string" ? entry.mint : "";
        if (!owner || !mint) continue;
        const parsedAmt = parseRawTokenAmount(entry);
        if (!parsedAmt) continue;

        const key = `${owner}:${mint}`;
        const existing = deltaMap.get(key);
        const signedRaw =
          sign === 1 ? parsedAmt.raw : -parsedAmt.raw;
        if (!existing) {
          deltaMap.set(key, {
            owner,
            mint,
            decimals: parsedAmt.decimals,
            raw: signedRaw,
          });
        } else if (existing.decimals === parsedAmt.decimals) {
          existing.raw += signedRaw;
        } else if (parsedAmt.decimals > existing.decimals) {
          const factor = pow10BigInt(parsedAmt.decimals - existing.decimals);
          existing.raw = existing.raw * factor + signedRaw;
          existing.decimals = parsedAmt.decimals;
        } else {
          const factor = pow10BigInt(existing.decimals - parsedAmt.decimals);
          existing.raw += signedRaw * factor;
        }
      }
    };
    addBalanceEntries(tx.meta.postTokenBalances!, 1);
    addBalanceEntries(tx.meta.preTokenBalances!, -1);
  }

  const tokenChanges: SolanaTxTokenDelta[] = Array.from(deltaMap.values())
    .filter((d) => d.raw !== BigInt(0))
    .map((d) => {
      const deltaUiString = formatSignedBigIntDecimal(d.raw, d.decimals);
      const parsedNum = Number(deltaUiString);
      return {
        owner: d.owner,
        mint: d.mint,
        decimals: d.decimals,
        deltaRaw: d.raw.toString(),
        deltaUiString,
        deltaUi: Number.isFinite(parsedNum) ? parsedNum : 0,
      };
    })
    .sort((a, b) => {
      if (targetWallet) {
        const aTarget = a.owner === targetWallet ? 0 : 1;
        const bTarget = b.owner === targetWallet ? 0 : 1;
        if (aTarget !== bTarget) return aTarget - bTarget;
      }
      return Math.abs(b.deltaUi) - Math.abs(a.deltaUi);
    })
    .slice(0, 8);

  return {
    txHash,
    verified: true,
    slot,
    blockTime,
    feePayer,
    signers,
    walletRole,
    feeLamports,
    priorityFeeLamports,
    jitoTipLamports,
    solDeltaLamports,
    tokenChanges,
    tokenBalanceMetadataIncomplete,
    rpcErrored: false,
    errorReason: null,
  };
}

export async function verifySolanaTransaction(
  txHash: string,
  targetWallet?: string | null,
  deadlineMs?: number
): Promise<SolanaTxVerificationResult> {
  if (!isValidSolanaSignature(txHash)) {
    return {
      txHash,
      verified: false,
      slot: null,
      blockTime: null,
      feePayer: null,
      signers: [],
      walletRole: null,
      feeLamports: null,
      priorityFeeLamports: null,
      jitoTipLamports: 0,
      solDeltaLamports: null,
      tokenChanges: [],
      tokenBalanceMetadataIncomplete: false,
      rpcErrored: false,
      errorReason: "Invalid transaction signature",
    };
  }
  const cleanWallet =
    targetWallet && isValidSolanaAddress(targetWallet) ? targetWallet.trim() : null;
  const fetched = await fetchConfirmedTransactionRaw(txHash, deadlineMs);
  if (!fetched.tx || fetched.rpcErrored || fetched.errorReason) {
    return {
      txHash,
      verified: false,
      slot: null,
      blockTime: null,
      feePayer: null,
      signers: [],
      walletRole: null,
      feeLamports: null,
      priorityFeeLamports: null,
      jitoTipLamports: 0,
      solDeltaLamports: null,
      tokenChanges: [],
      tokenBalanceMetadataIncomplete: false,
      rpcErrored: fetched.rpcErrored,
      errorReason: fetched.errorReason ?? "Transaction not found on RPC",
    };
  }
  return parseSolanaTxVerification(txHash, cleanWallet, fetched.tx);
}

const SPL_MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

/**
 * Builds an unsigned SPL Memo legacy transaction for Solana Actions / Blinks.
 * Parallax web UI stays strictly read-only; external Blink wallets sign/broadcast if invoked.
 */
export async function buildUnsignedMemoTransaction(
  payerAddress: string,
  memoText: string,
  deadlineMs?: number
): Promise<{
  transactionBase64: string;
  blockhash: string;
  lastValidBlockHeight: number | null;
}> {
  const cleanPayer = payerAddress.trim();
  if (!isValidSolanaAddress(cleanPayer)) {
    throw new Error("Invalid payer wallet address.");
  }
  const payerPk = new PublicKey(cleanPayer);
  if (!PublicKey.isOnCurve(payerPk.toBytes())) {
    throw new Error("Payer account must be a valid on-curve Solana keypair.");
  }
  if (!/^[\x20-\x7E]{1,180}$/.test(memoText)) {
    throw new Error("Memo payload must be 1-180 printable ASCII characters.");
  }

  const rpcUrl = validateSolanaRpcUrl(
    process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC
  );
  const remaining = deadlineMs !== undefined ? deadlineMs - Date.now() : 4_000;
  if (remaining < 400) {
    throw new Error("Solana RPC latency budget exceeded.");
  }

  const res = await fetch(rpcUrl, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getLatestBlockhash",
      params: [{ commitment: "finalized" }],
    }),
    signal: AbortSignal.timeout(Math.min(4_000, remaining)),
  });
  if (!res.ok) {
    throw new Error(sanitizeRpcErrorReason(undefined, res.status));
  }
  const json = (await res.json()) as {
    error?: { code?: number } | unknown;
    result?: {
      value?: {
        blockhash?: string;
        lastValidBlockHeight?: number;
      };
    };
  };
  if (!json || typeof json !== "object" || json.error || !json.result?.value?.blockhash) {
    const errCode =
      json && typeof json.error === "object" && json.error
        ? (json.error as { code?: number }).code
        : undefined;
    throw new Error(sanitizeRpcErrorReason(errCode));
  }

  const blockhash = json.result.value.blockhash;
  const lastValidBlockHeight =
    typeof json.result.value.lastValidBlockHeight === "number"
      ? json.result.value.lastValidBlockHeight
      : null;

  const tx = new Transaction({
    feePayer: payerPk,
    blockhash: blockhash as NonNullable<Transaction["recentBlockhash"]>,
    lastValidBlockHeight: lastValidBlockHeight ?? 0,
  });
  tx.add(
    new TransactionInstruction({
      programId: new PublicKey(SPL_MEMO_PROGRAM_ID),
      keys: [{ pubkey: payerPk, isSigner: true, isWritable: false }],
      data: Buffer.from(memoText, "utf8"),
    })
  );

  const bytes = await tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });
  return {
    transactionBase64: Buffer.from(bytes).toString("base64"),
    blockhash,
    lastValidBlockHeight,
  };
}
