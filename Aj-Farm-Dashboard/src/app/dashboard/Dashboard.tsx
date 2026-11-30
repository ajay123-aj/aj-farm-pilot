"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Channel, OnOff, Snapshot } from "@/lib/types";
import { logout } from "../login/actions";
import { ago, bytes, duration, signal } from "./format";
import { Banner, Bars, BoardLed, Card, CardHead, Dot, Empty, Leaf, Pill, Rows, Stat, toneColor, type Tone } from "./ui";
import { ChannelsPanel, ChannelsSummary, configMatches, type ConfigPayload, type SlotStatus } from "./Channels";

const STALE_MS = 35_000;      // board reports every 10 s; 3+ missed reports = stale
const CMD_TIMEOUT_MS = 6_000; // how long to wait for the board to confirm a change

type Waiting = { expect: (ch: Channel) => boolean; timer: ReturnType<typeof setTimeout> };

/** "2026-12-01 14:05:09" from the board, moved forward by the time since that report. */
function boardTime(local: string | undefined, infoAt: number | null, now: number): Date | null {
  const m = local?.match(/^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/);
  if (!m || !infoAt) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return new Date(d.getTime() + Math.max(0, now - infoAt));
}

export function Dashboard({ user, initial }: { user: string; initial: Snapshot }) {
  const [snap, setSnap] = useState<Snapshot>(initial);
  const [live, setLive] = useState<"connecting" | "live" | "lost">("connecting");
  const [now, setNow] = useState(() => initial.serverTime);
  const [slotStatus, setSlotStatus] = useState<Record<number, SlotStatus>>({});
  const [panelOpen, setPanelOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const waiting = useRef(new Map<number, Waiting>());
  const router = useRouter();

  const setStatus = (id: number, s: SlotStatus) => setSlotStatus((prev) => ({ ...prev, [id]: s }));
  const finish = (id: number, error: string | null) => {
    const w = waiting.current.get(id);
    if (w) clearTimeout(w.timer);
    waiting.current.delete(id);
    setStatus(id, { pending: null, error });
  };

  // Live updates from the server (Server-Sent Events)
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onopen = () => setLive("live");
    es.onmessage = (e) => {
      const next = JSON.parse(e.data) as Snapshot;
      setSnap(next);
      setLive("live");
      // Clear any slot whose requested change the board has now confirmed
      for (const ch of next.device.info?.channels ?? []) {
        const w = waiting.current.get(ch.id);
        if (w && w.expect(ch)) {
          clearTimeout(w.timer);
          waiting.current.delete(ch.id);
          setSlotStatus((prev) => ({ ...prev, [ch.id]: { pending: null, error: null } }));
        }
      }
    };
    es.onerror = () => setLive("lost"); // EventSource retries on its own
    return () => es.close();
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  async function send(id: number, body: object, label: string, expect: (ch: Channel) => boolean) {
    const old = waiting.current.get(id);
    if (old) clearTimeout(old.timer);
    const timer = setTimeout(() => finish(id, "The board did not confirm the change. Check that it is online."), CMD_TIMEOUT_MS);
    waiting.current.set(id, { expect, timer });
    setStatus(id, { pending: label, error: null });

    try {
      const res = await fetch(`/api/channels/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 401) {
        finish(id, null);
        router.push("/login?next=/dashboard");
        return;
      }
      if (!res.ok) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(error || `Request failed (${res.status})`);
      }
    } catch (e) {
      finish(id, (e as Error).message);
    }
  }

  const onManual = (id: number, state: OnOff) =>
    send(id, { action: "set", state }, state === "ON" ? "Turning on…" : "Turning off…", (ch) => ch.state === state);

  const onConfig = (id: number, cfg: ConfigPayload) =>
    send(id, { action: "config", ...cfg }, "Saving…", (ch) => configMatches(ch, cfg));

  const openSlot = (id: number) => {
    setPanelOpen(true);
    setSelected(id);
    requestAnimationFrame(() => document.getElementById("slots")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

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

  const sig = info ? signal(info.wifi.rssi) : null;
  const sinceInfo = device.infoAt ? (now - device.infoAt) / 1000 : 0;
  const bat = info?.battery;
  const channels = info?.channels;
  const onCount = channels?.filter((c) => c.state === "ON").length ?? 0;
  const bNow = boardTime(info?.time?.local, device.infoAt, now);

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
            <Pill tone={broker.connected ? "ok" : "bad"}>Broker {broker.connected ? "connected" : "disconnected"}</Pill>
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
        {online && bat?.present && bat.low && (
          <Banner tone="warn">
            Battery is low: <b>{bat.percent}%</b> ({bat.voltage.toFixed(2)} V). Replace or recharge it soon, or the board will start restarting.
          </Banner>
        )}

        {/* Top row: device status + battery + control LEDs */}
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          <Card className="md:col-span-2">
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
                  <Stat label="Battery" value={bat ? (bat.present ? `${bat.percent}%` : "USB") : "—"} />
                </div>
              )}
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <BoardLed pin="GPIO 18" name="WiFi LED" on={online} note={online ? "WiFi connected" : "Unknown / off"} color="var(--ok)" />
              <BoardLed pin="GPIO 19" name="MQTT LED" on={online} note={online ? "MQTT connected" : "Unknown / off"} color="#3b82f6" />
              <BoardLed pin="3 slots" name="Control LEDs" on={online && onCount > 0} note={channels ? `${onCount} of ${channels.length} on` : "No data yet"} color="var(--bulb)" />
            </div>

            {!info && broker.connected && (
              <p className="mt-5 rounded-lg bg-surface-2 px-4 py-3 text-sm text-mute">
                No report from the board yet. Flash firmware 1.4 to the ESP32 and make sure it uses the same broker and topic base
                (<code className="font-mono">{snap.topics.info}</code>).
              </p>
            )}
          </Card>

          <BatteryCard info={info} online={online} />

          <ChannelsSummary channels={channels} online={online} open={panelOpen} onOpen={openSlot} />
        </div>

        {/* Control LED slots: manual + schedule */}
        {panelOpen && channels && channels.length > 0 && (
          <ChannelsPanel
            channels={channels}
            online={online}
            selected={selected}
            boardNow={bNow}
            timeSynced={!!info?.time?.synced}
            status={slotStatus}
            onClose={() => { setPanelOpen(false); setSelected(null); }}
            onManual={onManual}
            onConfig={onConfig}
          />
        )}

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
                ["Board clock", info.time?.synced && bNow ? `${bNow.toLocaleString("en-IN", { hour12: false })} (${info.time.tz})` : "Not set"],
                ["Device ID", info.device.id],
              ]} />
            ) : <Empty />}
            <p className="mb-2 mt-5 text-sm font-medium text-mute">Topics</p>
            <Rows rows={[
              ["Status", snap.topics.status],
              ["Info", snap.topics.info],
              ["Slot command", snap.topics.channelSet],
              ["Slot config", snap.topics.channelConfig],
            ]} />
          </Card>
        </div>
      </main>
    </div>
  );
}

/* ---------- battery ---------- */

function BatteryCard({ info, online }: { info: Snapshot["device"]["info"]; online: boolean }) {
  const bat = info?.battery;
  const pct = bat?.present ? Math.max(0, Math.min(100, bat.percent)) : 0;
  const tone: Tone = !bat || !bat.present || !online ? "idle" : pct <= 20 ? "bad" : pct <= 50 ? "warn" : "ok";
  const label = !info
    ? "Waiting for board"
    : !bat
      ? "Needs firmware 1.2+"
      : !bat.present
        ? "No battery (USB power)"
        : pct <= 20 ? "Low, replace soon" : pct <= 50 ? "Half" : "Good";

  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Battery</h2>
        <span className="text-sm text-mute">{bat ? `GPIO ${bat.pin}` : "9V"}</span>
      </div>

      <div className="my-4 flex flex-1 items-center justify-center">
        <BatteryIcon pct={pct} color={toneColor[tone]} empty={!bat?.present} />
      </div>

      <p className="text-center text-4xl font-semibold tabular-nums" style={{ color: bat?.present ? toneColor[tone] : undefined }}>
        {bat?.present ? `${pct}%` : "—"}
      </p>
      <p className="mt-1 text-center text-mute">
        {bat?.present ? `${bat.voltage.toFixed(2)} V · ` : ""}{label}
      </p>
      {bat?.present && (
        <p className="mt-3 text-center text-xs text-mute">Estimated from voltage. Full ≈ 9.5 V, empty ≈ 7.0 V.</p>
      )}
    </Card>
  );
}

function BatteryIcon({ pct, color, empty }: { pct: number; color: string; empty: boolean }) {
  const inner = 136; // usable height inside the case
  const h = Math.round((inner * pct) / 100);
  return (
    <svg width="90" height="170" viewBox="0 0 90 170" role="img" aria-label={empty ? "No battery" : `${pct}% charged`}>
      <rect x="30" y="2" width="30" height="12" rx="3" fill="var(--line)" />
      <rect x="6" y="12" width="78" height="154" rx="12" fill="none" stroke="var(--line)" strokeWidth="4" />
      <rect x="15" y={21 + (inner - h)} width="60" height={h} rx="6" fill={color} style={{ transition: "all .5s" }} />
      {[1, 2, 3].map((i) => (
        <line key={i} x1="15" x2="75" y1={21 + (inner * i) / 4} y2={21 + (inner * i) / 4} stroke="var(--surface)" strokeWidth="3" />
      ))}
      {empty && <path d="M30 70h30M45 55l-12 30h24l-12 30" stroke="var(--mute)" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
