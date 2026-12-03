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
  address: string
): Promise<SolanaAccountInspection> {
  if (!isValidSolanaAddress(address)) {
    return { kind: "unknown", rpcErrored: false };
  }

  const rpcUrl = process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC;
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [address, { encoding: "jsonParsed" }],
      }),
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) {
      return { kind: "unknown", rpcErrored: true };
    }
    const json = (await res.json()) as {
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
    const info = json?.result?.value;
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

export async function getSolanaAccountKind(
  address: string
): Promise<"mint" | "wallet" | "unknown"> {
  const res = await inspectSolanaAccount(address);
  return res.kind;
}
