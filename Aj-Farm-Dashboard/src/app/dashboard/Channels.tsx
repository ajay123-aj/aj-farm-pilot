"use client";

import { useState } from "react";
import type { Channel, ChannelMode, OnOff, ScheduleWindow } from "@/lib/types";
import { DAYS, EVERY_DAY, MAX_WINDOWS, NAME_MAX, cleanName, daysLabel, toMin, validateConfig, windowMinutes } from "@/lib/channels";
import { Card, Lamp } from "./ui";

const SLOT_COLORS = ["var(--bulb)", "#3b82f6", "#e5484d"];
export const slotColor = (id: number) => SLOT_COLORS[(id - 1) % SLOT_COLORS.length];

export type SlotStatus = { pending: string | null; error: string | null };
export type ConfigPayload = { mode: ChannelMode; name: string; windows: ScheduleWindow[] };

/* ---------------- schedule maths (same rules as the firmware) ---------------- */

function wants(windows: ScheduleWindow[], wday: number, minute: number): boolean {
  const today = 1 << wday;
  const yesterday = 1 << ((wday + 6) % 7);
  return windows.some((w) => {
    const on = toMin(w.on), off = toMin(w.off);
    if (on === off) return false;
    if (on < off) return !!(w.days & today) && minute >= on && minute < off;
    return (!!(w.days & today) && minute >= on) || (!!(w.days & yesterday) && minute < off);
  });
}

/** Next time the schedule flips the output, looking up to a week ahead. */
function nextChange(windows: ScheduleWindow[], now: Date): { on: boolean; at: Date } | null {
  if (!windows.length) return null;
  const start = new Date(now);
  start.setSeconds(0, 0);
  const current = wants(windows, start.getDay(), start.getHours() * 60 + start.getMinutes());
  const t = new Date(start);
  for (let i = 1; i <= 7 * 1440; i++) {
    t.setMinutes(t.getMinutes() + 1);
    const s = wants(windows, t.getDay(), t.getHours() * 60 + t.getMinutes());
    if (s !== current) return { on: s, at: new Date(t) };
  }
  return null;
}

function whenLabel(at: Date, now: Date): string {
  const hm = at.toTimeString().slice(0, 5);
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return `today ${hm}`;
  if (days === 1) return `tomorrow ${hm}`;
  return `${DAYS[at.getDay()].short} ${hm}`;
}

const sameWindows = (a: ScheduleWindow[], b: ScheduleWindow[]) =>
  a.length === b.length && a.every((w, i) => w.on === b[i].on && w.off === b[i].off && w.days === b[i].days);

export const configMatches = (ch: Channel, cfg: ConfigPayload) =>
  ch.mode === cfg.mode && ch.name === cfg.name && sameWindows(ch.windows, cfg.windows);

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
            {online ? "Flash firmware 1.3 to get the 3 slots." : "Waiting for the board…"}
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
                GPIO {c.pin} · {c.mode === "schedule" ? `Schedule (${c.windows.length})` : "Manual"}
              </span>
            </span>
            <span className={`text-sm font-semibold ${c.state === "ON" ? "text-ok" : "text-mute"}`}>{c.state === "ON" ? "On" : "Off"}</span>
            <span className="text-mute transition group-hover:translate-x-0.5" aria-hidden>›</span>
          </button>
        ))}
      </div>

      {list.length > 0 && (
        <button
          onClick={() => onOpen(list[0].id)}
          className="mt-4 h-11 rounded-lg border border-line font-medium transition hover:bg-surface-2"
        >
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
              ? <>Board clock {boardNow.toTimeString().slice(0, 5)} IST. Schedules run on the board, even when this page is closed.</>
              : <span className="text-warn">Board clock not set yet. Schedules start once the board gets internet time.</span>}
          </p>
        </div>
        <button onClick={onClose} className="h-9 rounded-lg border border-line bg-surface px-3 text-sm font-medium hover:bg-surface-2">
          Close
        </button>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {channels.map((c) => (
          <SlotEditor
            // Reset the draft whenever the board reports a different saved config
            key={`${c.id}|${c.mode}|${c.name}|${JSON.stringify(c.windows)}`}
            ch={c}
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
  const [windows, setWindows] = useState<ScheduleWindow[]>(ch.windows);

  const draft: ConfigPayload = { mode, name: cleanName(name, ch.id), windows };
  const dirty = !configMatches(ch, draft);
  const invalid = validateConfig(draft);
  const busy = !!status.pending;
  const isOn = ch.state === "ON";
  const color = slotColor(ch.id);
  const next = ch.mode === "schedule" && boardNow ? nextChange(ch.windows, boardNow) : null;

  const pickMode = (m: ChannelMode) => {
    setMode(m);
    // Apply straight away when nothing else is being edited and the change is valid
    const cfg = { mode: m, name: ch.name, windows: ch.windows };
    if (!dirty && m !== ch.mode && !validateConfig(cfg)) onConfig(ch.id, cfg);
    if (m === "schedule" && windows.length === 0) {
      setWindows([{ on: "06:00", off: "06:30", days: EVERY_DAY }]);
    }
  };

  const updateWindow = (i: number, patch: Partial<ScheduleWindow>) =>
    setWindows((ws) => ws.map((w, k) => (k === i ? { ...w, ...patch } : w)));

  return (
    <Card className={`flex flex-col transition ${highlighted ? "ring-2 ring-brand" : ""}`}>
      {/* Header: lamp + editable name */}
      <div className="flex items-center gap-3">
        <Lamp on={online && isOn} color={color} size={26} />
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
            className={`h-10 rounded-md text-sm font-medium transition disabled:opacity-50 ${
              mode === m ? "bg-surface shadow-sm" : "text-mute hover:text-ink"
            }`}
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

      {/* Schedule editor */}
      <div className="mt-5 border-t border-line pt-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-medium">On/off times</h3>
          <span className="text-xs text-mute">{windows.length} of {MAX_WINDOWS}</span>
        </div>

        {windows.length === 0 && <p className="mb-2 text-sm text-mute">No times set. Add one to use schedule mode.</p>}

        <ul className="space-y-3">
          {windows.map((w, i) => (
            <li key={i} className="rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-sm">
                  <span className="text-mute">On</span>
                  <input type="time" value={w.on} onChange={(e) => updateWindow(i, { on: e.target.value })}
                    className="h-10 rounded-md border border-line bg-surface px-2 text-base" />
                </label>
                <label className="flex items-center gap-1.5 text-sm">
                  <span className="text-mute">Off</span>
                  <input type="time" value={w.off} onChange={(e) => updateWindow(i, { off: e.target.value })}
                    className="h-10 rounded-md border border-line bg-surface px-2 text-base" />
                </label>
                <button
                  onClick={() => setWindows((ws) => ws.filter((_, k) => k !== i))}
                  aria-label={`Remove time ${i + 1}`}
                  className="ml-auto h-9 w-9 rounded-md text-mute hover:bg-bad/10 hover:text-bad"
                >
                  ✕
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {DAYS.map((d) => {
                  const active = !!(w.days & d.bit);
                  return (
                    <button
                      key={d.bit}
                      aria-pressed={active}
                      onClick={() => updateWindow(i, { days: w.days ^ d.bit })}
                      className={`h-8 min-w-10 rounded-md px-1.5 text-xs font-medium transition ${
                        active ? "bg-brand text-brand-ink" : "bg-surface-2 text-mute hover:text-ink"
                      }`}
                    >
                      {d.short}
                    </button>
                  );
                })}
              </div>
              {/^\d\d:\d\d$/.test(w.on) && /^\d\d:\d\d$/.test(w.off) && w.on !== w.off && (
                <p className="mt-1.5 text-xs text-mute">
                  {daysLabel(w.days)} · {Math.floor(windowMinutes(w) / 60) ? `${Math.floor(windowMinutes(w) / 60)} h ` : ""}
                  {windowMinutes(w) % 60 ? `${windowMinutes(w) % 60} min` : ""}
                  {toMin(w.off) < toMin(w.on) ? " · runs past midnight" : ""}
                </p>
              )}
            </li>
          ))}
        </ul>

        <button
          onClick={() => setWindows((ws) => [...ws, { on: "18:00", off: "18:30", days: EVERY_DAY }])}
          disabled={windows.length >= MAX_WINDOWS}
          className="mt-3 h-10 w-full rounded-lg border border-dashed border-line text-sm font-medium text-mute transition hover:border-brand hover:text-ink disabled:opacity-40"
        >
          + Add on/off time
        </button>
      </div>

      {/* Save bar */}
      <div className="mt-auto pt-4">
        {dirty && invalid && <p className="mb-2 text-sm text-bad">{invalid}</p>}
        {status.error && <p role="alert" className="mb-2 text-sm text-bad">{status.error}</p>}
        {dirty && (
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => { setName(ch.name); setMode(ch.mode); setWindows(ch.windows); }}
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
