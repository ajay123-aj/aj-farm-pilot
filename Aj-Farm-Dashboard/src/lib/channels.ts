// Shared by the API route (server) and the dashboard (browser). Must match the firmware Config.h.
import type { ChannelMode, ScheduleWindow } from "./types";

export const CHANNEL_COUNT = 3;
export const MAX_WINDOWS = 4;
export const NAME_MAX = 24;

/** Bit order matches the firmware: bit 0 = Sunday. */
export const DAYS = [
  { bit: 1, short: "Sun" },
  { bit: 2, short: "Mon" },
  { bit: 4, short: "Tue" },
  { bit: 8, short: "Wed" },
  { bit: 16, short: "Thu" },
  { bit: 32, short: "Fri" },
  { bit: 64, short: "Sat" },
] as const;
export const EVERY_DAY = 127;

export function daysLabel(mask: number): string {
  if (mask === EVERY_DAY) return "Every day";
  if (mask === 62) return "Mon–Fri";
  if (mask === 65) return "Sat, Sun";
  return DAYS.filter((d) => mask & d.bit).map((d) => d.short).join(", ") || "No days";
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Characters the firmware uses as separators are removed. */
export function cleanName(name: string, id: number): string {
  const n = name.replace(/[;,=\r\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
  return n || `Slot ${id}`;
}

export type ChannelConfigInput = { mode: ChannelMode; name: string; windows: ScheduleWindow[] };

/** Returns an error message, or null if the config is valid. */
export function validateConfig(c: ChannelConfigInput): string | null {
  if (c.mode !== "manual" && c.mode !== "schedule") return "Mode must be manual or schedule.";
  if (!Array.isArray(c.windows)) return "Schedule is missing.";
  if (c.windows.length > MAX_WINDOWS) return `At most ${MAX_WINDOWS} on/off times per slot.`;
  for (const [i, w] of c.windows.entries()) {
    const n = i + 1;
    if (!TIME.test(w.on) || !TIME.test(w.off)) return `Time ${n}: use HH:MM.`;
    if (w.on === w.off) return `Time ${n}: on and off can't be the same.`;
    if (!Number.isInteger(w.days) || w.days < 1 || w.days > EVERY_DAY) return `Time ${n}: pick at least one day.`;
  }
  if (c.mode === "schedule" && c.windows.length === 0) return "Add at least one on/off time for schedule mode.";
  return null;
}

/** "06:00" -> minutes since midnight */
export function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** Length of a window in minutes, handling windows that run past midnight. */
export function windowMinutes(w: ScheduleWindow): number {
  const d = toMin(w.off) - toMin(w.on);
  return d > 0 ? d : d + 1440;
}
