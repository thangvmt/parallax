import { isBase58String } from "./forensics";

export interface DetectedSolanaWallet {
  id: string;
  name: string;
  iconDataUrl: string | null;
  connect: () => Promise<string>;
  disconnect: () => Promise<void>;
  subscribe?: (onChange: (address: string | null) => void) => () => void;
}

interface WalletStandardAccount {
  address?: string;
  chains?: readonly string[];
}

interface WalletStandardConnectFeature {
  connect: (input?: { silent?: boolean }) => Promise<{
    accounts: readonly WalletStandardAccount[];
  }>;
}

interface WalletStandardDisconnectFeature {
  disconnect: () => Promise<void>;
}

interface WalletStandardEventsFeature {
  on?: (
    event: "change",
    listener: (properties: { accounts?: readonly WalletStandardAccount[] }) => void
  ) => () => void;
}

interface WalletStandardWallet {
  name?: string;
  icon?: string;
  chains?: readonly string[];
  accounts?: readonly WalletStandardAccount[];
  features?: {
    "standard:connect"?: WalletStandardConnectFeature;
    "standard:disconnect"?: WalletStandardDisconnectFeature;
    "standard:events"?: WalletStandardEventsFeature;
  };
}

interface RegisterWalletApi {
  register: (...wallets: WalletStandardWallet[]) => () => void;
}

interface InjectedLegacyProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  publicKey?: { toBase58?: () => string; toString?: () => string } | null;
  connect?: () => Promise<{
    publicKey?: { toBase58?: () => string; toString?: () => string };
  }>;
  disconnect?: () => Promise<void>;
  on?: (event: string, cb: (arg?: unknown) => void) => void;
  off?: (event: string, cb: (arg?: unknown) => void) => void;
}

interface SolanaWindowGlobals {
  phantom?: { solana?: InjectedLegacyProvider };
  solflare?: InjectedLegacyProvider;
  backpack?: InjectedLegacyProvider & { solana?: InjectedLegacyProvider };
  solana?: InjectedLegacyProvider;
}

function getErrorCodeAndMessage(err: unknown): {
  code: unknown;
  message: string;
} {
  if (err && typeof err === "object") {
    const obj = err as { code?: unknown; message?: unknown };
    return {
      code: obj.code,
      message: typeof obj.message === "string" ? obj.message : "",
    };
  }
  return {
    code: undefined,
    message: err instanceof Error ? err.message : typeof err === "string" ? err : "",
  };
}

export function isUserRejectionError(err: unknown): boolean {
  const { code, message } = getErrorCodeAndMessage(err);
  if (code === 4001) return true;
  return /user rejected|rejected the request|rejected by user|cancelled|canceled|denied/i.test(
    message
  );
}

export function formatWalletConnectError(
  walletName: string,
  err: unknown
): string {
  if (isUserRejectionError(err)) {
    return `Connection request was rejected in ${walletName}.`;
  }
  const { message } = getErrorCodeAndMessage(err);
  const trimmed = message.trim();
  if (/unexpected error/i.test(trimmed)) {
    return `${walletName} returned "Unexpected error" — unlock ${walletName}, make sure Solana is enabled under Active Networks, disconnect any stale site session in Connected Apps, or refresh this tab (multi-wallet conflicts with Backpack/MetaMask can also trigger this). You can also paste your public Solana address below.`;
  }
  return trimmed || `Could not read public address from ${walletName}.`;
}

function sanitizeWalletIconUrl(rawIcon: unknown): string | null {
  if (typeof rawIcon !== "string") return null;
  const trimmed = rawIcon.trim();
  if (!trimmed.startsWith("data:image/")) {
    return null;
  }
  return trimmed.slice(0, 8192);
}

function normalizeSolanaAddress(raw: unknown): string | null {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return isBase58String(trimmed, 32, 44) ? trimmed : null;
  }
  if (raw && typeof raw === "object") {
    const obj = raw as { toBase58?: () => string; toString?: () => string };
    const candidate =
      typeof obj.toBase58 === "function"
        ? obj.toBase58()
        : typeof obj.toString === "function"
          ? obj.toString()
          : "";
    const trimmed = typeof candidate === "string" ? candidate.trim() : "";
    return isBase58String(trimmed, 32, 44) ? trimmed : null;
  }
  return null;
}

function isSolanaStandardWallet(wallet: WalletStandardWallet): boolean {
  if (!wallet || typeof wallet !== "object") return false;
  const chains = Array.isArray(wallet.chains) ? wallet.chains : [];
  const supportsSolana = chains.some(
    (c) => typeof c === "string" && c.startsWith("solana:")
  );
  const connectFeature = wallet.features?.["standard:connect"];
  return supportsSolana && typeof connectFeature?.connect === "function";
}

export function pickSolanaStandardAccount(
  accounts: readonly WalletStandardAccount[] | undefined
): string | null {
  if (!Array.isArray(accounts)) return null;
  const matched = accounts.find(
    (a) =>
      normalizeSolanaAddress(a?.address) !== null &&
      (!Array.isArray(a.chains) ||
        a.chains.length === 0 ||
        a.chains.some((c: unknown) => typeof c === "string" && c.startsWith("solana:")))
  );
  return normalizeSolanaAddress(matched?.address);
}

export function adaptStandardWallet(
  wallet: WalletStandardWallet,
  idx = 0,
  fallbackProvider?: InjectedLegacyProvider | null
): DetectedSolanaWallet | null {
  if (!isSolanaStandardWallet(wallet)) return null;
  const name =
    typeof wallet.name === "string" && wallet.name.trim()
      ? wallet.name.trim()
      : `Solana Wallet ${idx + 1}`;
  const connectFeature = wallet.features?.["standard:connect"];
  const disconnectFeature = wallet.features?.["standard:disconnect"];
  const eventsFeature = wallet.features?.["standard:events"];
  let usedFallback = false;

  const hasStandardEvents = typeof eventsFeature?.on === "function";
  const hasLegacyEvents = typeof fallbackProvider?.on === "function";

  return {
    id: `standard:${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    name,
    iconDataUrl: sanitizeWalletIconUrl(wallet.icon),
    connect: async () => {
      // Strictly read-only: only asks for publicKey via standard:connect, never requests any signatures
      try {
        const res = await connectFeature!.connect();
        const addr =
          pickSolanaStandardAccount(res?.accounts) ??
          pickSolanaStandardAccount(wallet.accounts);
        if (addr) {
          usedFallback = false;
          return addr;
        }
        throw new Error("Wallet did not return a valid public Solana address.");
      } catch (err) {
        if (isUserRejectionError(err)) {
          throw err;
        }
        if (fallbackProvider && typeof fallbackProvider.connect === "function") {
          try {
            const legacyRes = await fallbackProvider.connect();
            const legacyAddr = normalizeSolanaAddress(
              legacyRes?.publicKey ?? fallbackProvider.publicKey
            );
            if (legacyAddr) {
              usedFallback = true;
              return legacyAddr;
            }
          } catch (legacyErr) {
            if (isUserRejectionError(legacyErr)) {
              throw legacyErr;
            }
            const existingFallback = normalizeSolanaAddress(
              fallbackProvider.publicKey
            );
            if (existingFallback) {
              usedFallback = true;
              return existingFallback;
            }
          }
        }
        const existingStandard = pickSolanaStandardAccount(wallet.accounts);
        if (existingStandard) {
          usedFallback = false;
          return existingStandard;
        }
        throw err;
      }
    },
    disconnect: async () => {
      const ranFallback = usedFallback;
      usedFallback = false;
      if (ranFallback && typeof fallbackProvider?.disconnect === "function") {
        await fallbackProvider.disconnect();
      }
      if (typeof disconnectFeature?.disconnect === "function") {
        if (ranFallback) {
          await disconnectFeature.disconnect().catch(() => {});
        } else {
          await disconnectFeature.disconnect();
        }
      }
    },
    subscribe:
      hasStandardEvents || hasLegacyEvents
        ? (onChange) => {
            const cleanups: Array<() => void> = [];
            if (hasStandardEvents) {
              const unsubStd = eventsFeature!.on!("change", (props) => {
                if (
                  usedFallback ||
                  !props ||
                  !Object.prototype.hasOwnProperty.call(props, "accounts") ||
                  props.accounts === undefined
                ) {
                  return;
                }
                onChange(pickSolanaStandardAccount(props.accounts));
              });
              if (typeof unsubStd === "function") {
                cleanups.push(unsubStd);
              }
            }
            if (hasLegacyEvents && fallbackProvider) {
              const onAcctChange = (pk: unknown) => {
                if (!usedFallback) return;
                onChange(normalizeSolanaAddress(pk));
              };
              const onDisconnect = () => {
                if (!usedFallback) return;
                usedFallback = false;
                onChange(null);
              };
              fallbackProvider.on?.("accountChanged", onAcctChange);
              fallbackProvider.on?.("disconnect", onDisconnect);
              cleanups.push(() => {
                fallbackProvider.off?.("accountChanged", onAcctChange);
                fallbackProvider.off?.("disconnect", onDisconnect);
              });
            }
            return () => {
              for (const fn of cleanups) {
                fn();
              }
            };
          }
        : undefined,
  };
}

function adaptLegacyProvider(
  provider: InjectedLegacyProvider | undefined,
  id: string,
  name: string
): DetectedSolanaWallet | null {
  if (!provider || typeof provider.connect !== "function") return null;
  return {
    id: `legacy:${id}`,
    name,
    iconDataUrl: null,
    connect: async () => {
      // Strictly read-only publicKey lookup; never invokes any signing or approval method
      const res = await provider.connect!();
      const addr = normalizeSolanaAddress(
        res?.publicKey ?? provider.publicKey
      );
      if (!addr) {
        throw new Error(`${name} did not expose a valid Solana public address.`);
      }
      return addr;
    },
    disconnect: async () => {
      if (typeof provider.disconnect === "function") {
        await provider.disconnect();
      }
    },
    subscribe:
      typeof provider.on === "function"
        ? (onChange) => {
            const onAcctChange = (pk: unknown) => {
              onChange(normalizeSolanaAddress(pk));
            };
            const onDisconnect = () => {
              onChange(null);
            };
            provider.on?.("accountChanged", onAcctChange);
            provider.on?.("disconnect", onDisconnect);
            return () => {
              provider.off?.("accountChanged", onAcctChange);
              provider.off?.("disconnect", onDisconnect);
            };
          }
        : undefined,
  };
}

/**
 * Discovers installed Solana wallets via Wallet Standard plus common injected
 * providers for strictly read-only public address inspection.
 */
export function discoverSolanaWallets(
  onUpdate: (wallets: DetectedSolanaWallet[]) => void
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const byKey = new Map<string, DetectedSolanaWallet>();
  const standardWallets: WalletStandardWallet[] = [];

  const resolveNamedLegacyProvider = (
    walletName: string,
    globals: SolanaWindowGlobals
  ): InjectedLegacyProvider | undefined => {
    const key = walletName.trim().toLowerCase();
    if (key === "phantom") return globals.phantom?.solana;
    if (key === "solflare") return globals.solflare;
    if (key === "backpack") return globals.backpack?.solana ?? globals.backpack;
    return undefined;
  };

  const emit = () => {
    byKey.clear();
    const g = window as unknown as SolanaWindowGlobals;
    standardWallets.forEach((w, idx) => {
      const rawName = typeof w?.name === "string" ? w.name : "";
      const fallbackProvider = resolveNamedLegacyProvider(rawName, g);
      const adapted = adaptStandardWallet(w, idx, fallbackProvider);
      if (adapted) {
        const key = adapted.name.toLowerCase();
        if (!byKey.has(key)) {
          byKey.set(key, adapted);
        }
      }
    });

    const legacyCandidates: Array<[InjectedLegacyProvider | undefined, string, string]> = [
      [g.phantom?.solana, "phantom", "Phantom"],
      [g.solflare, "solflare", "Solflare"],
      [g.backpack?.solana ?? g.backpack, "backpack", "Backpack"],
      [
        g.solana,
        "solana-injected",
        g.solana?.isPhantom
          ? "Phantom"
          : g.solana?.isSolflare
            ? "Solflare"
            : g.solana?.isBackpack
              ? "Backpack"
              : "Browser Solana Wallet",
      ],
    ];
    for (const [provider, id, name] of legacyCandidates) {
      const key = name.toLowerCase();
      if (!byKey.has(key)) {
        const adapted = adaptLegacyProvider(provider, id, name);
        if (adapted) {
          byKey.set(key, adapted);
        }
      }
    }

    onUpdate(Array.from(byKey.values()));
  };

  const registerWallets = (...wallets: WalletStandardWallet[]) => {
    for (const w of wallets) {
      if (w && !standardWallets.includes(w)) {
        standardWallets.push(w);
      }
    }
    emit();
    return () => {
      for (const w of wallets) {
        const idx = standardWallets.indexOf(w);
        if (idx >= 0) standardWallets.splice(idx, 1);
      }
      emit();
    };
  };

  const onRegisterEvent = (event: Event) => {
    const custom = event as CustomEvent<(api: RegisterWalletApi) => void>;
    if (typeof custom.detail === "function") {
      try {
        custom.detail({ register: registerWallets });
      } catch {
        // Ignore malformed third-party wallet registration callback
      }
    }
  };

  window.addEventListener("wallet-standard:register-wallet", onRegisterEvent);
  try {
    window.dispatchEvent(
      new CustomEvent<RegisterWalletApi>("wallet-standard:app-ready", {
        detail: { register: registerWallets },
      })
    );
  } catch {
    // Ignore environments blocking custom window events
  }

  emit();

  return () => {
    window.removeEventListener(
      "wallet-standard:register-wallet",
      onRegisterEvent
    );
  };
}
