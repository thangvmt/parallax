"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  LogOut,
  Scale,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { isBase58String } from "@/lib/forensics";
import {
  type DetectedSolanaWallet,
  discoverSolanaWallets,
  formatWalletConnectError,
} from "@/lib/wallet-connect";

const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/i;

interface WalletConnectButtonProps {
  connectedAddress: string | null;
  connectedWalletName: string | null;
  theme?: "light" | "dark";
  onConnect: (
    address: string,
    walletName: string,
    wallet?: DetectedSolanaWallet
  ) => void;
  onDisconnect: () => void;
  onAuditMyWallet: (address: string) => void;
  onCompareMyWallet: (address: string) => void;
}

function shortAddr(addr: string): string {
  if (addr.length <= 10) return addr;
  return `${addr.slice(0, 4)}...${addr.slice(-4)}`;
}

export function WalletConnectButton({
  connectedAddress,
  connectedWalletName,
  theme = "light",
  onConnect,
  onDisconnect,
  onAuditMyWallet,
  onCompareMyWallet,
}: WalletConnectButtonProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [wallets, setWallets] = useState<DetectedSolanaWallet[]>([]);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [manualAddress, setManualAddress] = useState("");
  const [connectError, setConnectError] = useState<string | null>(null);
  const connectAttemptRef = useRef(0);
  const modalOpenRef = useRef(false);

  const openModal = useCallback(() => {
    setConnectError(null);
    modalOpenRef.current = true;
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    connectAttemptRef.current += 1;
    modalOpenRef.current = false;
    setConnectingId(null);
    setModalOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      connectAttemptRef.current += 1;
      modalOpenRef.current = false;
    };
  }, []);

  useEffect(() => {
    return discoverSolanaWallets((list) => {
      setWallets(list);
    });
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeModal();
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [modalOpen, closeModal]);

  async function handleSelectWallet(wallet: DetectedSolanaWallet) {
    setConnectError(null);
    const attemptId = ++connectAttemptRef.current;
    setConnectingId(wallet.id);
    try {
      const addr = await wallet.connect();
      if (attemptId !== connectAttemptRef.current || !modalOpenRef.current) {
        return;
      }
      onConnect(addr, wallet.name, wallet);
      closeModal();
      onAuditMyWallet(addr);
    } catch (err) {
      if (attemptId !== connectAttemptRef.current) {
        return;
      }
      setConnectError(formatWalletConnectError(wallet.name, err));
    } finally {
      if (attemptId === connectAttemptRef.current) {
        setConnectingId(null);
      }
    }
  }

  function handleManualLink(e: React.FormEvent) {
    e.preventDefault();
    setConnectError(null);
    const trimmed = manualAddress.trim();
    if (!trimmed) return;
    if (EVM_ADDRESS_RE.test(trimmed)) {
      setConnectError(
        "EVM (0x) addresses are not supported. Paste a Solana Base58 wallet address."
      );
      return;
    }
    if (!isBase58String(trimmed, 32, 44)) {
      setConnectError("Please enter a valid Solana Base58 wallet address.");
      return;
    }
    onConnect(trimmed, "Linked Address (Read-Only)");
    setManualAddress("");
    closeModal();
    onAuditMyWallet(trimmed);
  }

  const isDark = theme === "dark";

  return (
    <>
      {connectedAddress ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAuditMyWallet(connectedAddress)}
            title={`Connected read-only via ${connectedWalletName ?? "Solana Wallet"}`}
            className={
              isDark
                ? "inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-400/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/25 transition"
                : "inline-flex items-center gap-1.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#065F46] hover:bg-[#D1FAE5] transition"
            }
          >
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            <span className="font-mono">{shortAddr(connectedAddress)}</span>
            <span
              className={
                isDark
                  ? "hidden sm:inline text-xs font-medium text-emerald-300"
                  : "hidden sm:inline text-xs font-medium text-[#059669]"
              }
            >
              · My Wallet
            </span>
          </button>
          <button
            type="button"
            onClick={() => onCompareMyWallet(connectedAddress)}
            title="Compare your wallet head-to-head against $STONK benchmarks"
            className={
              isDark
                ? "hidden md:inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4F5BFF] transition"
                : "hidden md:inline-flex items-center gap-1 rounded-lg border border-[#D5D9E6] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition"
            }
          >
            <Scale className="h-3.5 w-3.5" />
            Compare Me
          </button>
          <button
            type="button"
            onClick={onDisconnect}
            title="Disconnect wallet"
            aria-label="Disconnect wallet"
            className={
              isDark
                ? "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-slate-300 hover:border-rose-400/40 hover:text-rose-300 transition"
                : "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D5D9E6] bg-white text-[#5C647D] hover:border-rose-300 hover:text-[#BE123C] transition"
            }
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={openModal}
          className={
            isDark
              ? "inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:border-[#4F5BFF] hover:bg-[#4F5BFF] transition whitespace-nowrap"
              : "inline-flex items-center gap-1.5 rounded-lg border border-[#D5D9E6] bg-white px-3 py-1.5 text-xs font-semibold text-[#111526] hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition whitespace-nowrap"
          }
        >
          <Wallet className={isDark ? "h-3.5 w-3.5 text-emerald-300 shrink-0" : "h-3.5 w-3.5 text-[#4F5BFF] shrink-0"} />
          <span>Connect<span className="hidden sm:inline"> Wallet</span></span>
        </button>
      )}

      {modalOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#111526]/40 p-4 backdrop-blur-xs overflow-y-auto"
              role="dialog"
              aria-modal="true"
              aria-labelledby="wallet-connect-title"
              onClick={closeModal}
            >
              <div
                className="w-full max-w-md rounded-2xl border border-[#E4E7F0] bg-white p-6 shadow-xl space-y-4 my-auto text-[#111526]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2
                      id="wallet-connect-title"
                      className="text-lg font-bold text-[#111526]"
                    >
                      Check Your Solana Wallet
                    </h2>
                    <p className="text-xs text-[#5C647D] mt-0.5">
                      Instant Copyability &amp; Delay Drag self-check for your own address.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeModal}
                    aria-label="Close wallet connect modal"
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-1.5 text-[#5C647D] hover:bg-[#F1F3F8] hover:text-[#111526]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs text-[#065F46] flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#059669] mt-0.5" />
                  <span>
                    <strong>Read-Only Connection:</strong> Reads your public Solana
                    address only. Never requests signatures, approvals, or
                    transactions.
                  </span>
                </div>

                {wallets.length > 0 ? (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#5C647D]">
                      Detected Browser Wallets ({wallets.length})
                    </div>
                    {wallets.map((w) => {
                      const busy = connectingId === w.id;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          disabled={Boolean(connectingId)}
                          onClick={() => void handleSelectWallet(w)}
                          className="w-full flex items-center justify-between gap-3 rounded-xl border border-[#E4E7F0] bg-[#F8F9FB] px-4 py-3 text-left hover:border-[#4F5BFF] hover:bg-[#EEF0FF] disabled:opacity-60 transition"
                        >
                          <div className="flex items-center gap-3">
                            {w.iconDataUrl ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={w.iconDataUrl}
                                alt={w.name}
                                className="h-7 w-7 rounded-lg border border-[#E4E7F0] bg-white object-contain"
                              />
                            ) : (
                              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EEF0FF] text-[#4F5BFF]">
                                <Wallet className="h-4 w-4" />
                              </div>
                            )}
                            <div>
                              <div className="text-sm font-bold text-[#111526]">
                                {w.name}
                              </div>
                              <div className="text-xs text-[#5C647D]">
                                Read public address (no signature)
                              </div>
                            </div>
                          </div>
                          {busy ? (
                            <Loader2 className="h-4 w-4 animate-spin text-[#4F5BFF]" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-[#D5D9E6]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : typeof window !== "undefined" &&
                  (window.innerWidth < 768 ||
                    (typeof navigator !== "undefined" &&
                      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent))) ? (
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-[#5C647D]">
                      Open in Mobile Wallet App
                    </div>
                    <a
                      href={`https://phantom.app/ul/browse/${encodeURIComponent(window.location.href)}?ref=${encodeURIComponent(window.location.origin)}`}
                      className="w-full min-h-[48px] flex items-center justify-between gap-3 rounded-xl border border-[#E4E7F0] bg-[#F8F9FB] px-4 py-3 text-left hover:border-[#4F5BFF] hover:bg-[#EEF0FF] transition"
                    >
                      <div>
                        <div className="text-sm font-bold text-[#111526]">
                          Open in Phantom App
                        </div>
                        <div className="text-xs text-[#5C647D]">
                          Opens Parallax inside Phantom browser (read-only)
                        </div>
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0 text-[#4F5BFF]" />
                    </a>
                    <a
                      href={`https://solflare.com/ul/v1/browse/${encodeURIComponent(window.location.href)}?ref=${encodeURIComponent(window.location.origin)}`}
                      className="w-full min-h-[48px] flex items-center justify-between gap-3 rounded-xl border border-[#E4E7F0] bg-[#F8F9FB] px-4 py-3 text-left hover:border-[#4F5BFF] hover:bg-[#EEF0FF] transition"
                    >
                      <div>
                        <div className="text-sm font-bold text-[#111526]">
                          Open in Solflare App
                        </div>
                        <div className="text-xs text-[#5C647D]">
                          Opens Parallax inside Solflare browser (read-only)
                        </div>
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0 text-[#4F5BFF]" />
                    </a>
                    <p className="rounded-xl border border-[#E4E7F0] bg-[#F8F9FB] px-3.5 py-2.5 text-xs text-[#5C647D]">
                      Using Backpack or another mobile wallet? Open parallax.tatthang.io inside its built-in browser, or paste your public address below.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#E4E7F0] bg-[#F8F9FB] px-4 py-3 text-xs text-[#5C647D]">
                    No browser wallet extension detected (Phantom, Solflare, or
                    Backpack). You can still link any Solana public address read-only
                    below.
                  </div>
                )}

                <form
                  onSubmit={handleManualLink}
                  className="border-t border-[#E4E7F0] pt-3.5 space-y-2"
                >
                  <label
                    htmlFor="manual-readonly-wallet"
                    className="block text-xs font-semibold text-[#474F66]"
                  >
                    Or paste a public Solana address (Read-Only)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="manual-readonly-wallet"
                      type="text"
                      value={manualAddress}
                      onChange={(e) => {
                        setManualAddress(e.target.value);
                        setConnectError(null);
                      }}
                      placeholder="Paste Solana public key..."
                      className="min-w-0 flex-1 rounded-lg border border-[#D5D9E6] bg-[#F8F9FB] px-3 py-2 font-mono text-base sm:text-xs text-[#111526] placeholder:text-[#5C647D]/70 focus:border-[#4F5BFF] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!manualAddress.trim()}
                      className="shrink-0 rounded-lg bg-[#4F5BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3E4AE8] disabled:opacity-50 transition"
                    >
                      Link &amp; Audit
                    </button>
                  </div>
                </form>

                {connectError ? (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-[#BE123C]">
                    {connectError}
                  </p>
                ) : null}
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
