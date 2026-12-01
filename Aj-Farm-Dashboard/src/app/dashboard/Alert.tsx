"use client";

import { useEffect, useRef, type ReactNode } from "react";

export type AlertIcon = "warning" | "loading" | "success" | "error";

/**
 * SweetAlert-style popup: big animated icon, title, text, action buttons.
 * Built on <dialog> so focus stays inside and Esc closes it.
 */
export function AlertDialog({
  open, icon, title, children, actions, onDismiss, dismissable = true,
}: {
  open: boolean;
  icon: AlertIcon;
  title: string;
  children?: ReactNode;
  actions: ReactNode;
  onDismiss: () => void;
  dismissable?: boolean;  // false while something must not be interrupted
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="alert-title"
      onCancel={(e) => { e.preventDefault(); if (dismissable) onDismiss(); }}
      onClick={(e) => { if (e.target === ref.current && dismissable) onDismiss(); }}
      className="alert-pop m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/45 backdrop:backdrop-blur-[2px]"
    >
      <div className="flex flex-col items-center px-6 pt-8 pb-6 text-center sm:px-8">
        {/* key restarts the icon animation whenever the icon changes */}
        <BigIcon key={icon} kind={icon} />
        <h2 id="alert-title" className="mt-5 text-2xl font-semibold tracking-tight">{title}</h2>
        {children && <div className="mt-2 text-[15px] leading-relaxed text-mute">{children}</div>}
        <div className="mt-7 flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-center">{actions}</div>
      </div>
    </dialog>
  );
}

export function AlertButton({
  children, onClick, tone = "neutral", autoFocus, disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: "neutral" | "danger" | "primary";
  autoFocus?: boolean;
  disabled?: boolean;
}) {
  const cls =
    tone === "danger" ? "bg-bad text-white shadow-[0_8px_20px_-8px_var(--bad)] hover:brightness-110"
      : tone === "primary" ? "bg-brand text-brand-ink shadow-[0_8px_20px_-8px_var(--brand)] hover:brightness-110"
        : "border border-line bg-surface hover:bg-surface-2";
  return (
    <button
      onClick={onClick}
      autoFocus={autoFocus}
      disabled={disabled}
      className={`h-11 min-w-32 rounded-xl px-5 font-medium transition active:scale-[.97] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${cls}`}
    >
      {children}
    </button>
  );
}

function BigIcon({ kind }: { kind: AlertIcon }) {
  const color = kind === "warning" ? "var(--warn)" : kind === "success" ? "var(--ok)" : kind === "error" ? "var(--bad)" : "var(--brand)";
  return (
    <span className="alert-icon relative grid h-20 w-20 place-items-center" style={{ color }} aria-hidden>
      <span className="absolute inset-0 rounded-full opacity-15" style={{ background: color }} />
      <svg width="80" height="80" viewBox="0 0 80 80" fill="none" className="relative">
        {kind === "loading" ? (
          <>
            <circle cx="40" cy="40" r="36" stroke="currentColor" strokeOpacity=".2" strokeWidth="4" />
            <circle cx="40" cy="40" r="36" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray="60 200" className="alert-spin" />
          </>
        ) : (
          <circle cx="40" cy="40" r="36" stroke="currentColor" strokeWidth="4" className="alert-ring" pathLength={1} />
        )}
        {kind === "warning" && (
          <g className="alert-mark" stroke="currentColor" strokeWidth="6" strokeLinecap="round">
            <path d="M40 22v22" />
            <path d="M40 56v.5" />
          </g>
        )}
        {kind === "success" && (
          <path d="M25 41l10 10 20-22" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className="alert-draw" pathLength={1} />
        )}
        {kind === "error" && (
          <g stroke="currentColor" strokeWidth="6" strokeLinecap="round" className="alert-draw-x">
            <path d="M28 28l24 24" pathLength={1} />
            <path d="M52 28L28 52" pathLength={1} />
          </g>
        )}
        {kind === "loading" && (
          <path d="M51 33a13 13 0 1 0 2 10M53 26v8h-8" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
    </span>
  );
}
