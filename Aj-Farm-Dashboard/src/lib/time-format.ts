// 12-hour / 24-hour time formatting. Plain functions (server and browser); the choice itself is
// saved per browser, see src/app/clock.tsx (useHour12, <Stamp>).

/** "14:05" / "14:05:09" -> 24h: unchanged · 12h: "2:05 PM" / "2:05:09 PM". */
export function fmtHM(t: string, h12: boolean): string {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t);
  if (!m) return t;
  const [, hh, mm, ss] = m;
  if (!h12) return `${hh.padStart(2, "0")}:${mm}${ss ? `:${ss}` : ""}`;
  const h = Number(hh);
  return `${h % 12 || 12}:${mm}${ss ? `:${ss}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

/**
 * Farm-time stamp "YYYY-MM-DD HH:MM:SS" (or "YYYY-MM-DDTHH:MM") for display.
 *   date: "full" = "2026-12-06 2:05 PM" (default) · "short" = "12-06 2:05 PM" · false = time only
 *   seconds: keep the seconds if the stamp has them
 */
export function fmtStamp(s: string, h12: boolean, opts: { date?: "full" | "short" | false; seconds?: boolean } = {}): string {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2})?/.exec(s);
  if (!m) return s;
  const [, day, hm, sec] = m;
  const time = fmtHM(opts.seconds && sec ? hm + sec : hm, h12);
  const date = opts.date ?? "full";
  return date === "full" ? `${day} ${time}` : date === "short" ? `${day.slice(5)} ${time}` : time;
}

/** A Date's local wall-clock time: "14:05:09" / "2:05:09 PM". */
export function fmtClock(d: Date, h12: boolean, seconds = true): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return fmtHM(`${p(d.getHours())}:${p(d.getMinutes())}${seconds ? `:${p(d.getSeconds())}` : ""}`, h12);
}

/** Whole hour "07" -> "07:00" / "7 AM" (chart buckets). */
export function fmtHour(h: number, h12: boolean): string {
  const hh = ((h % 24) + 24) % 24;
  return h12 ? `${hh % 12 || 12} ${hh < 12 ? "AM" : "PM"}` : `${String(hh).padStart(2, "0")}:00`;
}
