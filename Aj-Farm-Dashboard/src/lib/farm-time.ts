import "server-only";
import { env } from "./env";

/**
 * Activity tables store the farm's local wall-clock time ("2026-12-05 14:00:00", FARM_TZ).
 * For arithmetic, a stamp is read as if it were UTC ("wall ms"): days and hours then split
 * cleanly without time-zone maths. (FARM_TZ has no daylight saving in India.)
 */
let fmt: Intl.DateTimeFormat | null = null;
let fmtTz = "";

/** Real time (epoch ms) -> farm stamp "YYYY-MM-DD HH:MM:SS". */
export function farmStamp(ms: number = Date.now()): string {
  const tz = env.farmTz;
  if (!fmt || fmtTz !== tz) {
    fmt = new Intl.DateTimeFormat("sv-SE", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    fmtTz = tz;
  }
  return fmt.format(new Date(ms)).replace("T", " ");
}

/** Farm stamp -> wall ms (the stamp read as UTC). */
export function wallMs(stamp: string): number {
  return Date.parse(stamp.replace(" ", "T") + "Z");
}

/** Wall ms -> farm stamp. */
export function wallStamp(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace("T", " ");
}

/** Wall ms of the current farm time. */
export const wallNow = () => wallMs(farmStamp());

/** "45 s", "12 min", "2 h 5 min", "3 d 4 h" */
export function spoken(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d} d ${h % 24} h` : `${d} d`;
}
