"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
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
                ? "inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-400/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-400/25 transition"
                : "inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition"
            }
          >
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="font-mono">{shortAddr(connectedAddress)}</span>
            <span
              className={
                isDark
                  ? "hidden sm:inline text-[10px] font-semibold text-emerald-300"
                  : "hidden sm:inline text-[10px] font-semibold text-emerald-700"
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
                ? "hidden md:inline-flex items-center gap-1 rounded-xl border border-indigo-400/35 bg-indigo-500/25 px-2.5 py-1.5 text-xs font-bold text-indigo-100 hover:bg-[#4F5BFF] hover:text-white transition"
                : "hidden md:inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-[#EEF0FF] px-2.5 py-1.5 text-xs font-bold text-[#4F5BFF] hover:bg-[#4F5BFF] hover:text-white transition"
            }
          >
            <Scale className="h-3 w-3" />
            Compare Me
          </button>
          <button
            type="button"
            onClick={onDisconnect}
            title="Disconnect wallet"
            aria-label="Disconnect wallet"
            className={
              isDark
                ? "inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-slate-300 hover:border-rose-400/40 hover:text-rose-300 transition"
                : "inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:text-rose-600 transition"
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
              ? "inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold text-white shadow-xs hover:border-[#4F5BFF] hover:bg-[#4F5BFF] transition whitespace-nowrap"
              : "inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold text-[#181C2E] shadow-xs hover:border-[#4F5BFF] hover:text-[#4F5BFF] transition whitespace-nowrap"
          }
        >
          <Wallet className={isDark ? "h-3.5 w-3.5 text-emerald-300 shrink-0" : "h-3.5 w-3.5 text-[#4F5BFF] shrink-0"} />
          <span>Connect<span className="hidden sm:inline"> Wallet</span></span>
          <span
            className={
              isDark
                ? "inline-flex rounded-full border border-emerald-400/25 bg-emerald-400/15 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase text-emerald-300"
                : "inline-flex rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase text-slate-500"
            }
          >
            Read-Only
          </span>
        </button>
      )}

      {modalOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs overflow-y-auto"
              role="dialog"
              aria-modal="true"
              aria-labelledby="wallet-connect-title"
              onClick={closeModal}
            >
              <div
                className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 my-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2
                      id="wallet-connect-title"
                      className="text-lg font-extrabold text-[#181C2E]"
                    >
                      Check Your Solana Wallet
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Instant Copyability &amp; Delay Drag self-check for your own address.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeModal}
                    aria-label="Close wallet connect modal"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-[#F2FCF6] px-4 py-3 text-xs text-emerald-900 flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
                  <span>
                    <strong>Read-Only Connection:</strong> Reads your public Solana
                    address only. Never requests signatures, approvals, or
                    transactions.
                  </span>
                </div>

                {wallets.length > 0 ? (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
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
                          className="w-full flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left hover:border-[#4F5BFF] hover:bg-[#EEF0FF]/50 disabled:opacity-60 transition"
                        >
                          <div className="flex items-center gap-3">
                            {w.iconDataUrl ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={w.iconDataUrl}
                                alt={w.name}
                                className="h-7 w-7 rounded-lg border border-slate-200 bg-white object-contain"
                              />
                            ) : (
                              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EEF0FF] text-[#4F5BFF]">
                                <Wallet className="h-4 w-4" />
                              </div>
                            )}
                            <div>
                              <div className="text-sm font-extrabold text-[#181C2E]">
                                {w.name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Read public address (no signature)
                              </div>
                            </div>
                          </div>
                          {busy ? (
                            <Loader2 className="h-4 w-4 animate-spin text-[#4F5BFF]" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-slate-300" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                    No browser wallet extension detected (Phantom, Solflare, or
                    Backpack). You can still link any Solana public address read-only
                    below.
                  </div>
                )}

                <form
                  onSubmit={handleManualLink}
                  className="border-t border-slate-100 pt-3.5 space-y-2"
                >
                  <label
                    htmlFor="manual-readonly-wallet"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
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
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-[#181C2E] placeholder:text-slate-400 focus:border-[#4F5BFF] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!manualAddress.trim()}
                      className="rounded-xl bg-[#4F5BFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#3E4AE8] disabled:opacity-50 transition"
                    >
                      Link &amp; Audit
                    </button>
                  </div>
                </form>

                {connectError ? (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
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
