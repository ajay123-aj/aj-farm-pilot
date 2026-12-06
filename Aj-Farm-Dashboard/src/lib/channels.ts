// Shared by the API route (server) and the dashboard (browser). Must match the firmware (Config.h, ChannelService).
import { fmtHM, fmtStamp } from "./time-format";
import type { AutomationInput, AutomationSettings, Channel, ChannelBlock, ChannelKind, ChannelMode, DeviceInfo, PumpWater, ScheduleRule } from "./types";

export const CHANNEL_COUNT = 8;
/** Kind per output, same as CHANNEL_KINDS in Config.h (lights 1-4, pumps 5-8). Boards report the real one. */
const DEFAULT_KINDS: ChannelKind[] = ["light", "light", "light", "light", "pump", "pump", "pump", "pump"];

export function kindOf(id: number): ChannelKind {
  return DEFAULT_KINDS[id - 1] ?? "light";
}

export const isPump = (c: Pick<Channel, "id" | "kind">) => (c.kind ?? kindOf(c.id)) !== "light";

/** Short type text: "Light", "Pump", "Pump · tank sensor", "Pump · soil sensor" (old boards: "Drip pump" / "Tank fill"). */
export function kindLabel(k: ChannelKind, sensor?: string, soil?: boolean): string {
  if (k === "light") return "Light";
  if (k === "drip") return "Drip pump";
  if (k === "fill") return "Tank fill";
  const tank = sensor === "tank";
  return tank && soil ? "Pump · tank + soil" : tank ? "Pump · tank sensor" : soil ? "Pump · soil sensor" : "Pump";
}

/** The pump's own water settings, if the board reports them (firmware 2.2+). */
export function pumpWater(c: Channel): PumpWater | null {
  if (c.sensor === undefined || c.low === undefined || c.high === undefined || c.start === undefined || c.maxRun === undefined || c.rest === undefined) return null;
  const w: PumpWater = { sensor: c.sensor, low: c.low, high: c.high, start: c.start, maxRun: c.maxRun, rest: c.rest };
  // Soil moisture settings: firmware 2.3+ only
  if (c.soil !== undefined && c.dry !== undefined && c.wet !== undefined) Object.assign(w, { soil: c.soil, dry: c.dry, wet: c.wet });
  return w;
}

/** Soil moisture %, or null when the board has no reading (or no soil sensor support). */
export function soilPct(info: DeviceInfo | null | undefined): number | null {
  const s = info?.soil;
  return s?.ok && s.percent >= 0 ? s.percent : null;
}

/** Does any pump follow the soil moisture sensor? */
export const soilUsed = (info: DeviceInfo | null | undefined) => (info?.channels ?? []).some((c) => c.soil);

/** Lowest "won't run below" % of the pumps using the tank sensor (old boards: the shared dry-run %). */
export function dryRunLevel(info: DeviceInfo | null | undefined): number | undefined {
  if (info?.automation?.drip) return info.automation.drip.dryRun;
  const lows = (info?.channels ?? []).filter((c) => c.sensor === "tank" && c.low).map((c) => c.low!);
  return lows.length ? Math.min(...lows) : undefined;
}

/** Mains reading, or undefined when there is none: older firmware without it, or no ZMPT101B attached. */
export function mainsGrid(info: DeviceInfo | null | undefined): NonNullable<DeviceInfo["grid"]> | undefined {
  return info?.grid && info.grid.sensor !== false ? info.grid : undefined;
}

/** Board says no mains sensor is attached (firmware 2.2.1+). */
export const noMainsSensor = (info: DeviceInfo | null | undefined) => info?.grid?.sensor === false;

/** Does any pump follow the tank sensor? (a missing tank reading only matters then) */
export const tankUsed = (info: DeviceInfo | null | undefined) =>
  !!info?.automation?.fill || (info?.channels ?? []).some((c) => c.sensor === "tank");

/** Same as the firmware: lights and pumps numbered separately ("Light 1".., "Pump 1"..), by factory kind. */
export function defaultName(id: number): string {
  const light = kindOf(id) === "light";
  let n = 0;
  for (let i = 1; i <= id; i++) if ((kindOf(i) === "light") === light) n++;
  return `${light ? "Light" : "Pump"} ${n}`;
}

/** Short reason shown on a pump the board is holding off. */
export function blockLabel(b: ChannelBlock | undefined): string {
  switch (b) {
    case "power-saving": return "Power saving: battery below limit";
    case "tank-empty": return "Tank too low (dry-run guard)";
    case "tank-full": return "Tank full";
    case "rest": return "Resting after max run time";
    case "no-sensor": return "No tank reading";
    case "soil-wet": return "Soil is wet: watering skipped";
    case "no-soil-sensor": return "No soil moisture reading";
    default: return "";
  }
}
export const MAX_RULES = 6;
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

export const UNITS = [
  { key: "s", label: "seconds", sec: 1 },
  { key: "m", label: "minutes", sec: 60 },
  { key: "h", label: "hours", sec: 3600 },
  { key: "d", label: "days", sec: 86400 },
] as const;
export type UnitKey = (typeof UNITS)[number]["key"];

/** 7200 -> { n: 2, unit: "h" } using the largest unit that divides evenly. */
export function splitSeconds(sec: number): { n: number; unit: UnitKey } {
  for (const u of [...UNITS].reverse()) if (sec >= u.sec && sec % u.sec === 0) return { n: sec / u.sec, unit: u.key };
  return { n: sec, unit: "s" };
}
export function unitSec(unit: UnitKey): number {
  return UNITS.find((u) => u.key === unit)!.sec;
}
export function humanSeconds(sec: number): string {
  const { n, unit } = splitSeconds(sec);
  const label = UNITS.find((u) => u.key === unit)!.label;
  return `${n} ${n === 1 ? label.slice(0, -1) : label}`;
}

export function daysLabel(mask: number): string {
  if (mask === EVERY_DAY) return "Every day";
  if (mask === 62) return "Mon–Fri";
  if (mask === 65) return "Sat, Sun";
  return DAYS.filter((d) => mask & d.bit).map((d) => d.short).join(", ") || "No days";
}

/** Characters the firmware uses as separators are removed. */
export function cleanName(name: string, id: number): string {
  const n = name.replace(/[;,=|\r\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
  return n || defaultName(id);
}

/* ---------------- time strings ---------------- */

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^(\d{4})-(\d\d)-(\d\d)$/;
const DT = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d))?$/;

/** "2026-12-01T06:00" -> "2026-12-01T06:00:00"; "" if invalid. */
export function normDateTime(s: string | undefined): string {
  const m = s?.match(DT);
  if (!m) return "";
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}`;
}

/** Local date-time string -> Date (same clock as the board). */
export function parseDT(s: string): Date | null {
  const m = s.match(DT);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  return isNaN(d.getTime()) ? null : d;
}

function dateNum(s: string | undefined): number {
  const m = s?.match(DATE);
  return m ? +m[1] * 10000 + +m[2] * 100 + +m[3] : 0;
}
const dayNum = (d: Date) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
export const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);

/** Same shape the board echoes back, so saved == sent can be compared exactly. */
export function normalizeRule(r: ScheduleRule): ScheduleRule {
  switch (r.type) {
    case "daily": {
      const out: ScheduleRule = { type: "daily", on: r.on, off: r.off, days: Number(r.days) };
      if (r.from) out.from = r.from;
      if (r.to) out.to = r.to;
      return out;
    }
    case "once":
      return { type: "once", start: normDateTime(r.start), end: normDateTime(r.end) };
    case "cycle": {
      const out: ScheduleRule = { type: "cycle", start: normDateTime(r.start), every: Number(r.every), for: Number(r.for) };
      if (r.until) out.until = normDateTime(r.until);
      return out;
    }
  }
}

export const sameRules = (a: ScheduleRule[], b: ScheduleRule[]) =>
  JSON.stringify(a.map(normalizeRule)) === JSON.stringify(b.map(normalizeRule));

/* ---------------- validation ---------------- */

/** water = the pump's own sensor settings (firmware 2.2+ pumps only; older firmware rejects the keys). */
export type ChannelConfigInput = { mode: ChannelMode; name: string; rules: ScheduleRule[]; water?: PumpWater };

export const sameWater = (a: PumpWater, b: PumpWater) =>
  ([...new Set([...Object.keys(a), ...Object.keys(b)])] as (keyof PumpWater)[]).every((k) => a[k] === b[k]);

/** Same limits as the firmware (ChannelService::parseConfig / configure). */
export function waterError(w: PumpWater): string | null {
  const int = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
  if (w.sensor !== "none" && w.sensor !== "tank") return "Pick a water sensor or None.";
  if (!int(w.low, 0, 99)) return "\"Don't run below\" must be 0-99%.";
  if (!int(w.high, 1, 100)) return "\"Stop at\" must be 1-100%.";
  if (!int(w.start, 0, 99)) return "\"Start at\" must be 0-99%.";
  if (!int(w.maxRun, 0, 1440) || !int(w.rest, 0, 1440)) return "Minutes must be 0-1440.";
  if (w.sensor === "tank" && w.low >= w.high) return "\"Don't run below\" must be lower than \"Stop at\".";
  if (w.soil !== undefined) {
    if (typeof w.soil !== "boolean") return "Soil sensor must be on or off.";
    if (!int(w.dry, 0, 99)) return "\"Water when soil is at or below\" must be 0-99%.";
    if (!int(w.wet, 1, 100)) return "\"Wet enough at\" must be 1-100%.";
    if (w.soil && w.dry! >= w.wet!) return "Dry % must be lower than the wet %.";
  }
  return null;
}

function ruleError(r: ScheduleRule): string | null {
  switch (r.type) {
    case "daily":
      if (!HHMM.test(r.on) || !HHMM.test(r.off)) return "use HH:MM times.";
      if (r.on === r.off) return "on and off can't be the same.";
      if (!Number.isInteger(r.days) || r.days < 1 || r.days > EVERY_DAY) return "pick at least one day.";
      if (r.from && !DATE.test(r.from)) return "bad start date.";
      if (r.to && !DATE.test(r.to)) return "bad end date.";
      if (r.from && r.to && r.from > r.to) return "end date is before start date.";
      return null;
    case "once": {
      const s = parseDT(r.start), e = parseDT(r.end);
      if (!s || !e) return "set both on and off date-time.";
      if (e <= s) return "off must be after on.";
      return null;
    }
    case "cycle": {
      if (!parseDT(r.start)) return "set the start date-time.";
      if (!Number.isInteger(r.every) || r.every < 2) return "repeat every must be at least 2 seconds.";
      if (!Number.isInteger(r.for) || r.for < 1) return "on time must be at least 1 second.";
      if (r.for >= r.every) return "on time must be shorter than the repeat interval.";
      if (r.until) {
        const u = parseDT(r.until);
        if (!u) return "bad end date-time.";
        if (u <= parseDT(r.start)!) return "end must be after start.";
      }
      return null;
    }
    default:
      return "unknown rule type.";
  }
}

/** Returns an error message, or null if the config is valid. `current` = the kind the board reports now. */
export function validateConfig(c: ChannelConfigInput, current?: ChannelKind): string | null {
  if (c.mode !== "manual" && c.mode !== "schedule" && c.mode !== "level" && c.mode !== "moisture") return "Mode must be manual, schedule, level or moisture.";
  if (c.mode === "moisture" && !c.water?.soil) return "Auto by moisture needs the soil sensor.";
  if (c.water) {
    const e = waterError(c.water);
    if (e) return e;
    if (c.mode === "level" && c.water.sensor !== "tank") return "Auto by level needs the water sensor.";
    if (c.mode === "level" && c.water.start >= c.water.high) return "\"Start at\" must be lower than \"Stop at\".";
  } else if (c.mode === "level" && current !== undefined && current !== "fill") {
    return "Auto by level needs the water sensor.";
  }
  if (!Array.isArray(c.rules)) return "Schedule is missing.";
  if (c.rules.length > MAX_RULES) return `At most ${MAX_RULES} rules per slot.`;
  for (const [i, r] of c.rules.entries()) {
    const e = ruleError(r);
    if (e) return `Rule ${i + 1}: ${e}`;
  }
  if (c.mode === "schedule" && c.rules.length === 0) return "Add at least one rule for schedule mode.";
  return null;
}

/* ---------------- automation settings ---------------- */

export function automationInput(a: AutomationSettings): AutomationInput {
  return {
    ps: a.powerSaving.enabled, psLimit: a.powerSaving.limit, psResume: a.powerSaving.resume,
    tankEmpty: a.tank.emptyCm, tankFull: a.tank.fullCm, tankL: a.tank.litres,
    // Shared fill / drip values exist on firmware 2.1 and older only; 2.2+ ignores them (per pump now)
    fillStart: a.fill?.start ?? 30, fillStop: a.fill?.stop ?? 95, dryRun: a.drip?.dryRun ?? 10,
    fillMax: a.fill?.maxMin ?? 60, fillRest: a.fill?.restMin ?? 30, bypass: !!a.bypass,
    // Soil calibration: firmware 2.3+ only (older firmware rejects the keys)
    ...(a.soil ? { soilDryMv: a.soil.dryMv, soilWetMv: a.soil.wetMv } : {}),
  };
}

export const sameAutomation = (a: AutomationInput, b: AutomationInput) =>
  ([...new Set([...Object.keys(a), ...Object.keys(b)])] as (keyof AutomationInput)[]).every((k) => a[k] === b[k]);

/** Same limits as the firmware (AutomationService::parse). */
export function validateAutomation(a: AutomationInput): string | null {
  const int = (v: unknown) => typeof v === "number" && Number.isInteger(v);
  for (const k of ["psLimit", "psResume", "fillStart", "fillStop", "dryRun"] as const) {
    if (!int(a[k]) || a[k] < 0 || a[k] > 100) return "Percent values must be 0-100.";
  }
  for (const k of ["tankEmpty", "tankFull"] as const) {
    if (!int(a[k]) || a[k] < 20 || a[k] > 600) return "Tank distances must be 20-600 cm (the sensor can't see closer than 20 cm).";
  }
  for (const k of ["fillMax", "fillRest"] as const) {
    if (!int(a[k]) || a[k] < 0 || a[k] > 1440) return "Minutes must be 0-1440.";
  }
  if (!int(a.tankL) || a.tankL < 0 || a.tankL > 1_000_000) return "Tank size must be 0-1,000,000 litres.";
  if (typeof a.ps !== "boolean") return "Power saving must be on or off.";
  if (typeof a.bypass !== "boolean") return "Sensor bypass must be on or off.";
  if (a.psResume < a.psLimit) return "Resume % must be at or above the power-saving limit.";
  if (a.fillStart >= a.fillStop) return "Fill start % must be below fill stop %.";
  if (a.tankFull >= a.tankEmpty) return "Full-line distance must be smaller than the empty (bottom) distance.";
  if (a.soilDryMv !== undefined || a.soilWetMv !== undefined) {
    for (const k of ["soilDryMv", "soilWetMv"] as const) {
      if (!int(a[k]) || a[k]! < 0 || a[k]! > 3300) return "Soil sensor readings must be 0-3300 mV.";
    }
    if (Math.abs(a.soilDryMv! - a.soilWetMv!) < 200) return "Dry and wet soil readings must be at least 200 mV apart.";
  }
  return null;
}

/** Board wire format, see ChannelService.h */
export function ruleToWire(r: ScheduleRule): string {
  const n = normalizeRule(r);
  switch (n.type) {
    case "daily": return `d|${n.on}|${n.off}|${n.days}|${n.from ?? ""}|${n.to ?? ""}`;
    case "once": return `o|${n.start}|${n.end}`;
    case "cycle": return `c|${n.start}|${n.every}|${n.for}|${n.until ?? ""}`;
  }
}

/* ---------------- evaluation (same rules as the firmware) ---------------- */

export function ruleActive(r: ScheduleRule, t: Date): boolean {
  switch (r.type) {
    case "daily": {
      const on = toMin(r.on), off = toMin(r.off);
      if (on === off) return false;
      const minute = t.getHours() * 60 + t.getMinutes();
      const y = new Date(t); y.setDate(y.getDate() - 1);
      const from = dateNum(r.from), to = dateNum(r.to);
      const inRange = (d: number) => (!from || d >= from) && (!to || d <= to);
      const today = !!(r.days & (1 << t.getDay())) && inRange(dayNum(t));
      const yday = !!(r.days & (1 << y.getDay())) && inRange(dayNum(y));
      if (on < off) return today && minute >= on && minute < off;
      return (today && minute >= on) || (yday && minute < off);
    }
    case "once": {
      const s = parseDT(r.start), e = parseDT(r.end);
      return !!s && !!e && t >= s && t < e;
    }
    case "cycle": {
      const s = parseDT(r.start);
      const u = r.until ? parseDT(r.until) : null;
      if (!s || t < s || (u && t >= u) || r.every <= 0) return false;
      const sec = Math.floor((t.getTime() - s.getTime()) / 1000);
      return sec % r.every < r.for;
    }
  }
}

export const anyActive = (rules: ScheduleRule[], t: Date) => rules.some((r) => ruleActive(r, t));

/** Next moment the output flips, looking about a week ahead. */
export function nextChange(rules: ScheduleRule[], now: Date): { on: boolean; at: Date } | null {
  if (!rules.length) return null;
  const nowS = new Date(Math.floor(now.getTime() / 1000) * 1000);
  const cands: number[] = [];
  const add = (d: Date | null) => { if (d && d > nowS) cands.push(d.getTime()); };

  for (const r of rules) {
    if (r.type === "daily") {
      for (let k = -1; k <= 8; k++) {
        const base = new Date(nowS); base.setHours(0, 0, 0, 0); base.setDate(base.getDate() + k);
        add(base);
        for (const m of [toMin(r.on), toMin(r.off)]) add(new Date(base.getTime() + m * 60000));
      }
    } else if (r.type === "once") {
      add(parseDT(r.start)); add(parseDT(r.end));
    } else {
      const s = parseDT(r.start);
      if (!s) continue;
      add(s); if (r.until) add(parseDT(r.until));
      if (nowS >= s && r.every > 0) {
        const k = Math.floor((nowS.getTime() - s.getTime()) / 1000 / r.every);
        for (const off of [k * r.every + r.for, (k + 1) * r.every, (k + 1) * r.every + r.for]) {
          add(new Date(s.getTime() + off * 1000));
        }
      }
    }
  }

  const current = anyActive(rules, nowS);
  for (const c of [...new Set(cands)].sort((a, b) => a - b)) {
    const at = new Date(c);
    const s = anyActive(rules, at);
    if (s !== current) return { on: s, at };
  }
  return null;
}

/** One-line summary of a rule, e.g. "Every 2 hours, on for 10 minutes". h12 = 12-hour clock (AM / PM). */
export function describeRule(r: ScheduleRule, h12 = false): string {
  switch (r.type) {
    case "daily": {
      const range = r.from || r.to ? ` (${r.from ?? "…"} to ${r.to ?? "…"})` : "";
      return `${daysLabel(r.days)} ${fmtHM(r.on, h12)}–${fmtHM(r.off, h12)}${toMin(r.off) < toMin(r.on) ? " (overnight)" : ""}${range}`;
    }
    case "once":
      return `Once: ${fmtStamp(r.start, h12)} → ${fmtStamp(r.end, h12)}`;
    case "cycle":
      return `Every ${humanSeconds(r.every)}, on for ${humanSeconds(r.for)}${r.until ? ` until ${fmtStamp(r.until, h12)}` : ""}`;
  }
}
