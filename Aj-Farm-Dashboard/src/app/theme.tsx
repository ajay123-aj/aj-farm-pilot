"use client";

import { useSyncExternalStore } from "react";

/**
 * Light / dark / auto (follow the phone or computer). Saved in this browser (localStorage) and put on
 * <html data-theme="...">; globals.css picks the colours from it. THEME_SCRIPT (in layout.tsx) applies it
 * before the first paint, so a dark page never flashes white.
 */
export type ThemePref = "auto" | "light" | "dark";
const KEY = "ajf-theme";
const EVENT = "ajf-theme";

export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

function readPref(): ThemePref {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : "auto";
  } catch {
    return "auto";
  }
}

export function setTheme(p: ThemePref) {
  try {
    if (p === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, p);
  } catch {}
  const root = document.documentElement;
  if (p === "auto") delete root.dataset.theme;
  else root.dataset.theme = p;
  window.dispatchEvent(new Event(EVENT));
}

const dark = () => window.matchMedia("(prefers-color-scheme: dark)");

function subscribe(cb: () => void) {
  const mq = dark();
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);   // changed in another tab
  mq.addEventListener("change", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
    mq.removeEventListener("change", cb);
  };
}

/** [saved choice, what is showing now]. The server render assumes auto/light. */
export function useTheme(): [ThemePref, "light" | "dark"] {
  const pref = useSyncExternalStore(subscribe, readPref, () => "auto" as ThemePref);
  const shown = useSyncExternalStore(
    subscribe,
    () => (pref === "auto" ? (dark().matches ? "dark" : "light") : pref),
    () => "light" as const,
  );
  return [pref, shown];
}

const ic = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
export const SunIcon = () => <svg {...ic}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
export const MoonIcon = () => <svg {...ic}><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" /></svg>;
const AutoIcon = () => <svg {...ic}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>;

const OPTIONS: { key: ThemePref; label: string; icon: () => React.JSX.Element }[] = [
  { key: "light", label: "Light", icon: SunIcon },
  { key: "dark", label: "Dark", icon: MoonIcon },
  { key: "auto", label: "Auto", icon: AutoIcon },
];

/** Three-way switch (account menu, settings). */
export function ThemeSwitch({ className = "" }: { className?: string }) {
  const [pref] = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" data-keep-open className={`grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface-2 p-1 ${className}`}>
      {OPTIONS.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={pref === o.key}
          onClick={() => setTheme(o.key)}
          title={o.key === "auto" ? "Follow this phone / computer" : `${o.label} theme`}
          className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition ${
            pref === o.key ? "bg-surface text-ink shadow-sm" : "text-mute hover:text-ink"}`}
        >
          <o.icon /> {o.label}
        </button>
      ))}
    </div>
  );
}

/** One-tap light <-> dark button (headers). */
export function ThemeButton({ className = "" }: { className?: string }) {
  const [, shown] = useTheme();
  const next = shown === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line text-mute transition hover:bg-surface-2 hover:text-ink ${className}`}
    >
      {shown === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
