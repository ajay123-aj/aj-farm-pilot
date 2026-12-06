"use client";

import { useSyncExternalStore } from "react";
import { fmtStamp } from "@/lib/time-format";

/**
 * 12-hour (2:05 PM) or 24-hour (14:05) clock for every time on the dashboard. Saved in this browser
 * (localStorage), like the theme; picked in the account menu. The server render uses 24h and the
 * browser switches right after loading (useSyncExternalStore), so there is no hydration mismatch.
 */
export type ClockPref = "24h" | "12h";
const KEY = "ajf-clock";
const EVENT = "ajf-clock";

function readPref(): ClockPref {
  try {
    return localStorage.getItem(KEY) === "12h" ? "12h" : "24h";
  } catch {
    return "24h";
  }
}

export function setClockPref(p: ClockPref) {
  try {
    if (p === "24h") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, p);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);   // changed in another tab
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useClockPref(): ClockPref {
  return useSyncExternalStore(subscribe, readPref, () => "24h" as ClockPref);
}

/** true = show times as 12-hour with AM / PM. */
export const useHour12 = () => useClockPref() === "12h";

/** A farm-time stamp ("YYYY-MM-DD HH:MM:SS") in the chosen clock. Usable from server components too. */
export function Stamp({ value, date, seconds, fallback = "—" }: {
  value: string | null | undefined; date?: "full" | "short" | false; seconds?: boolean; fallback?: string;
}) {
  const h12 = useHour12();
  return <>{value ? fmtStamp(value, h12, { date, seconds }) : fallback}</>;
}

const OPTIONS: { key: ClockPref; label: string; sample: string }[] = [
  { key: "12h", label: "12-hour", sample: "2:05 PM" },
  { key: "24h", label: "24-hour", sample: "14:05" },
];

/** Two-way switch for the account menu. */
export function ClockSwitch({ className = "" }: { className?: string }) {
  const pref = useClockPref();
  return (
    <div role="radiogroup" aria-label="Time format" data-keep-open className={`grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-2 p-1 ${className}`}>
      {OPTIONS.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={pref === o.key}
          onClick={() => setClockPref(o.key)}
          className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition ${
            pref === o.key ? "bg-surface text-ink shadow-sm" : "text-mute hover:text-ink"}`}
        >
          {o.label} <span className="font-normal tabular-nums text-mute">{o.sample}</span>
        </button>
      ))}
    </div>
  );
}
