export function duration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "—";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s}s`;
  return `${s}s`;
}

export function ago(ts: number | null, now: number): string {
  if (!ts) return "never";
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 3) return "just now";
  return `${duration(s)} ago`;
}

export function bytes(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024).toFixed(1)} KB`;
}

export function signal(rssi: number): { bars: number; label: string; tone: "ok" | "warn" | "bad" } {
  if (rssi >= -55) return { bars: 4, label: "Excellent", tone: "ok" };
  if (rssi >= -67) return { bars: 3, label: "Good", tone: "ok" };
  if (rssi >= -75) return { bars: 2, label: "Fair", tone: "warn" };
  return { bars: 1, label: "Weak", tone: "bad" };
}
