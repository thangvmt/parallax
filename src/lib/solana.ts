import { PublicKey } from "@solana/web3.js";

const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";
const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";
const TOKEN_PROGRAMS = new Set([
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
]);

export interface SolanaAccountInspection {
  kind: "mint" | "wallet" | "unknown";
  mintAuthorityPresent?: boolean;
  freezeAuthorityPresent?: boolean;
  rpcErrored: boolean;
}

export interface RelayerUnmaskResult {
  txHash: string;
  realSigner: string | null;
  feePayer: string | null;
  blockTime: number | null;
  rpcErrored: boolean;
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

    const info = json.result?.value;
    if (!info) {
      return { kind: "unknown", rpcErrored: false };
    }
    if (
      info.owner &&
      TOKEN_PROGRAMS.has(info.owner) &&
      info.data?.parsed?.type === "mint"
    ) {
      const parsedInfo = info.data.parsed.info;
      return {
        kind: "mint",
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
      feePayer: null,
      blockTime: null,
      rpcErrored: false,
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
      feePayer: null,
      blockTime: null,
      rpcErrored: true,
    };
  }

  const remainingMs =
    deadlineMs !== undefined ? deadlineMs - Date.now() : 4_000;
  if (remainingMs < 500) {
    return {
      txHash,
      realSigner: null,
      feePayer: null,
      blockTime: null,
      rpcErrored: true,
    };
  }
  const timeoutMs = Math.min(4_000, remainingMs);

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
          txHash.trim(),
          {
            encoding: "jsonParsed",
            maxSupportedTransactionVersion: 0,
            commitment: "confirmed",
          },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return {
        txHash,
        realSigner: null,
        feePayer: null,
        blockTime: null,
        rpcErrored: true,
      };
    }

    const json = (await res.json()) as {
      error?: unknown;
      result?: {
        blockTime?: number | null;
        transaction?: {
          message?: {
            accountKeys?: Array<{
              pubkey?: string;
              signer?: boolean;
            }>;
          };
        };
      } | null;
    };

    if (!json || typeof json !== "object" || json.error || !("result" in json)) {
      return {
        txHash,
        realSigner: null,
        feePayer: null,
        blockTime: null,
        rpcErrored: true,
      };
    }

    const tx = json.result;
    if (!tx) {
      return {
        txHash,
        realSigner: null,
        feePayer: null,
        blockTime: null,
        rpcErrored: false,
      };
    }

    const accountKeys = Array.isArray(tx.transaction?.message?.accountKeys)
      ? tx.transaction.message.accountKeys
      : [];
    const feePayer =
      typeof accountKeys[0]?.pubkey === "string" ? accountKeys[0].pubkey : null;
    const realSignerKey = accountKeys.find(
      (k) =>
        Boolean(k?.signer) &&
        typeof k?.pubkey === "string" &&
        k.pubkey !== relayerAddress &&
        isValidSolanaAddress(k.pubkey)
    );

    return {
      txHash,
      realSigner: realSignerKey?.pubkey ?? null,
      feePayer,
      blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
      rpcErrored: false,
    };
  } catch {
    return {
      txHash,
      realSigner: null,
      feePayer: null,
      blockTime: null,
      rpcErrored: true,
    };
  }
}

export async function getSolanaAccountKind(
  address: string
): Promise<"mint" | "wallet" | "unknown"> {
  const res = await inspectSolanaAccount(address);
  return res.kind;
}
