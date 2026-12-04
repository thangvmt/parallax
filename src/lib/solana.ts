import { createHash } from "node:crypto";
import { PublicKey } from "@solana/web3.js";

const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";
const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";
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
const SOL_DOMAIN_RE = /^[a-z0-9][a-z0-9-]{0,62}\.sol$/i;

const COMPUTE_BUDGET_PROGRAM_ID =
  "ComputeBudget111111111111111111111111111111";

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

export interface SolanaAccountInspection {
  kind: "mint" | "wallet" | "program" | "empty" | "unknown";
  tokenProgramId?: string;
  executable?: boolean;
  mintAuthorityPresent?: boolean;
  freezeAuthorityPresent?: boolean;
  rpcErrored: boolean;
}

export interface RelayerUnmaskResult {
  txHash: string;
  realSigner: string | null;
  coSigners: string[];
  relayerInTx: boolean;
  feePayer: string | null;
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
                mintAuthority?: string | null;
                freezeAuthority?: string | null;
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
      return {
        kind: "mint",
        tokenProgramId: info.owner,
        mintAuthorityPresent: Boolean(parsedInfo?.mintAuthority),
        freezeAuthorityPresent: Boolean(parsedInfo?.freezeAuthority),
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
      relayerInTx: false,
      feePayer: null,
      blockTime: null,
      rpcErrored: false,
      errorReason: "Invalid transaction signature or relayer address",
    };
  }

  let rpcUrl: string;
  try {
    rpcUrl = validateSolanaRpcUrl(
      process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC
    );
  } catch {
    return {
      txHash,
      realSigner: null,
      coSigners: [],
      relayerInTx: false,
      feePayer: null,
      blockTime: null,
      rpcErrored: true,
      errorReason: "Invalid SOLANA_RPC_URL configuration",
    };
  }

  const execRpc = async (timeoutMs: number) =>
    fetch(rpcUrl, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [
          txHash.trim(),
          {
            encoding: "jsonParsed",
            maxSupportedTransactionVersion: 1,
            commitment: "confirmed",
          },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

  const remainingMs =
    deadlineMs !== undefined ? deadlineMs - Date.now() : 4_000;
  if (remainingMs < 500) {
    return {
      txHash,
      realSigner: null,
      coSigners: [],
      relayerInTx: false,
      feePayer: null,
      blockTime: null,
      rpcErrored: true,
      errorReason: "Request latency budget exceeded",
    };
  }

  try {
    let res = await execRpc(Math.min(4_000, remainingMs));
    if (res.status === 429) {
      const afterDelayRemaining =
        deadlineMs !== undefined ? deadlineMs - Date.now() : 4_000;
      if (afterDelayRemaining >= 2_500) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        res = await execRpc(Math.min(3_500, deadlineMs ? deadlineMs - Date.now() : 3_500));
      }
    }

    if (!res.ok) {
      return {
        txHash,
        realSigner: null,
        coSigners: [],
        relayerInTx: false,
        feePayer: null,
        blockTime: null,
        rpcErrored: true,
        errorReason:
          res.status === 429
            ? "RPC rate-limited (429)"
            : `RPC HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as {
      error?: { code?: number; message?: string } | unknown;
      result?: {
        blockTime?: number | null;
        transaction?: {
          message?: {
            accountKeys?: Array<
              | {
                  pubkey?: string;
                  signer?: boolean;
                }
              | string
            >;
          };
        };
      } | null;
    };

    if (!json || typeof json !== "object" || json.error || !("result" in json)) {
      const errObj =
        json && typeof json.error === "object" && json.error
          ? (json.error as { code?: number; message?: string })
          : null;
      return {
        txHash,
        realSigner: null,
        coSigners: [],
        relayerInTx: false,
        feePayer: null,
        blockTime: null,
        rpcErrored: true,
        errorReason:
          typeof errObj?.message === "string"
            ? errObj.message.slice(0, 120)
            : "Solana RPC error response",
      };
    }

    const tx = json.result;
    if (!tx) {
      return {
        txHash,
        realSigner: null,
        coSigners: [],
        relayerInTx: false,
        feePayer: null,
        blockTime: null,
        rpcErrored: false,
        errorReason: "Transaction not found on RPC",
      };
    }

    const rawKeys = Array.isArray(tx.transaction?.message?.accountKeys)
      ? tx.transaction.message.accountKeys
      : [];
    const accountKeys = rawKeys.map((k) =>
      typeof k === "string" ? { pubkey: k, signer: false } : k
    );
    const feePayer =
      typeof accountKeys[0]?.pubkey === "string" ? accountKeys[0].pubkey : null;
    const relayerInTx = accountKeys.some((k) => k?.pubkey === relayerAddress);
    if (!relayerInTx) {
      return {
        txHash,
        realSigner: null,
        coSigners: [],
        relayerInTx: false,
        feePayer,
        blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
        rpcErrored: false,
        errorReason: "Relayer address did not participate in this transaction",
      };
    }

    const coSigners = accountKeys
      .filter(
        (k) =>
          Boolean(k?.signer) &&
          typeof k?.pubkey === "string" &&
          k.pubkey !== relayerAddress &&
          isValidSolanaAddress(k.pubkey)
      )
      .map((k) => k.pubkey as string)
      .filter((addr, idx, arr) => arr.indexOf(addr) === idx);

    return {
      txHash,
      realSigner: coSigners[0] ?? null,
      coSigners,
      relayerInTx: true,
      feePayer,
      blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
      rpcErrored: false,
      errorReason: null,
    };
  } catch (err) {
    return {
      txHash,
      realSigner: null,
      coSigners: [],
      relayerInTx: false,
      feePayer: null,
      blockTime: null,
      rpcErrored: true,
      errorReason:
        err instanceof Error && err.name === "TimeoutError"
          ? "Solana RPC request timed out"
          : "Solana RPC connection error",
    };
  }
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
  rpcErrored: boolean;
  latencyMs: number;
}

export interface SolanaTxExecutionRow {
  txHash: string;
  blockTime: number | null;
  feePayer: string | null;
  walletInTx: boolean;
  coSigners: string[];
  totalFeeLamports: number | null;
  baseFeeLamports: number;
  priorityFeeLamports: number | null;
  computeUnitsConsumed: number | null;
  effectiveMicroLamportsPerCu: number | null;
  jitoTipLamports: number;
  usesJitoTip: boolean;
  usesComputeBudgetIx: boolean;
  usesToken2022: boolean;
  dexPrograms: string[];
  rpcErrored: boolean;
  errorReason: string | null;
}

export interface SolanaExecutionSummary {
  inspectedCount: number;
  erroredCount: number;
  jitoTxCount: number;
  avgJitoTipSol: number | null;
  maxJitoTipSol: number | null;
  avgPriorityFeeSol: number | null;
  maxPriorityFeeSol: number | null;
  avgTotalFeeSol: number | null;
  medianMicroLamportsPerCu: number | null;
  dexPrograms: string[];
  coSigners: string[];
  usesToken2022: boolean;
  copyCompetitionTier:
    | "jito_priority"
    | "elevated_fee"
    | "standard_retail"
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
      rpcErrored: false,
      latencyMs: 0,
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
      rpcErrored: false,
      latencyMs: Date.now() - startedAt,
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
      rpcErrored: true,
      latencyMs: Date.now() - startedAt,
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
      rpcErrored: true,
      latencyMs: Date.now() - startedAt,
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
        rpcErrored: true,
        latencyMs: Date.now() - startedAt,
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
        rpcErrored: true,
        latencyMs: Date.now() - startedAt,
      };
    }

    const val = json.result?.value;
    if (!val) {
      return {
        domain,
        pda,
        resolvedAddress: null,
        notFound: true,
        rpcErrored: false,
        latencyMs: Date.now() - startedAt,
      };
    }

    const base64Data = Array.isArray(val.data)
      ? typeof val.data[0] === "string"
        ? val.data[0]
        : ""
      : typeof val.data === "string"
        ? val.data
        : "";
    const resolvedAddress = parseSnsAccountOwner(
      base64Data,
      typeof val.owner === "string" ? val.owner : ""
    );

    return {
      domain,
      pda,
      resolvedAddress,
      notFound: !resolvedAddress,
      rpcErrored: false,
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return {
      domain,
      pda,
      resolvedAddress: null,
      notFound: false,
      rpcErrored: true,
      latencyMs: Date.now() - startedAt,
    };
  }
}

interface RawParsedInstruction {
  programId?: string;
  program?: string;
  parsed?: {
    type?: string;
    info?: {
      destination?: string;
      lamports?: number;
    };
  };
}

interface RawTransactionShape {
  blockTime?: number | null;
  meta?: {
    fee?: number;
    preBalances?: number[];
    postBalances?: number[];
    computeUnitsConsumed?: number;
    innerInstructions?: Array<{
      instructions?: RawParsedInstruction[];
    }>;
  } | null;
  transaction?: {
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

export function parseSolanaExecutionFromTx(
  txHash: string,
  targetWallet: string,
  rawTx: unknown
): SolanaTxExecutionRow {
  const tx = (rawTx && typeof rawTx === "object"
    ? rawTx
    : null) as RawTransactionShape | null;
  if (!tx) {
    return {
      txHash,
      blockTime: null,
      feePayer: null,
      walletInTx: false,
      coSigners: [],
      totalFeeLamports: null,
      baseFeeLamports: 5_000,
      priorityFeeLamports: null,
      computeUnitsConsumed: null,
      effectiveMicroLamportsPerCu: null,
      jitoTipLamports: 0,
      usesJitoTip: false,
      usesComputeBudgetIx: false,
      usesToken2022: false,
      dexPrograms: [],
      rpcErrored: false,
      errorReason: "Transaction not found on RPC",
    };
  }

  const rawKeys = Array.isArray(tx.transaction?.message?.accountKeys)
    ? tx.transaction.message.accountKeys
    : [];
  const accountKeys = rawKeys.map((k) =>
    typeof k === "string" ? { pubkey: k, signer: false } : k
  );
  const feePayer =
    typeof accountKeys[0]?.pubkey === "string" ? accountKeys[0].pubkey : null;

  const signerAddresses = accountKeys
    .filter((k) => Boolean(k?.signer) && typeof k?.pubkey === "string")
    .map((k) => k.pubkey as string)
    .filter((addr, idx, arr) => arr.indexOf(addr) === idx);
  const signerCount = Math.max(1, signerAddresses.length);
  const baseFeeLamports = signerCount * 5_000;

  const coSigners = signerAddresses.filter(
    (addr) => addr !== targetWallet && isValidSolanaAddress(addr)
  );
  const walletInTx = accountKeys.some((k) => k?.pubkey === targetWallet);

  const meta = tx.meta ?? null;
  const totalFeeLamports =
    typeof meta?.fee === "number" && Number.isFinite(meta.fee) && meta.fee >= 0
      ? meta.fee
      : null;
  const priorityFeeLamports =
    totalFeeLamports !== null
      ? Math.max(0, totalFeeLamports - baseFeeLamports)
      : null;
  const computeUnitsConsumed =
    typeof meta?.computeUnitsConsumed === "number" &&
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

  const outerIxs = Array.isArray(tx.transaction?.message?.instructions)
    ? tx.transaction.message.instructions
    : [];
  const innerIxs = Array.isArray(meta?.innerInstructions)
    ? meta.innerInstructions.flatMap((grp) =>
        Array.isArray(grp?.instructions) ? grp.instructions : []
      )
    : [];
  const allIxs = [...outerIxs, ...innerIxs];

  let jitoTipLamports = 0;
  const preBalances = Array.isArray(meta?.preBalances) ? meta.preBalances : null;
  const postBalances = Array.isArray(meta?.postBalances)
    ? meta.postBalances
    : null;
  if (
    preBalances &&
    postBalances &&
    preBalances.length === postBalances.length
  ) {
    accountKeys.forEach((k, idx) => {
      if (typeof k?.pubkey === "string" && JITO_TIP_ACCOUNTS.has(k.pubkey)) {
        const pre = preBalances[idx];
        const post = postBalances[idx];
        if (typeof pre === "number" && typeof post === "number" && post > pre) {
          jitoTipLamports += post - pre;
        }
      }
    });
  } else {
    for (const ix of allIxs) {
      if (
        (ix?.programId === SYSTEM_PROGRAM_ID || ix?.program === "system") &&
        ix?.parsed?.type === "transfer" &&
        typeof ix.parsed.info?.destination === "string" &&
        JITO_TIP_ACCOUNTS.has(ix.parsed.info.destination) &&
        typeof ix.parsed.info?.lamports === "number" &&
        ix.parsed.info.lamports > 0
      ) {
        jitoTipLamports += ix.parsed.info.lamports;
      }
    }
  }

  let usesComputeBudgetIx = false;
  let usesToken2022 = accountKeys.some(
    (k) => k?.pubkey === TOKEN_2022_PROGRAM_ID
  );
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
    blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
    feePayer,
    walletInTx,
    coSigners,
    totalFeeLamports,
    baseFeeLamports,
    priorityFeeLamports,
    computeUnitsConsumed,
    effectiveMicroLamportsPerCu,
    jitoTipLamports,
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
    return {
      txHash,
      blockTime: null,
      feePayer: null,
      walletInTx: false,
      coSigners: [],
      totalFeeLamports: null,
      baseFeeLamports: 5_000,
      priorityFeeLamports: null,
      computeUnitsConsumed: null,
      effectiveMicroLamportsPerCu: null,
      jitoTipLamports: 0,
      usesJitoTip: false,
      usesComputeBudgetIx: false,
      usesToken2022: false,
      dexPrograms: [],
      rpcErrored: false,
      errorReason: "Invalid transaction signature or wallet address",
    };
  }

  let rpcUrl: string;
  try {
    rpcUrl = validateSolanaRpcUrl(
      process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC
    );
  } catch {
    return {
      txHash,
      blockTime: null,
      feePayer: null,
      walletInTx: false,
      coSigners: [],
      totalFeeLamports: null,
      baseFeeLamports: 5_000,
      priorityFeeLamports: null,
      computeUnitsConsumed: null,
      effectiveMicroLamportsPerCu: null,
      jitoTipLamports: 0,
      usesJitoTip: false,
      usesComputeBudgetIx: false,
      usesToken2022: false,
      dexPrograms: [],
      rpcErrored: true,
      errorReason: "Invalid SOLANA_RPC_URL configuration",
    };
  }

  const execRpc = async (timeoutMs: number) =>
    fetch(rpcUrl, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [
          txHash.trim(),
          {
            encoding: "jsonParsed",
            maxSupportedTransactionVersion: 1,
            commitment: "confirmed",
          },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

  const remainingMs =
    deadlineMs !== undefined ? deadlineMs - Date.now() : 4_000;
  if (remainingMs < 500) {
    return {
      txHash,
      blockTime: null,
      feePayer: null,
      walletInTx: false,
      coSigners: [],
      totalFeeLamports: null,
      baseFeeLamports: 5_000,
      priorityFeeLamports: null,
      computeUnitsConsumed: null,
      effectiveMicroLamportsPerCu: null,
      jitoTipLamports: 0,
      usesJitoTip: false,
      usesComputeBudgetIx: false,
      usesToken2022: false,
      dexPrograms: [],
      rpcErrored: true,
      errorReason: "Request latency budget exceeded",
    };
  }

  try {
    let res = await execRpc(Math.min(4_000, remainingMs));
    if (res.status === 429) {
      const afterDelayRemaining =
        deadlineMs !== undefined ? deadlineMs - Date.now() : 4_000;
      if (afterDelayRemaining >= 2_500) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        res = await execRpc(
          Math.min(3_500, deadlineMs ? deadlineMs - Date.now() : 3_500)
        );
      }
    }

    if (!res.ok) {
      return {
        txHash,
        blockTime: null,
        feePayer: null,
        walletInTx: false,
        coSigners: [],
        totalFeeLamports: null,
        baseFeeLamports: 5_000,
        priorityFeeLamports: null,
        computeUnitsConsumed: null,
        effectiveMicroLamportsPerCu: null,
        jitoTipLamports: 0,
        usesJitoTip: false,
        usesComputeBudgetIx: false,
        usesToken2022: false,
        dexPrograms: [],
        rpcErrored: true,
        errorReason:
          res.status === 429
            ? "RPC rate-limited (429)"
            : `RPC HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as {
      error?: { code?: number; message?: string } | unknown;
      result?: RawTransactionShape | null;
    };

    if (!json || typeof json !== "object" || json.error || !("result" in json)) {
      const errObj =
        json && typeof json.error === "object" && json.error
          ? (json.error as { code?: number; message?: string })
          : null;
      return {
        txHash,
        blockTime: null,
        feePayer: null,
        walletInTx: false,
        coSigners: [],
        totalFeeLamports: null,
        baseFeeLamports: 5_000,
        priorityFeeLamports: null,
        computeUnitsConsumed: null,
        effectiveMicroLamportsPerCu: null,
        jitoTipLamports: 0,
        usesJitoTip: false,
        usesComputeBudgetIx: false,
        usesToken2022: false,
        dexPrograms: [],
        rpcErrored: true,
        errorReason:
          typeof errObj?.message === "string"
            ? errObj.message.slice(0, 120)
            : "Solana RPC error response",
      };
    }

    return parseSolanaExecutionFromTx(txHash, walletAddress, json.result ?? null);
  } catch (err) {
    return {
      txHash,
      blockTime: null,
      feePayer: null,
      walletInTx: false,
      coSigners: [],
      totalFeeLamports: null,
      baseFeeLamports: 5_000,
      priorityFeeLamports: null,
      computeUnitsConsumed: null,
      effectiveMicroLamportsPerCu: null,
      jitoTipLamports: 0,
      usesJitoTip: false,
      usesComputeBudgetIx: false,
      usesToken2022: false,
      dexPrograms: [],
      rpcErrored: true,
      errorReason:
        err instanceof Error && err.name === "TimeoutError"
          ? "Solana RPC request timed out"
          : "Solana RPC connection error",
    };
  }
}

function lamportsToSol(lamports: number): number {
  return Math.round((lamports / 1_000_000_000) * 1_000_000) / 1_000_000;
}

export function summarizeSolanaExecutionFingerprint(
  rows: SolanaTxExecutionRow[]
): SolanaExecutionSummary {
  const validRows = rows.filter((r) => !r.rpcErrored && !r.errorReason);
  const erroredCount = rows.length - validRows.length;

  const jitoRows = validRows.filter((r) => r.usesJitoTip && r.jitoTipLamports > 0);
  const avgJitoTipSol =
    jitoRows.length > 0
      ? lamportsToSol(
          jitoRows.reduce((s, r) => s + r.jitoTipLamports, 0) / jitoRows.length
        )
      : null;
  const maxJitoTipSol =
    jitoRows.length > 0
      ? lamportsToSol(Math.max(...jitoRows.map((r) => r.jitoTipLamports)))
      : null;

  const priorityVals = validRows
    .map((r) => r.priorityFeeLamports)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const avgPriorityFeeSol =
    priorityVals.length > 0
      ? lamportsToSol(
          priorityVals.reduce((s, v) => s + v, 0) / priorityVals.length
        )
      : null;
  const maxPriorityFeeSol =
    priorityVals.length > 0 ? lamportsToSol(Math.max(...priorityVals)) : null;

  const totalFeeVals = validRows
    .map((r) => r.totalFeeLamports)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const avgTotalFeeSol =
    totalFeeVals.length > 0
      ? lamportsToSol(
          totalFeeVals.reduce((s, v) => s + v, 0) / totalFeeVals.length
        )
      : null;

  const cuPriceVals = validRows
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

  const dexSet = new Set<string>();
  const dexPrograms: string[] = [];
  const coSignerSet = new Set<string>();
  const coSigners: string[] = [];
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
  }

  let copyCompetitionTier: SolanaExecutionSummary["copyCompetitionTier"] =
    "unknown";
  if (validRows.length > 0) {
    if (jitoRows.length > 0) {
      copyCompetitionTier = "jito_priority";
    } else if (
      (maxPriorityFeeSol !== null && maxPriorityFeeSol >= 0.001) ||
      (medianMicroLamportsPerCu !== null && medianMicroLamportsPerCu >= 250_000)
    ) {
      copyCompetitionTier = "elevated_fee";
    } else {
      copyCompetitionTier = "standard_retail";
    }
  }

  let recommendation =
    "Solana RPC transaction data was unavailable for these signatures.";
  if (copyCompetitionTier === "jito_priority") {
    recommendation = `Detected Jito MEV tips (${jitoRows.length}/${validRows.length} txs, avg ${avgJitoTipSol} SOL) plus ${avgPriorityFeeSol ?? 0} SOL priority fee. Standard RPC polling without Jito/fast priority lags behind target slot inclusion.`;
  } else if (copyCompetitionTier === "elevated_fee") {
    recommendation = `Target uses elevated Solana priority fees (avg ${avgPriorityFeeSol ?? 0} SOL, max ${maxPriorityFeeSol ?? 0} SOL). Match >= ${maxPriorityFeeSol ?? 0.001} SOL priority fee in copy settings to reduce slot drift.`;
  } else if (copyCompetitionTier === "standard_retail") {
    recommendation = `No Jito tips observed across ${validRows.length} sampled tx(s); average priority fee is ${avgPriorityFeeSol ?? 0} SOL (${medianMicroLamportsPerCu !== null ? `${medianMicroLamportsPerCu.toLocaleString("en-US")} uLamports/CU` : "standard compute"}). Standard retail copy fees can compete on slot pace.`;
  }

  return {
    inspectedCount: validRows.length,
    erroredCount,
    jitoTxCount: jitoRows.length,
    avgJitoTipSol,
    maxJitoTipSol,
    avgPriorityFeeSol,
    maxPriorityFeeSol,
    avgTotalFeeSol,
    medianMicroLamportsPerCu,
    dexPrograms,
    coSigners,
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
