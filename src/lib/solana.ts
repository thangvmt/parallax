import { PublicKey } from "@solana/web3.js";

const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";
const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";
const ATA_PROGRAM_ID = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
);
const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_PROGRAMS = new Set([
  TOKEN_PROGRAM_ID,
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
]);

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
