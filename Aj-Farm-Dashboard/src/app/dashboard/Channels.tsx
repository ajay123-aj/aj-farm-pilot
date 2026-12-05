"use client";

import { useState } from "react";
import type { AutomationSettings, Channel, ChannelMode, CycleRule, DailyRule, OnOff, OnceRule, ScheduleRule } from "@/lib/types";
import {
  DAYS, EVERY_DAY, MAX_RULES, NAME_MAX, UNITS, blockLabel, cleanName, describeRule, kindOf, nextChange,
  normDateTime, sameRules, splitSeconds, unitSec, validateConfig, type UnitKey,
} from "@/lib/channels";
import { Bulb, PumpGlyph, Switch } from "./ui";

const SLOT_COLORS = ["var(--bulb)", "#3b82f6", "#e5484d", "#a855f7", "var(--water)", "var(--water)"];
export const slotColor = (id: number) => SLOT_COLORS[(id - 1) % SLOT_COLORS.length];
/** 351 -> "5 min 51 s", 4000 -> "1 h 6 min" */
function runFor(sec: number): string {
  const s = Math.max(1, Math.floor(sec));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60} s`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}

const MODE_LABEL: Record<ChannelMode, string> = { manual: "Manual", schedule: "Schedule", level: "Level" };

export type SlotStatus = { pending: string | null; error: string | null };
export type ConfigPayload = { mode: ChannelMode; name: string; rules: ScheduleRule[] };

export const configMatches = (ch: Channel, cfg: ConfigPayload) =>
  ch.mode === cfg.mode && ch.name === cfg.name && sameRules(ch.rules, cfg.rules);

const pad = (n: number) => String(n).padStart(2, "0");
const toLocalDT = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

function whenLabel(at: Date, now: Date): string {
  const hms = at.toTimeString().slice(0, at.getSeconds() ? 8 : 5);
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return `today ${hms}`;
  if (days === 1) return `tomorrow ${hms}`;
  if (days < 7) return `${DAYS[at.getDay()].short} ${hms}`;
  return `${at.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ${hms}`;
}

function newRule(type: ScheduleRule["type"], now: Date): ScheduleRule {
  const start = new Date(now);
  start.setSeconds(0, 0);
  if (type === "daily") return { type: "daily", on: "06:00", off: "06:30", days: EVERY_DAY };
  if (type === "once") {
    start.setMinutes(0);
    start.setHours(start.getHours() + 1);
    return { type: "once", start: toLocalDT(start), end: toLocalDT(new Date(start.getTime() + 3600_000)) };
  }
  return { type: "cycle", start: toLocalDT(start), every: 7200, for: 600 };
}

/* ---------------- slot tiles (quick control) ---------------- */

export function SlotTiles({
  channels, online, boardNow, timeSynced, status, onManual, onConfig, automation, emptyText, className,
}: {
  channels: Channel[] | undefined;
  online: boolean;
  automation?: AutomationSettings;
  emptyText?: string;
  className?: string;
  boardNow: Date | null;
  timeSynced: boolean;
  status: Record<number, SlotStatus>;
  onManual: (id: number, state: OnOff) => void;
  onConfig: (id: number, cfg: ConfigPayload) => void;
}) {
  const list = channels ?? [];
  if (list.length === 0) {
    return (
      <div className="card-shadow rounded-3xl border border-dashed border-line bg-surface px-6 py-10 text-center text-mute">
        {emptyText ?? (online ? "Flash firmware 2.0 or newer to get these outputs." : "Waiting for the board to report…")}
      </div>
    );
  }

  return (
    <div className={className ?? "grid grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-4"}>
      {list.map((c, i) => {
        const isOn = c.state === "ON";
        const color = slotColor(c.id);
        const st = status[c.id] ?? { pending: null, error: null };
        const auto = c.mode !== "manual";
        const kind = c.kind ?? kindOf(c.id);
        const pump = kind !== "light";
        const next = c.mode === "schedule" && boardNow ? nextChange(c.rules ?? [], boardNow) : null;
        // Board not reporting (e.g. a short WiFi drop): show its last reported state, marked as such,
        // instead of a plain "Off" while the light may well be on
        const lit = isOn;
        const stale = !online;
        const blocked = online && !!c.block;
        const fill = automation?.fill;
        return (
          <article
            key={c.id}
            className={`rise card-shadow relative flex min-w-0 flex-col overflow-hidden rounded-3xl border bg-surface p-5 transition border-line has-[details[open]]:border-brand/50 has-[details[open]]:ring-2 has-[details[open]]:ring-brand/15 ${stale ? "opacity-70 saturate-50" : ""}`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            {/* colour wash when lit */}
            <span
              aria-hidden
              className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full transition-opacity duration-700"
              style={{ background: `radial-gradient(circle, ${color}, transparent 70%)`, opacity: lit ? 0.22 : 0 }}
            />
            <div className="relative flex items-start gap-3">
              {pump ? <PumpGlyph on={lit} color={color} /> : <Bulb on={lit} color={color} />}
              <div className="min-w-0 flex-1 pt-1">
                <h3 className="truncate text-lg font-semibold">{c.name}</h3>
                <p className="truncate text-xs text-mute">Relay {c.id} · GPIO {c.pin}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${auto ? "bg-info/12 text-info" : "bg-surface-2 text-mute"}`}>
                {c.mode === "level" ? "Auto · level" : auto ? "Auto" : "Manual"}
              </span>
            </div>

            <div className="relative mt-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-3xl font-semibold tracking-tight" style={{ color: lit ? "var(--ok)" : undefined }}>
                  {st.pending ?? (isOn ? "On" : "Off")}
                </p>
                <p className="mt-0.5 min-h-5 text-sm text-mute">
                  {stale
                    ? "Last known state · board not reporting"
                    : lit && pump && c.onSec !== undefined
                    ? `Running for ${runFor(c.onSec)}`
                    : c.mode === "level"
                      ? fill ? `Starts at ${fill.start}%, stops at ${fill.stop}%` : "Runs from the tank level"
                      : auto
                        ? next ? <>Turns {next.on ? "on" : "off"} {whenLabel(next.at, boardNow!)}</> : `${c.rules?.length ?? 0} rule${c.rules?.length === 1 ? "" : "s"}, no upcoming change`
                        : "Tap the switch to change"}
                </p>
              </div>
              <Switch
                checked={isOn}
                color={color}
                disabled={!online || auto || !!st.pending || (blocked && !isOn)}
                label={auto ? `${c.name} runs automatically` : `Turn ${c.name} ${isOn ? "off" : "on"}`}
                onChange={(v) => onManual(c.id, v ? "ON" : "OFF")}
              />
            </div>

            {blocked && (
              <p className="relative mt-3 flex items-center gap-2 rounded-xl bg-warn/10 px-3 py-2 text-sm text-warn">
                <span aria-hidden>⏸</span>
                {blockLabel(c.block)}
                {c.block === "rest" && fill?.restLeftSec ? ` · ${Math.ceil(fill.restLeftSec / 60)} min left` : ""}
              </p>
            )}
            {st.error && <p role="alert" className="relative mt-2 text-sm text-bad">{st.error}</p>}

            {/* Same collapsible style as "MQTT topics" in the Device card */}
            <details className="group relative mt-5 rounded-2xl bg-surface-2 px-4 py-2 text-sm">
              <summary className="cursor-pointer list-none py-1 font-medium text-mute group-open:text-ink [&::-webkit-details-marker]:hidden">
                <span className="inline-block transition group-open:rotate-90">›</span> {c.mode === "schedule" ? "Edit schedule" : "Mode & schedule"}
              </summary>
              <SlotSettings
                // Reset the draft whenever the board reports a different saved config
                key={`${c.id}|${c.mode}|${c.name}|${JSON.stringify(c.rules)}`}
                ch={{ ...c, rules: c.rules ?? [] }}
                online={online}
                boardNow={boardNow}
                timeSynced={timeSynced}
                status={st}
                onConfig={onConfig}
              />
            </details>
          </article>
        );
      })}
    </div>
  );
}

/** Name, mode and schedule rules for one slot, shown inside its card. */
function SlotSettings({
  ch, online, boardNow, timeSynced, status, onConfig,
}: {
  ch: Channel;
  online: boolean;
  boardNow: Date | null;
  timeSynced: boolean;
  status: SlotStatus;
  onConfig: (id: number, cfg: ConfigPayload) => void;
}) {
  const [name, setName] = useState(ch.name);
  const [mode, setMode] = useState<ChannelMode>(ch.mode);
  const [rules, setRules] = useState<ScheduleRule[]>(ch.rules);

  const draft: ConfigPayload = { mode, name: cleanName(name, ch.id), rules };
  const dirty = !configMatches(ch, draft);
  const invalid = validateConfig(draft, ch.id);
  const modes: ChannelMode[] = (ch.kind ?? kindOf(ch.id)) === "fill" ? ["manual", "schedule", "level"] : ["manual", "schedule"];
  const busy = !!status.pending;
  const now = boardNow ?? new Date();

  const pickMode = (m: ChannelMode) => {
    setMode(m);
    // Apply straight away when nothing else is being edited and the change is valid
    const cfg = { mode: m, name: ch.name, rules: ch.rules };
    if (!dirty && m !== ch.mode && !validateConfig(cfg, ch.id)) onConfig(ch.id, cfg);
    if (m === "schedule" && rules.length === 0) setRules([newRule("daily", now)]);
  };

  const update = (i: number, r: ScheduleRule) => setRules((rs) => rs.map((x, k) => (k === i ? r : x)));
  const remove = (i: number) => setRules((rs) => rs.filter((_, k) => k !== i));
  const add = (type: ScheduleRule["type"]) => setRules((rs) => [...rs, newRule(type, now)]);

  return (
    <div className="space-y-4 pt-2 pb-2">
      {/* Name */}
      <label className={labelCls}>Name
        <input
          value={name}
          maxLength={NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          className={`${inputCls} font-medium text-ink`}
        />
      </label>

      {/* Mode switch */}
      <div>
        <p className="mb-1 text-xs text-mute">Mode</p>
        <div role="radiogroup" aria-label="Mode" className={`grid rounded-xl border border-line bg-surface p-1 ${modes.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
          {modes.map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              disabled={!online || busy}
              onClick={() => pickMode(m)}
              className={`h-10 rounded-lg text-sm font-medium transition disabled:opacity-50 ${mode === m ? "bg-brand text-brand-ink shadow-sm" : "text-mute hover:text-ink"}`}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-mute">
          {mode === "manual"
            ? "Use the switch above to turn it on or off."
            : mode === "level"
              ? "Starts when the tank drops to the start %, stops when it reaches the stop %. Set them under Water settings."
              : timeSynced
              ? "Runs on the board by itself, even when this page is closed."
              : <span className="text-warn">Board clock not set yet. Schedules start once it gets internet time.</span>}
        </p>
      </div>

      {/* Rules (not used in level mode) */}
      <div className={mode === "level" ? "hidden" : ""}>
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-sm font-semibold">Schedule rules</h4>
          <span className="text-xs text-mute">{rules.length} of {MAX_RULES}</span>
        </div>
        {rules.length === 0 && <p className="mb-2 text-sm text-mute">No rules yet. Add one below to use schedule mode.</p>}

        <ul className="space-y-3">
          {rules.map((r, i) => (
            <li key={i} className="rounded-xl border border-line bg-surface p-3">
              <div className="mb-2 flex items-center gap-2">
                <span className="rounded-md bg-surface-2 px-2 py-0.5 text-xs font-semibold">
                  {r.type === "daily" ? "Daily times" : r.type === "once" ? "One time" : "Repeat"}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-mute">{describeRule(r)}</span>
                <button onClick={() => remove(i)} aria-label={`Remove rule ${i + 1}`} className="h-8 w-8 shrink-0 rounded-md text-mute hover:bg-bad/10 hover:text-bad">✕</button>
              </div>
              {r.type === "daily" && <DailyEditor r={r} onChange={(x) => update(i, x)} />}
              {r.type === "once" && <OnceEditor r={r} onChange={(x) => update(i, x)} />}
              {r.type === "cycle" && <CycleEditor r={r} onChange={(x) => update(i, x)} />}
            </li>
          ))}
        </ul>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {([["daily", "Daily times"], ["once", "One time"], ["cycle", "Repeat every…"]] as const).map(([t, label]) => (
            <button
              key={t}
              onClick={() => add(t)}
              disabled={rules.length >= MAX_RULES}
              className="h-11 rounded-xl border border-dashed border-mute/40 px-1 text-xs leading-tight font-medium text-mute transition hover:border-brand hover:text-ink disabled:opacity-40"
            >
              + {label}
            </button>
          ))}
        </div>
      </div>

      {/* Save bar */}
      {(dirty || status.error) && (
        <div>
          {dirty && invalid && <p className="mb-2 text-sm text-bad">{invalid}</p>}
          {status.error && <p role="alert" className="mb-2 text-sm text-bad">{status.error}</p>}
          {dirty && (
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { setName(ch.name); setMode(ch.mode); setRules(ch.rules); }}
                disabled={busy}
                className="h-11 rounded-xl border border-line font-medium hover:bg-surface-2 disabled:opacity-40"
              >
                Discard
              </button>
              <button
                onClick={() => onConfig(ch.id, draft)}
                disabled={!online || busy || !!invalid}
                className="h-11 rounded-xl bg-brand font-medium text-brand-ink hover:brightness-110 disabled:opacity-40"
              >
                {busy ? "Saving…" : "Save"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- rule editors ---------------- */

const inputCls = "h-10 w-full min-w-0 rounded-md border border-line bg-surface px-2 text-base";
const labelCls = "flex min-w-0 flex-col gap-1 text-xs text-mute";

function DailyEditor({ r, onChange }: { r: DailyRule; onChange: (r: DailyRule) => void }) {
  const ranged = r.from !== undefined || r.to !== undefined;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <label className={labelCls}>On at
          <input type="time" value={r.on} onChange={(e) => onChange({ ...r, on: e.target.value })} className={inputCls} />
        </label>
        <label className={labelCls}>Off at
          <input type="time" value={r.off} onChange={(e) => onChange({ ...r, off: e.target.value })} className={inputCls} />
        </label>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {DAYS.map((d) => {
          const active = !!(r.days & d.bit);
          return (
            <button
              key={d.bit}
              aria-pressed={active}
              onClick={() => onChange({ ...r, days: r.days ^ d.bit })}
              className={`h-8 min-w-0 rounded-md px-0 text-xs font-medium transition ${active ? "bg-brand text-brand-ink" : "bg-surface-2 text-mute hover:text-ink"}`}
            >
              {d.short}
            </button>
          );
        })}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={ranged}
          onChange={(e) => {
            const { from: _f, to: _t, ...rest } = r;
            void _f; void _t;
            onChange(e.target.checked ? { ...rest, from: "", to: "" } : rest);
          }}
          className="h-4 w-4 accent-[var(--brand)]"
        />
        Only between dates
      </label>
      {ranged && (
        <div className="grid grid-cols-2 gap-2">
          <label className={labelCls}>From date
            <input type="date" value={r.from ?? ""} onChange={(e) => onChange({ ...r, from: e.target.value })} className={inputCls} />
          </label>
          <label className={labelCls}>To date
            <input type="date" value={r.to ?? ""} onChange={(e) => onChange({ ...r, to: e.target.value })} className={inputCls} />
          </label>
        </div>
      )}
    </div>
  );
}

function OnceEditor({ r, onChange }: { r: OnceRule; onChange: (r: OnceRule) => void }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
      <label className={labelCls}>On at (date and time)
        <input type="datetime-local" step={1} value={r.start} onChange={(e) => onChange({ ...r, start: normDateTime(e.target.value) })} className={inputCls} />
      </label>
      <label className={labelCls}>Off at (date and time)
        <input type="datetime-local" step={1} value={r.end} onChange={(e) => onChange({ ...r, end: normDateTime(e.target.value) })} className={inputCls} />
      </label>
    </div>
  );
}

function CycleEditor({ r, onChange }: { r: CycleRule; onChange: (r: CycleRule) => void }) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <label className={labelCls}>Repeat every
          <DurationInput value={r.every} onChange={(every) => onChange({ ...r, every })} />
        </label>
        <label className={labelCls}>Stay on for
          <DurationInput value={r.for} onChange={(v) => onChange({ ...r, for: v })} />
        </label>
      </div>
      <label className={labelCls}>Starting from (date and time)
        <input type="datetime-local" step={1} value={r.start} onChange={(e) => onChange({ ...r, start: normDateTime(e.target.value) })} className={inputCls} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={r.until !== undefined}
          onChange={(e) => {
            const { until: _u, ...rest } = r;
            void _u;
            const end = new Date(); end.setDate(end.getDate() + 7); end.setSeconds(0, 0);
            onChange(e.target.checked ? { ...rest, until: toLocalDT(end) } : rest);
          }}
          className="h-4 w-4 accent-[var(--brand)]"
        />
        Stop at a date and time
      </label>
      {r.until !== undefined && (
        <label className={labelCls}>Stop at
          <input type="datetime-local" step={1} value={r.until} onChange={(e) => onChange({ ...r, until: normDateTime(e.target.value) })} className={inputCls} />
        </label>
      )}
    </div>
  );
}

/** Number + unit (seconds / minutes / hours / days), reported as seconds. */
function DurationInput({ value, onChange }: { value: number; onChange: (sec: number) => void }) {
  const init = splitSeconds(value);
  const [n, setN] = useState(String(init.n));
  const [unit, setUnit] = useState<UnitKey>(init.unit);
  const emit = (nStr: string, u: UnitKey) => {
    const v = Number(nStr);
    onChange(Number.isFinite(v) && v > 0 ? Math.round(v * unitSec(u)) : 0);
  };
  return (
    <span className="flex gap-1">
      <input
        type="number"
        min={1}
        inputMode="numeric"
        value={n}
        onChange={(e) => { setN(e.target.value); emit(e.target.value, unit); }}
        className="h-10 w-12 shrink-0 rounded-md border border-line bg-surface px-1.5 text-base text-ink"
      />
      <select
        value={unit}
        onChange={(e) => { const u = e.target.value as UnitKey; setUnit(u); emit(n, u); }}
        className="h-10 min-w-0 flex-1 rounded-md border border-line bg-surface px-1 text-base text-ink"
      >
        {UNITS.map((u) => <option key={u.key} value={u.key}>{u.label}</option>)}
      </select>
    </span>
  );
}
