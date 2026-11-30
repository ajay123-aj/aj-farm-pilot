"use client";

import { useState } from "react";
import type { Channel, ChannelMode, CycleRule, DailyRule, OnOff, OnceRule, ScheduleRule } from "@/lib/types";
import {
  DAYS, EVERY_DAY, MAX_RULES, NAME_MAX, UNITS, cleanName, describeRule, nextChange, normDateTime,
  sameRules, splitSeconds, unitSec, validateConfig, type UnitKey,
} from "@/lib/channels";
import { Card, Lamp } from "./ui";

const SLOT_COLORS = ["var(--bulb)", "#3b82f6", "#e5484d"];
export const slotColor = (id: number) => SLOT_COLORS[(id - 1) % SLOT_COLORS.length];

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

/* ---------------- top-row summary card ---------------- */

export function ChannelsSummary({
  channels, online, open, onOpen,
}: { channels: Channel[] | undefined; online: boolean; open: boolean; onOpen: (id: number) => void }) {
  const list = channels ?? [];
  const onCount = list.filter((c) => c.state === "ON").length;

  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Control LEDs</h2>
        <span className="text-sm text-mute">{list.length ? `${onCount} of ${list.length} on` : "3 slots"}</span>
      </div>

      <div className="mt-4 flex flex-1 flex-col gap-2">
        {list.length === 0 && (
          <p className="rounded-lg bg-surface-2 px-4 py-6 text-center text-sm text-mute">
            {online ? "Flash firmware 1.4 to get the 3 slots." : "Waiting for the board…"}
          </p>
        )}
        {list.map((c) => (
          <button
            key={c.id}
            onClick={() => onOpen(c.id)}
            className="group flex items-center gap-3 rounded-xl bg-surface-2 px-3.5 py-3 text-left transition hover:bg-line/60 focus-visible:outline-2 focus-visible:outline-brand"
          >
            <Lamp on={online && c.state === "ON"} color={slotColor(c.id)} size={18} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{c.name}</span>
              <span className="block text-xs text-mute">
                GPIO {c.pin} · {c.mode === "schedule" ? `Schedule (${c.rules?.length ?? 0} rules)` : "Manual"}
              </span>
            </span>
            <span className={`text-sm font-semibold ${c.state === "ON" ? "text-ok" : "text-mute"}`}>{c.state === "ON" ? "On" : "Off"}</span>
            <span className="text-mute transition group-hover:translate-x-0.5" aria-hidden>›</span>
          </button>
        ))}
      </div>

      {list.length > 0 && (
        <button onClick={() => onOpen(list[0].id)} className="mt-4 h-11 rounded-lg border border-line font-medium transition hover:bg-surface-2">
          {open ? "Controls open below ↓" : "Open controls and schedules"}
        </button>
      )}
    </Card>
  );
}

/* ---------------- full controls: one card per slot ---------------- */

export function ChannelsPanel({
  channels, online, selected, boardNow, timeSynced, status, onClose, onManual, onConfig,
}: {
  channels: Channel[];
  online: boolean;
  selected: number | null;
  boardNow: Date | null;
  timeSynced: boolean;
  status: Record<number, SlotStatus>;
  onClose: () => void;
  onManual: (id: number, state: OnOff) => void;
  onConfig: (id: number, cfg: ConfigPayload) => void;
}) {
  return (
    <section id="slots" className="scroll-mt-20 rounded-2xl border border-line bg-surface-2/60 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Control LED slots</h2>
          <p className="text-sm text-mute">
            {timeSynced && boardNow
              ? <>Board clock {boardNow.toTimeString().slice(0, 8)} IST. Schedules run on the board, even when this page is closed.</>
              : <span className="text-warn">Board clock not set yet. Schedules start once the board gets internet time.</span>}
          </p>
        </div>
        <button onClick={onClose} className="h-9 rounded-lg border border-line bg-surface px-3 text-sm font-medium hover:bg-surface-2">
          Close
        </button>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        {channels.map((c) => (
          <SlotEditor
            // Reset the draft whenever the board reports a different saved config
            key={`${c.id}|${c.mode}|${c.name}|${JSON.stringify(c.rules)}`}
            ch={{ ...c, rules: c.rules ?? [] }}
            online={online}
            highlighted={selected === c.id}
            boardNow={boardNow}
            status={status[c.id] ?? { pending: null, error: null }}
            onManual={onManual}
            onConfig={onConfig}
          />
        ))}
      </div>
    </section>
  );
}

function SlotEditor({
  ch, online, highlighted, boardNow, status, onManual, onConfig,
}: {
  ch: Channel;
  online: boolean;
  highlighted: boolean;
  boardNow: Date | null;
  status: SlotStatus;
  onManual: (id: number, state: OnOff) => void;
  onConfig: (id: number, cfg: ConfigPayload) => void;
}) {
  const [name, setName] = useState(ch.name);
  const [mode, setMode] = useState<ChannelMode>(ch.mode);
  const [rules, setRules] = useState<ScheduleRule[]>(ch.rules);

  const draft: ConfigPayload = { mode, name: cleanName(name, ch.id), rules };
  const dirty = !configMatches(ch, draft);
  const invalid = validateConfig(draft);
  const busy = !!status.pending;
  const isOn = ch.state === "ON";
  const now = boardNow ?? new Date();
  const next = ch.mode === "schedule" && boardNow ? nextChange(ch.rules, boardNow) : null;

  const pickMode = (m: ChannelMode) => {
    setMode(m);
    // Apply straight away when nothing else is being edited and the change is valid
    const cfg = { mode: m, name: ch.name, rules: ch.rules };
    if (!dirty && m !== ch.mode && !validateConfig(cfg)) onConfig(ch.id, cfg);
    if (m === "schedule" && rules.length === 0) setRules([newRule("daily", now)]);
  };

  const update = (i: number, r: ScheduleRule) => setRules((rs) => rs.map((x, k) => (k === i ? r : x)));
  const remove = (i: number) => setRules((rs) => rs.filter((_, k) => k !== i));
  const add = (type: ScheduleRule["type"]) => setRules((rs) => [...rs, newRule(type, now)]);

  return (
    <Card className={`flex flex-col transition ${highlighted ? "ring-2 ring-brand" : ""}`}>
      {/* Header: lamp + editable name */}
      <div className="flex items-center gap-3">
        <Lamp on={online && isOn} color={slotColor(ch.id)} size={26} />
        <input
          aria-label={`Slot ${ch.id} name`}
          value={name}
          maxLength={NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-lg font-semibold outline-none hover:border-line focus:border-brand"
        />
        <span className="shrink-0 text-sm text-mute">GPIO {ch.pin}</span>
      </div>

      <p className="mt-3 text-3xl font-semibold" style={{ color: isOn ? "var(--ok)" : undefined }}>
        {status.pending ?? (isOn ? "On" : "Off")}
      </p>

      {/* Mode switch */}
      <div role="radiogroup" aria-label="Mode" className="mt-4 grid grid-cols-2 rounded-lg bg-surface-2 p-1">
        {(["manual", "schedule"] as const).map((m) => (
          <button
            key={m}
            role="radio"
            aria-checked={mode === m}
            disabled={!online || busy}
            onClick={() => pickMode(m)}
            className={`h-10 rounded-md text-sm font-medium transition disabled:opacity-50 ${mode === m ? "bg-surface shadow-sm" : "text-mute hover:text-ink"}`}
          >
            {m === "manual" ? "Manual" : "Schedule"}
          </button>
        ))}
      </div>

      {/* Manual controls */}
      {ch.mode === "manual" && mode === "manual" && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            onClick={() => onManual(ch.id, "ON")}
            disabled={!online || busy || isOn}
            className="h-12 rounded-lg bg-brand font-medium text-brand-ink transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Turn on
          </button>
          <button
            onClick={() => onManual(ch.id, "OFF")}
            disabled={!online || busy || !isOn}
            className="h-12 rounded-lg border border-line bg-surface font-medium transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Turn off
          </button>
        </div>
      )}

      {ch.mode === "schedule" && (
        <p className="mt-4 rounded-lg bg-surface-2 px-3.5 py-2.5 text-sm">
          Running on schedule.{" "}
          {next ? <>Turns <b>{next.on ? "on" : "off"}</b> {whenLabel(next.at, boardNow!)}.</> : <span className="text-mute">No upcoming change.</span>}
        </p>
      )}

      {/* Rules */}
      <div className="mt-5 border-t border-line pt-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-medium">Schedule rules</h3>
          <span className="text-xs text-mute">{rules.length} of {MAX_RULES}</span>
        </div>
        {rules.length === 0 && <p className="mb-2 text-sm text-mute">No rules yet. Add one below to use schedule mode.</p>}

        <ul className="space-y-3">
          {rules.map((r, i) => (
            <li key={i} className="rounded-lg border border-line p-3">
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
          {([["daily", "Daily times"], ["once", "One time (date)"], ["cycle", "Repeat every…"]] as const).map(([t, label]) => (
            <button
              key={t}
              onClick={() => add(t)}
              disabled={rules.length >= MAX_RULES}
              className="h-11 rounded-lg border border-dashed border-line px-1 text-xs font-medium text-mute transition hover:border-brand hover:text-ink disabled:opacity-40 sm:text-sm"
            >
              + {label}
            </button>
          ))}
        </div>
      </div>

      {/* Save bar */}
      <div className="mt-auto pt-4">
        {dirty && invalid && <p className="mb-2 text-sm text-bad">{invalid}</p>}
        {status.error && <p role="alert" className="mb-2 text-sm text-bad">{status.error}</p>}
        {dirty && (
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => { setName(ch.name); setMode(ch.mode); setRules(ch.rules); }}
              disabled={busy}
              className="h-11 rounded-lg border border-line font-medium hover:bg-surface-2 disabled:opacity-40"
            >
              Discard
            </button>
            <button
              onClick={() => onConfig(ch.id, draft)}
              disabled={!online || busy || !!invalid}
              className="h-11 rounded-lg bg-brand font-medium text-brand-ink hover:brightness-110 disabled:opacity-40"
            >
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ---------------- rule editors ---------------- */

const inputCls = "h-10 w-full rounded-md border border-line bg-surface px-2 text-base";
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
      <div className="flex flex-wrap gap-1">
        {DAYS.map((d) => {
          const active = !!(r.days & d.bit);
          return (
            <button
              key={d.bit}
              aria-pressed={active}
              onClick={() => onChange({ ...r, days: r.days ^ d.bit })}
              className={`h-8 min-w-10 rounded-md px-1.5 text-xs font-medium transition ${active ? "bg-brand text-brand-ink" : "bg-surface-2 text-mute hover:text-ink"}`}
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
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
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
        className="h-10 w-16 shrink-0 rounded-md border border-line bg-surface px-2 text-base text-ink"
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
