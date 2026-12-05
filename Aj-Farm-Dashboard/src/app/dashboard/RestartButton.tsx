"use client";

import { useEffect, useRef, useState } from "react";
import { AlertButton, AlertDialog } from "./Alert";
import { useBoardApi } from "./board-context";

const RESTART_TIMEOUT_MS = 90_000;  // boot + WiFi scan/join + MQTT connect, with margin

type Phase =
  | { kind: "idle" }
  | { kind: "confirm" }
  | { kind: "sending" }
  | { kind: "waiting"; prevUptime: number; prevInfoAt: number | null }
  | { kind: "error"; message: string };

/**
 * Reboots the ESP32. Asks first in a popup, then shows progress there until the board is back.
 * The restart counts as done once the board reports again with its uptime reset.
 */
export function RestartButton({
  name, uptimeSec, infoAt, online, onUnauthorized, className = "",
}: {
  /** Board name for the popup. */
  name?: string | null;
  /** From the board's last report; the restart is done when it reports again with a lower one. */
  uptimeSec: number | null | undefined;
  infoAt: number | null;
  online: boolean;
  onUnauthorized: () => void;
  className?: string;
}) {
  const api = useBoardApi();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const later = (ms: number, next: Phase | ((p: Phase) => Phase)) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setPhase(next), ms);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // The board is back once it reports again with its uptime reset
  const cameBack =
    phase.kind === "waiting" && online && uptimeSec != null &&
    infoAt !== phase.prevInfoAt && uptimeSec < phase.prevUptime;

  useEffect(() => {
    if (cameBack) later(6_000, { kind: "idle" });  // replaces the 90 s timeout
  }, [cameBack]);

  async function restart() {
    setPhase({ kind: "sending" });
    try {
      const res = await fetch(api("/device"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restart" }),
      });
      if (res.status === 401) {
        setPhase({ kind: "idle" });
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(error || `Request failed (${res.status})`);
      }
      setPhase({ kind: "waiting", prevUptime: uptimeSec ?? Infinity, prevInfoAt: infoAt });
      later(RESTART_TIMEOUT_MS, (p) =>
        p.kind === "waiting"
          ? { kind: "error", message: "The board has not come back after 90 s. Check its power and WiFi." }
          : p,
      );
    } catch (e) {
      setPhase({ kind: "error", message: (e as Error).message });
    }
  }

  const busy = phase.kind === "sending" || (phase.kind === "waiting" && !cameBack);
  const [show, setShow] = useState(false);   // popup visible (can be hidden while waiting)
  const open = phase.kind === "confirm" || phase.kind === "error" || (show && phase.kind !== "idle");
  const close = () => {
    if (timer.current && !busy) clearTimeout(timer.current);
    setShow(false);
    if (!busy) setPhase({ kind: "idle" });
  };

  const boardName = name || "the board";
  const alert =
    phase.kind === "confirm" ? {
      icon: "warning" as const,
      title: "Restart the board?",
      text: <><b className="text-ink">{boardName}</b> will reboot and go offline for about 10–30 seconds. Slots keep their saved mode and schedules.</>,
      actions: (
        <>
          <AlertButton onClick={close} autoFocus>Cancel</AlertButton>
          <AlertButton tone="danger" onClick={() => { setShow(true); restart(); }}>Yes, restart</AlertButton>
        </>
      ),
    }
    : phase.kind === "sending" ? {
      icon: "loading" as const,
      title: "Sending restart…",
      text: "Asking the board to reboot.",
      actions: null,
    }
    : phase.kind === "waiting" && !cameBack ? {
      icon: "loading" as const,
      title: "Restarting…",
      text: online
        ? "Restart sent. Waiting for the board to go down and come back."
        : "The board is rebooting. Waiting for it to reconnect to WiFi and MQTT…",
      actions: <AlertButton onClick={() => setShow(false)}>Hide</AlertButton>,
    }
    : cameBack ? {
      icon: "success" as const,
      title: "Back online!",
      text: "The board restarted and is reporting again.",
      actions: <AlertButton tone="primary" onClick={close} autoFocus>OK</AlertButton>,
    }
    : phase.kind === "error" ? {
      icon: "error" as const,
      title: "Restart failed",
      text: phase.message,
      actions: (
        <>
          <AlertButton onClick={close}>Close</AlertButton>
          <AlertButton tone="danger" onClick={() => restart()} disabled={!online}>Try again</AlertButton>
        </>
      ),
    }
    : null;

  return (
    <>
      <button
        onClick={() => { if (busy) setShow(true); else { if (timer.current) clearTimeout(timer.current); setPhase({ kind: "confirm" }); } }}
        disabled={!online && !busy}
        title={online ? "Reboot the ESP32 board" : "The board is offline"}
        className={`flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      >
        <RestartIcon spin={busy} />
        {phase.kind === "sending" ? "Sending…" : busy ? "Restarting…" : "Restart board"}
      </button>

      {alert && (
        <AlertDialog
          open={open}
          icon={alert.icon}
          title={alert.title}
          actions={alert.actions}
          onDismiss={close}
          dismissable={phase.kind !== "sending"}
        >
          {alert.text}
        </AlertDialog>
      )}
    </>
  );
}

function RestartIcon({ spin }: { spin: boolean }) {
  return (
    <svg
      width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden
      className={spin ? "animate-spin" : undefined}
    >
      <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" />
    </svg>
  );
}
