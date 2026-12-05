"use client";

import { useState, type ReactNode } from "react";
import type { AutomationInput, AutomationSettings, DeviceInfo } from "@/lib/types";
import { automationInput, sameAutomation, validateAutomation } from "@/lib/channels";
import { useBoardApi } from "./board-context";
import { Card, CardHead, Empty, IconDrop, IconLeafSave, IconPlug, Switch, TankGlyph, toneColor, type Tone } from "./ui";

const CMD_TIMEOUT_MS = 6_000;

/* ---------------- tank level ---------------- */

export function TankCard({ className = "", info, online }: { className?: string; info: DeviceInfo | null; online: boolean }) {
  const tank = info?.tank;
  const auto = info?.automation;
  const pct = tank?.ok && tank.percent >= 0 ? tank.percent : null;
  const tone: Tone = !online || pct === null ? "idle"
    : auto && pct < auto.drip.dryRun ? "bad"
      : auto && pct <= auto.fill.start ? "warn" : "ok";
  const label = !info ? "Waiting for board"
    : !tank ? "Needs firmware 2.0"
      : !tank.ok ? "No reading from the sensor"
        : auto && pct! >= auto.fill.stop ? "Full"
          : auto && pct! < auto.drip.dryRun ? "Too low for drip"
            : auto && pct! <= auto.fill.start ? "Low, needs filling" : "Normal";

  return (
    <Card className={`flex flex-col ${className}`}>
      <CardHead title="Water tank" icon={<IconDrop />} right={<span className="shrink-0 text-xs text-mute">GPIO 4 / 36</span>} />
      <div className="flex items-center gap-5">
        <TankGlyph level={pct === null ? null : pct / 100} />
        <div className="min-w-0 flex-1">
          <p className="text-4xl font-semibold tabular-nums tracking-tight" style={{ color: pct !== null ? toneColor[tone] : undefined }}>
            {pct !== null ? `${pct}%` : "—"}
          </p>
          <p className="font-medium">{label}</p>
          {tank?.ok && (
            <p className="mt-1 text-xs text-mute">
              {tank.litres ? `≈ ${tank.litres.toLocaleString("en-IN")} L · ` : ""}{tank.distanceCm.toFixed(0)} cm from sensor
            </p>
          )}
          {tank && !tank.ok && online && (
            <p className="mt-1 text-xs text-warn">Check the sensor wiring and the 1k/2k divider on Echo. Level mode keeps the fill pump off.</p>
          )}
        </div>
      </div>
      {auto && (
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
          <Mini label="Drip stops" value={`< ${auto.drip.dryRun}%`} />
          <Mini label="Fill starts" value={`≤ ${auto.fill.start}%`} />
          <Mini label="Fill stops" value={`≥ ${auto.fill.stop}%`} />
        </div>
      )}
    </Card>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-2 py-2">
      <p className="text-mute">{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/* ---------------- mains / light available ---------------- */

export function GridCard({ className = "", info, online }: { className?: string; info: DeviceInfo | null; online: boolean }) {
  const grid = info?.grid;
  const on = online && !!grid?.present;
  const color = on ? "var(--bulb)" : "var(--mute)";
  return (
    <Card className={`relative flex flex-col overflow-hidden ${className}`}>
      <span
        aria-hidden
        className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full transition-opacity duration-700"
        style={{ background: "radial-gradient(circle, var(--bulb), transparent 70%)", opacity: on ? 0.22 : 0 }}
      />
      <CardHead title="Light (mains)" icon={<IconPlug />} right={<span className="text-xs text-mute">ZMPT101B · GPIO {grid?.pin ?? 35}</span>} />
      <div className="relative flex items-center gap-4">
        <span
          className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border-2 transition"
          style={{ borderColor: color, color, boxShadow: on ? "0 0 24px var(--bulb)" : "none" }}
        >
          <svg width="30" height="30" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
            <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="text-2xl font-semibold tracking-tight" style={{ color: grid ? (on ? "var(--ok)" : "var(--bad)") : undefined }}>
            {!info ? "—" : !grid ? "No sensor data" : grid.present ? "Light is ON" : "Light is OFF"}
          </p>
          <p className="text-sm text-mute">
            {!grid ? (info ? "Needs firmware 2.0" : "Waiting for the board")
              : grid.present ? `≈ ${grid.volts} V AC · battery can charge` : "Power cut · running on battery"}
          </p>
        </div>
      </div>
      {grid && (
        <p className="relative mt-4 text-xs text-mute">
          Sensor {grid.rmsMv} mV RMS. If the voltage looks wrong, set <code className="font-mono">GRID_VOLTS_PER_MV</code> = multimeter volts ÷ {grid.rmsMv || "mV"}.
        </p>
      )}
    </Card>
  );
}

/* ---------------- power saving + water settings ---------------- */

type Pending = { target: AutomationInput; at: number } | null;

function useAutomationSender(onUnauthorized: () => void) {
  const api = useBoardApi();
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(target: AutomationInput) {
    setPending({ target, at: Date.now() });
    setError(null);
    try {
      const res = await fetch(api("/automation"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target),
      });
      if (res.status === 401) { setPending(null); onUnauthorized(); return; }
      if (!res.ok) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(error || `Request failed (${res.status})`);
      }
    } catch (e) {
      setPending(null);
      setError((e as Error).message);
    }
  }
  return { pending, error, send };
}

/** "Saving…" until the board reports the new settings, error after a timeout. No effects needed. */
function pendingState(p: Pending, current: AutomationInput | null, now: number) {
  if (!p) return { busy: false, timedOut: false };
  if (current && sameAutomation(current, p.target)) return { busy: false, timedOut: false };
  return { busy: now - p.at < CMD_TIMEOUT_MS, timedOut: now - p.at >= CMD_TIMEOUT_MS };
}

export function PowerSavingCard({
  className = "", info, online, now, onUnauthorized,
}: { className?: string; info: DeviceInfo | null; online: boolean; now: number; onUnauthorized: () => void }) {
  const auto = info?.automation;
  const bat = info?.battery;
  const current = auto ? automationInput(auto) : null;
  const { pending, error, send } = useAutomationSender(onUnauthorized);
  const { busy, timedOut } = pendingState(pending, current, now);
  const ps = auto?.powerSaving;
  const shownEnabled = busy && pending ? pending.target.ps : !!ps?.enabled;

  return (
    <Card className={`flex flex-col ${className}`}>
      <CardHead
        title="Power saving"
        icon={<IconLeafSave />}
        right={
          <Switch
            checked={shownEnabled}
            disabled={!online || !current || busy}
            label={shownEnabled ? "Turn power saving off" : "Turn power saving on"}
            onChange={(v) => current && send({ ...current, ps: v })}
          />
        }
      />
      {!auto ? <Empty>{info ? "Needs firmware 2.0" : undefined}</Empty> : (
        <>
          <div className={`rounded-2xl px-4 py-3 text-sm ${ps!.active ? "bg-warn/12 text-warn" : "bg-surface-2"}`}>
            {!ps!.enabled
              ? "Off. Pumps run whatever the battery level."
              : ps!.active
                ? <><b>Active</b>: battery at {bat?.percent ?? "?"}%. Both pumps are held off. Only the ESP32, router and sensors use power. They come back at {ps!.resume}% or when charging.</>
                : <>Armed. If the battery drops to <b>{ps!.limit}%</b> both pumps stop until it is back at {ps!.resume}% or charging.</>}
          </div>
          <LimitSlider
            key={`${ps!.limit}|${ps!.resume}`}
            limit={ps!.limit}
            resume={ps!.resume}
            disabled={!online || busy}
            onSave={(limit, resume) => current && send({ ...current, psLimit: limit, psResume: resume })}
          />
        </>
      )}
      {busy && <p className="mt-2 text-sm text-mute">Saving…</p>}
      {(error || timedOut) && <p role="alert" className="mt-2 text-sm text-bad">{error ?? "The board did not confirm the change. Check that it is online."}</p>}
    </Card>
  );
}

/** One switch: pumps ignore the tank-level and battery guards and just follow schedule / manual. */
export function SensorBypassCard({
  className = "", info, online, now, onUnauthorized,
}: { className?: string; info: DeviceInfo | null; online: boolean; now: number; onUnauthorized: () => void }) {
  const auto = info?.automation;
  const current = auto ? automationInput(auto) : null;
  const supported = auto?.bypass !== undefined;
  const { pending, error, send } = useAutomationSender(onUnauthorized);
  const { busy, timedOut } = pendingState(pending, current, now);
  const on = busy && pending ? pending.target.bypass : !!auto?.bypass;

  return (
    <Card className={`flex flex-col ${className}`}>
      <CardHead
        title="Sensor bypass"
        icon={<IconDrop />}
        right={
          <Switch
            checked={on}
            disabled={!online || !current || !supported || busy}
            label={on ? "Turn sensor bypass off" : "Turn sensor bypass on"}
            onChange={(v) => current && send({ ...current, bypass: v })}
          />
        }
      />
      <div className={`rounded-2xl px-4 py-3 text-sm ${on ? "bg-warn/12 text-warn" : "bg-surface-2"}`}>
        {!auto ? (info ? "Needs firmware 2.0" : "Waiting for the board")
          : !supported ? "Flash the latest firmware to use the sensor bypass."
            : on
              ? <><b>On</b>: both pumps follow their schedule or switch only. Tank level and battery are <b>not</b> checked, so the drip pump can run dry and the fill pump can overflow.</>
              : "Off. Pumps stop on low tank, full tank and power saving."}
      </div>
      {on && <p className="mt-2 text-xs text-mute">The fill pump still rests after its max run time. Level mode still needs the tank sensor.</p>}
      {busy && <p className="mt-2 text-sm text-mute">Saving…</p>}
      {(error || timedOut) && <p role="alert" className="mt-2 text-sm text-bad">{error ?? "The board did not confirm the change. Check that it is online."}</p>}
    </Card>
  );
}

function LimitSlider({ limit, resume, disabled, onSave }: { limit: number; resume: number; disabled: boolean; onSave: (l: number, r: number) => void }) {
  const [l, setL] = useState(limit);
  const gap = Math.max(0, resume - limit);
  const r = Math.min(100, l + gap);
  const dirty = l !== limit;
  return (
    <div className="mt-4">
      <label className="flex items-center justify-between text-sm">
        <span className="text-mute">Stop pumps at battery</span>
        <b className="tabular-nums">{l}%</b>
      </label>
      <input
        type="range" min={5} max={90} step={5} value={l} disabled={disabled}
        onChange={(e) => setL(Number(e.target.value))}
        className="mt-2 w-full accent-[var(--brand)]"
        aria-label="Power saving battery limit"
      />
      <p className="mt-1 text-xs text-mute">Pumps allowed again at {r}%.</p>
      {dirty && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={() => setL(limit)} disabled={disabled} className="h-10 rounded-xl border border-line text-sm font-medium hover:bg-surface-2 disabled:opacity-40">Discard</button>
          <button onClick={() => onSave(l, r)} disabled={disabled} className="h-10 rounded-xl bg-brand text-sm font-medium text-brand-ink hover:brightness-110 disabled:opacity-40">Save limit</button>
        </div>
      )}
    </div>
  );
}

export function WaterSettingsCard({
  className = "", info, online, now, onUnauthorized,
}: { className?: string; info: DeviceInfo | null; online: boolean; now: number; onUnauthorized: () => void }) {
  const auto = info?.automation;
  return (
    <Card className={className}>
      <CardHead title="Water settings" icon={<IconDrop />} />
      {!auto ? <Empty>{info ? "Needs firmware 2.0" : undefined}</Empty> : (
        <WaterSettingsForm
          key={JSON.stringify(automationInput(auto))}
          auto={auto}
          tankCm={info?.tank?.ok ? info.tank.distanceCm : null}
          online={online}
          now={now}
          onUnauthorized={onUnauthorized}
        />
      )}
    </Card>
  );
}

function WaterSettingsForm({
  auto, tankCm, online, now, onUnauthorized,
}: { auto: AutomationSettings; tankCm: number | null; online: boolean; now: number; onUnauthorized: () => void }) {
  const saved = automationInput(auto);
  const [d, setD] = useState<AutomationInput>(saved);
  const { pending, error, send } = useAutomationSender(onUnauthorized);
  const { busy, timedOut } = pendingState(pending, saved, now);
  const dirty = !sameAutomation(d, saved);
  const invalid = validateAutomation(d);
  const set = (k: keyof AutomationInput) => (v: number) => setD((x) => ({ ...x, [k]: v }));

  return (
    <div className="space-y-5">
      <Group title="Tank size" hint="Measure from the bottom of the sensor. Keep the full line at least 25 cm below the sensor.">
        <Num label="Sensor → tank bottom" unit="cm" value={d.tankEmpty} onChange={set("tankEmpty")}
          action={tankCm !== null ? { label: `Use now (${tankCm.toFixed(0)})`, run: () => set("tankEmpty")(Math.round(tankCm)) } : undefined} />
        <Num label="Sensor → full line" unit="cm" value={d.tankFull} onChange={set("tankFull")}
          action={tankCm !== null ? { label: `Use now (${tankCm.toFixed(0)})`, run: () => set("tankFull")(Math.round(tankCm)) } : undefined} />
        <Num label="Tank size (0 = hide)" unit="L" value={d.tankL} onChange={set("tankL")} />
      </Group>

      <Group title="Tank fill pump (well)" hint="Level mode starts the pump at the start %. In every mode it stops at the stop % so the tank never overflows.">
        <Num label="Start filling at" unit="%" value={d.fillStart} onChange={set("fillStart")} />
        <Num label="Stop at" unit="%" value={d.fillStop} onChange={set("fillStop")} />
        <Num label="Max run (0 = no limit)" unit="min" value={d.fillMax} onChange={set("fillMax")} />
        <Num label="Rest after max run" unit="min" value={d.fillRest} onChange={set("fillRest")} />
      </Group>

      <Group title="Drip pump" hint="The drip pump won't run below this level, so it never runs dry.">
        <Num label="Stop below" unit="%" value={d.dryRun} onChange={set("dryRun")} />
      </Group>

      {(dirty || error || timedOut || busy) && (
        <div>
          {dirty && invalid && <p className="mb-2 text-sm text-bad">{invalid}</p>}
          {(error || timedOut) && <p role="alert" className="mb-2 text-sm text-bad">{error ?? "The board did not confirm the change. Check that it is online."}</p>}
          {(dirty || busy) && (
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setD(saved)} disabled={busy} className="h-11 rounded-xl border border-line font-medium hover:bg-surface-2 disabled:opacity-40">Discard</button>
              <button onClick={() => send({ ...d, ps: saved.ps, bypass: saved.bypass })} disabled={!online || busy || !!invalid}
                className="h-11 rounded-xl bg-brand font-medium text-brand-ink hover:brightness-110 disabled:opacity-40">
                {busy ? "Saving…" : "Save"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{title}</legend>
      <p className="mb-2 text-xs text-mute">{hint}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function Num({
  label, unit, value, onChange, action,
}: { label: string; unit: string; value: number; onChange: (v: number) => void; action?: { label: string; run: () => void } }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs text-mute">
      <span className="flex items-center justify-between gap-2">
        {label}
        {action && <button type="button" onClick={action.run} className="font-medium text-brand hover:underline">{action.label}</button>}
      </span>
      <span className="flex h-10 items-center rounded-md border border-line bg-surface focus-within:border-brand">
        <input
          type="number" inputMode="numeric" value={Number.isFinite(value) ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? NaN : Math.round(Number(e.target.value)))}
          className="h-full w-full min-w-0 bg-transparent px-2 text-base text-ink outline-none"
        />
        <span className="pr-2 text-sm">{unit}</span>
      </span>
    </label>
  );
}
