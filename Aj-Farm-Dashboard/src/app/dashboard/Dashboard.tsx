"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { LedState, Snapshot } from "@/lib/types";
import { logout } from "../login/actions";
import { ago, bytes, duration, signal } from "./format";

const STALE_MS = 35_000;      // board reports every 10 s; 3+ missed reports = stale
const CMD_TIMEOUT_MS = 5_000; // how long to wait for the board to confirm an LED change

type Tone = "ok" | "warn" | "bad" | "idle";

export function Dashboard({ user, initial }: { user: string; initial: Snapshot }) {
  const [snap, setSnap] = useState<Snapshot>(initial);
  const [live, setLive] = useState<"connecting" | "live" | "lost">("connecting");
  const [now, setNow] = useState(() => initial.serverTime);
  const [pending, setPending] = useState<LedState | null>(null);
  const [cmdError, setCmdError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<LedState | null>(null);
  const router = useRouter();

  const clearPending = () => {
    pendingRef.current = null;
    setPending(null);
    if (timer.current) clearTimeout(timer.current);
  };

  // Live updates from the server (Server-Sent Events)
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onopen = () => setLive("live");
    es.onmessage = (e) => {
      const next = JSON.parse(e.data) as Snapshot;
      setSnap(next);
      setLive("live");
      // The board confirmed the state we asked for
      if (pendingRef.current && next.device.led === pendingRef.current) clearPending();
    };
    es.onerror = () => setLive("lost"); // EventSource retries on its own
    return () => es.close();
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const { broker, device } = snap;
  const info = device.info;
  const fresh = device.infoAt !== null && now - device.infoAt < STALE_MS;
  const online = device.status === "online" && broker.connected;
  const deviceTone: Tone = !broker.connected ? "idle" : online ? (fresh ? "ok" : "warn") : device.status === "offline" ? "bad" : "idle";
  const deviceLabel = !broker.connected
    ? "Unknown"
    : online
      ? fresh ? "Online" : "Online, no recent data"
      : device.status === "offline" ? "Offline" : "Waiting for board";

  const canControl = broker.connected && online;

  const sendLed = useCallback(async (state: LedState) => {
    setCmdError(null);
    setPending(state);
    pendingRef.current = state;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      pendingRef.current = null;
      setPending(null);
      setCmdError("The board did not confirm the change. Check that it is online.");
    }, CMD_TIMEOUT_MS);

    try {
      const res = await fetch("/api/led", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state }),
      });
      if (res.status === 401) {
        clearPending();
        router.push("/login?next=/dashboard");
        return;
      }
      if (!res.ok) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(error || `Request failed (${res.status})`);
      }
    } catch (e) {
      clearPending();
      setCmdError((e as Error).message);
    }
  }, [router]);

  const ledOn = device.led === "ON";
  const sig = info ? signal(info.wifi.rssi) : null;
  const sinceInfo = device.infoAt ? (now - device.infoAt) / 1000 : 0;

  return (
    <div className="flex-1">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 font-semibold">
            <span className="text-brand"><Leaf /></span>
            AJ Farm Dashboard
          </div>
          <div className="order-3 flex w-full flex-wrap items-center gap-2 sm:order-none sm:ml-4 sm:w-auto">
            <Pill tone={broker.connected ? "ok" : "bad"}>
              Broker {broker.connected ? "connected" : "disconnected"}
            </Pill>
            <Pill tone={live === "live" ? "ok" : live === "lost" ? "warn" : "idle"}>
              {live === "live" ? "Live" : live === "lost" ? "Reconnecting…" : "Connecting…"}
            </Pill>
          </div>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-mute sm:inline">Signed in as <b className="text-ink">{user}</b></span>
            <form action={logout}>
              <button className="h-9 rounded-lg border border-line px-3 font-medium hover:bg-surface-2">Sign out</button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
        {!broker.connected && (
          <Banner tone="bad">
            The dashboard can&apos;t reach the MQTT broker at <code className="font-mono">{broker.url}</code>
            {broker.error ? <> ({broker.error})</> : null}. Check that the broker is running and that <code className="font-mono">MQTT_URL</code> in <code className="font-mono">.env.local</code> is right. Retrying every 3 s.
          </Banner>
        )}

        {/* Top row: device status + LED control */}
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm text-mute">{info?.device.name ?? "AJ Farm Pilot"}</p>
                <h1 className="mt-1 flex items-center gap-3 text-4xl font-semibold tracking-tight">
                  <Dot tone={deviceTone} big />
                  {deviceLabel}
                </h1>
                <p className="mt-2 text-mute">
                  Last report {ago(device.infoAt, now)}
                  {info ? <> · firmware {info.device.firmware}</> : null}
                </p>
              </div>
              {info && (
                <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-right">
                  <Stat label="Uptime" value={duration(info.device.uptimeSec + (fresh ? sinceInfo : 0))} />
                  <Stat label="Signal" value={`${info.wifi.rssi} dBm`} />
                </div>
              )}
            </div>

            {/* The three LEDs on the board */}
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <BoardLed pin={18} name="WiFi LED" on={online} note={online ? "WiFi connected" : "Unknown / off"} color="var(--ok)" />
              <BoardLed pin={19} name="MQTT LED" on={online} note={online ? "MQTT connected" : "Unknown / off"} color="#3b82f6" />
              <BoardLed pin={info?.led.pin ?? 23} name="Control LED" on={ledOn && online} note={device.led ? `Board says ${device.led}` : "No state yet"} color="var(--bulb)" />
            </div>

            {!info && broker.connected && (
              <p className="mt-5 rounded-lg bg-surface-2 px-4 py-3 text-sm text-mute">
                No report from the board yet. Flash firmware 1.1 to the ESP32 and make sure it uses the same broker and topic base
                (<code className="font-mono">{snap.topics.info}</code>).
              </p>
            )}
          </Card>

          {/* LED control */}
          <Card className="flex flex-col">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Control LED</h2>
              <span className="text-sm text-mute">GPIO {info?.led.pin ?? 23}</span>
            </div>

            <div className="my-4 flex flex-1 items-center justify-center">
              <Bulb on={ledOn && online} />
            </div>

            <p className="text-center text-2xl font-semibold">
              {pending ? `Turning ${pending.toLowerCase()}…` : device.led ? (ledOn ? "On" : "Off") : "Unknown"}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={() => sendLed("ON")}
                disabled={!canControl || pending !== null || ledOn}
                className="h-12 rounded-lg bg-brand font-medium text-brand-ink transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Turn on
              </button>
              <button
                onClick={() => sendLed("OFF")}
                disabled={!canControl || pending !== null || device.led === "OFF"}
                className="h-12 rounded-lg border border-line bg-surface font-medium transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Turn off
              </button>
            </div>
            {!canControl && <p className="mt-3 text-center text-sm text-mute">Control is available when the board is online.</p>}
            {cmdError && <p role="alert" className="mt-3 text-center text-sm text-bad">{cmdError}</p>}
          </Card>
        </div>

        {/* Details */}
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <Card>
            <CardHead title="WiFi" right={info ? <span className="font-mono text-sm">{info.wifi.ssid}</span> : null} />
            {info && sig ? (
              <>
                <div className="mb-4 flex items-end gap-4">
                  <Bars n={sig.bars} tone={sig.tone} />
                  <div>
                    <p className="text-2xl font-semibold">{sig.label}</p>
                    <p className="text-sm text-mute">{info.wifi.rssi} dBm · channel {info.wifi.channel}</p>
                  </div>
                </div>
                <Rows rows={[
                  ["IP address", info.wifi.ip],
                  ["Gateway", info.wifi.gateway],
                  ["Subnet mask", info.wifi.subnet],
                  ["DNS", info.wifi.dns],
                  ["MAC address", info.wifi.mac],
                  ["Access point", info.wifi.bssid],
                  ["Hostname", info.wifi.hostname],
                ]} />
              </>
            ) : <Empty />}
          </Card>

          <Card>
            <CardHead title="MQTT" />
            <p className="mb-2 text-sm font-medium text-mute">Board</p>
            {info ? (
              <Rows rows={[
                ["Broker", `${info.mqtt.broker}:${info.mqtt.port}`],
                ["Client ID", info.mqtt.clientId],
                ["Connected for", duration(info.mqtt.connectedSec + (fresh ? sinceInfo : 0))],
                ["Connections since boot", String(info.mqtt.connectCount)],
              ]} />
            ) : <Empty />}
            <p className="mb-2 mt-5 text-sm font-medium text-mute">Dashboard</p>
            <Rows rows={[
              ["Broker", broker.url],
              ["Status", broker.connected ? "Connected" : "Disconnected"],
              ["Connected for", broker.since ? duration((now - broker.since) / 1000) : "—"],
            ]} />
          </Card>

          <Card className="md:col-span-2 xl:col-span-1">
            <CardHead title="Device" />
            {info ? (
              <Rows rows={[
                ["Chip", `${info.device.chip} @ ${info.device.cpuMhz} MHz`],
                ["Firmware", info.device.firmware],
                ["Free memory", bytes(info.device.freeHeap)],
                ["Uptime", duration(info.device.uptimeSec + (fresh ? sinceInfo : 0))],
                ["Device ID", info.device.id],
              ]} />
            ) : <Empty />}
            <p className="mb-2 mt-5 text-sm font-medium text-mute">Topics</p>
            <Rows rows={[
              ["Status", snap.topics.status],
              ["Info", snap.topics.info],
              ["LED command", snap.topics.ledSet],
              ["LED state", snap.topics.ledState],
            ]} />
          </Card>
        </div>
      </main>
    </div>
  );
}

/* ---------- small building blocks ---------- */

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface p-5 sm:p-6 ${className}`}>{children}</section>;
}

function CardHead({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {right}
    </div>
  );
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 py-2">
          <dt className="shrink-0 text-mute">{k}</dt>
          <dd className="min-w-0 break-all text-right font-mono">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <>
      <span className="text-sm text-mute">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </>
  );
}

function Empty() {
  return <p className="rounded-lg bg-surface-2 px-4 py-6 text-center text-sm text-mute">Waiting for the board to report…</p>;
}

const toneColor: Record<Tone, string> = { ok: "var(--ok)", warn: "var(--warn)", bad: "var(--bad)", idle: "var(--mute)" };

function Dot({ tone, big }: { tone: Tone; big?: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full ${big ? "h-4 w-4" : "h-2 w-2"} ${tone === "ok" ? "pulse-dot" : ""}`}
      style={{ background: toneColor[tone] }}
    />
  );
}

function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm">
      <Dot tone={tone} /> {children}
    </span>
  );
}

function Banner({ tone, children }: { tone: "bad" | "warn"; children: ReactNode }) {
  const c = tone === "bad" ? "border-bad/30 bg-bad/10" : "border-warn/30 bg-warn/10";
  return <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${c}`}>{children}</div>;
}

function BoardLed({ pin, name, on, note, color }: { pin: number; name: string; on: boolean; note: string; color: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-3">
      <span
        className="h-5 w-5 shrink-0 rounded-full border-2 transition"
        style={{
          borderColor: color,
          background: on ? color : "transparent",
          boxShadow: on ? `0 0 14px ${color}` : "none",
        }}
      />
      <div className="min-w-0">
        <p className="font-medium">{name} <span className="text-mute">· GPIO {pin}</span></p>
        <p className="truncate text-sm text-mute">{note}</p>
      </div>
    </div>
  );
}

function Bars({ n, tone }: { n: number; tone: "ok" | "warn" | "bad" }) {
  return (
    <div className="flex h-10 items-end gap-1" aria-label={`${n} of 4 bars`}>
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className="w-2.5 rounded-sm"
          style={{ height: `${i * 25}%`, background: i <= n ? toneColor[tone] : "var(--line)" }}
        />
      ))}
    </div>
  );
}

function Bulb({ on }: { on: boolean }) {
  return (
    <svg width="140" height="170" viewBox="0 0 140 170" aria-hidden>
      <defs>
        <radialGradient id="glow" cx="50%" cy="45%" r="50%">
          <stop offset="0" stopColor="var(--bulb)" stopOpacity=".55" />
          <stop offset="1" stopColor="var(--bulb)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="70" cy="62" r="68" fill="url(#glow)" style={{ opacity: on ? 1 : 0, transition: "opacity .3s" }} />
      {/* 5 mm LED: dome + rim + two legs (long anode, short cathode) */}
      <path d="M40 70a30 30 0 0 1 60 0v40H40Z" fill={on ? "var(--bulb)" : "var(--surface-2)"} stroke={on ? "var(--warn)" : "var(--line)"} strokeWidth="3" style={{ transition: "fill .3s" }} />
      <path d="M52 62a18 18 0 0 1 14-14" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".6" fill="none" />
      <rect x="34" y="108" width="72" height="10" rx="2" fill={on ? "var(--warn)" : "var(--line)"} />
      <rect x="54" y="118" width="5" height="48" fill="var(--mute)" />
      <rect x="81" y="118" width="5" height="38" fill="var(--mute)" />
    </svg>
  );
}

function Leaf() {
  return (
    <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden>
      <path d="M16 29V14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M16 18c0-6 4-10 11-10 0 7-4 11-11 10Z" fill="currentColor" />
      <path d="M16 22c0-5-3-8-9-8 0 6 3 9 9 8Z" fill="currentColor" opacity=".7" />
    </svg>
  );
}
