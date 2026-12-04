"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Channel, DeviceInfo, OnOff, Snapshot } from "@/lib/types";
import { logout } from "../login/actions";
import { ago, bytes, duration, signal } from "./format";
import {
  Banner, Bars, Card, CardHead, Dot, Empty, IconBolt, IconBulb, IconChip, IconDrop, IconHome, IconLink, IconWifi, Leaf, Ring,
  Rows, SectionTitle, Sparkline, toneColor, type Tone,
} from "./ui";
import { GridCard, PowerSavingCard, TankCard, WaterSettingsCard } from "./Water";
import { kindOf } from "@/lib/channels";
import { SlotTiles, configMatches, type ConfigPayload, type SlotStatus } from "./Channels";
import { WifiButton, WifiDialog } from "./WifiDialog";
import { RestartButton } from "./RestartButton";
import { LogoTile } from "../Brand";

const STALE_MS = 35_000;      // board reports every 10 s; 3+ missed reports = stale
const CMD_TIMEOUT_MS = 6_000; // how long to wait for the board to confirm a change
const HISTORY = 60;           // points kept for the sparklines (~10 min at one report / 10 s)

type Waiting = { expect: (ch: Channel) => boolean; timer: ReturnType<typeof setTimeout> };
type History = { rssi: number[]; volt: number[] };

/** "2026-12-01 14:05:09" from the board, moved forward by the time since that report. */
function boardTime(local: string | undefined, infoAt: number | null, now: number): Date | null {
  const m = local?.match(/^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/);
  if (!m || !infoAt) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return new Date(d.getTime() + Math.max(0, now - infoAt));
}

function addPoint(h: History, info: DeviceInfo): History {
  const push = (a: number[], v: number) => [...a, v].slice(-HISTORY);
  return {
    rssi: push(h.rssi, info.wifi.rssi),
    volt: info.battery?.present ? push(h.volt, info.battery.voltage) : h.volt,
  };
}

export function Dashboard({ user, initial }: { user: string; initial: Snapshot }) {
  const [snap, setSnap] = useState<Snapshot>(initial);
  const [live, setLive] = useState<"connecting" | "live" | "lost">("connecting");
  const [now, setNow] = useState(() => initial.serverTime);
  const [slotStatus, setSlotStatus] = useState<Record<number, SlotStatus>>({});
  const [wifiOpen, setWifiOpen] = useState(false);
  const [hist, setHist] = useState<History>(() =>
    initial.device.info ? addPoint({ rssi: [], volt: [] }, initial.device.info) : { rssi: [], volt: [] });
  const lastInfoAt = useRef(initial.device.infoAt);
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
      const info = next.device.info;
      if (info && next.device.infoAt !== lastInfoAt.current) {
        lastInfoAt.current = next.device.infoAt;
        setHist((h) => addPoint(h, info));
      }
      // Clear any slot whose requested change the board has now confirmed
      for (const ch of info?.channels ?? []) {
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

  const toLogin = () => router.push("/login?next=/dashboard");

  const onManual = (id: number, state: OnOff) =>
    send(id, { action: "set", state }, state === "ON" ? "Turning on…" : "Turning off…", (ch) => ch.state === state);

  const onConfig = (id: number, cfg: ConfigPayload) =>
    send(id, { action: "config", ...cfg }, "Saving…", (ch) => configMatches(ch, cfg));

  const { broker, device } = snap;
  const info = device.info;
  const fresh = device.infoAt !== null && now - device.infoAt < STALE_MS;
  const online = device.status === "online" && broker.connected;
  const deviceTone: Tone = !broker.connected ? "idle" : online ? (fresh ? "ok" : "warn") : device.status === "offline" ? "bad" : "idle";
  const deviceLabel = !broker.connected
    ? "Status unknown"
    : online
      ? fresh ? "Board online" : "Online, no recent data"
      : device.status === "offline" ? "Board offline" : "Waiting for board";

  const sinceInfo = device.infoAt ? (now - device.infoAt) / 1000 : 0;
  const uptime = info ? info.device.uptimeSec + (fresh ? sinceInfo : 0) : 0;
  const bat = info?.battery;
  const channels = info?.channels;
  const lights = channels?.filter((c) => (c.kind ?? kindOf(c.id)) === "light");
  const pumps = channels?.filter((c) => (c.kind ?? kindOf(c.id)) !== "light");
  const onCount = lights?.filter((c) => c.state === "ON").length ?? 0;
  const pumpsOn = pumps?.filter((c) => c.state === "ON").length ?? 0;
  const tank = info?.tank;
  const grid = info?.grid;
  const ps = info?.automation?.powerSaving;
  const bNow = boardTime(info?.time?.local, device.infoAt, now);
  const linkTone: Tone = !broker.connected ? "bad" : live !== "live" ? "warn" : online ? "ok" : "warn";

  return (
    <div className="flex-1 pb-24 lg:pb-0">
      {/* ---------- Header ---------- */}
      <header className="sticky top-0 z-20 px-3 pt-3 sm:px-6">
        <div className="card-shadow mx-auto flex max-w-7xl items-center gap-2 rounded-2xl border border-line bg-surface/80 px-3 py-2 backdrop-blur-md sm:gap-3 sm:px-4">
          <a href="#overview" className="flex min-w-0 items-center gap-2.5 font-semibold">
            <LogoTile size={36} />
            <span className="block min-w-0 truncate leading-tight">
              <span className="font-bold tracking-tight">AJ Farm</span>
              <span className="block text-xs font-normal text-mute">Pilot console</span>
            </span>
          </a>

          <nav className="ml-6 hidden items-center gap-1 text-sm lg:flex" aria-label="Sections">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="rounded-lg px-3 py-1.5 text-mute transition hover:bg-surface-2 hover:text-ink">{n.label}</a>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <span
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm"
              title={`Broker ${broker.connected ? "connected" : "disconnected"} · stream ${live}`}
            >
              <Dot tone={linkTone} />
              <span className="hidden sm:inline">{!broker.connected ? "Broker down" : live === "live" ? "Live" : live === "lost" ? "Reconnecting…" : "Connecting…"}</span>
            </span>
            <WifiButton info={info} online={online} onClick={() => setWifiOpen(true)} />
            <UserMenu user={user} />
          </div>
        </div>
      </header>

      {wifiOpen && (
        <WifiDialog
          info={info}
          online={online}
          wifi={snap.wifi}
          onClose={() => setWifiOpen(false)}
          onUnauthorized={() => router.push("/login?next=/dashboard")}
        />
      )}

      <main className="mx-auto max-w-7xl space-y-6 px-3 py-5 sm:px-6 sm:py-6">
        {!broker.connected && (
          <Banner tone="bad">
            The dashboard can&apos;t reach the MQTT broker at <code className="font-mono">{broker.url}</code>
            {broker.error ? <> ({broker.error})</> : null}. Check that the broker is running and that <code className="font-mono">MQTT_URL</code> in <code className="font-mono">.env.local</code> is right. Retrying every 3 s.
          </Banner>
        )}
        {online && bat?.present && bat.low && !bat.charging && (
          <Banner tone="warn">
            Battery is low: <b>{bat.percent}%</b> ({bat.voltage.toFixed(2)} V). Recharge it soon.
          </Banner>
        )}
        {online && ps?.active && (
          <Banner tone="warn">
            <b>Power saving is on</b>: battery is at or below {ps.limit}%, so both pumps are held off. They are allowed again at {ps.resume}% or when the battery is charging.
          </Banner>
        )}
        {online && grid && !grid.present && (
          <Banner tone="warn">
            <b>Light (mains) is OFF</b>. The farm is running on battery{bat?.present ? ` (${bat.percent}%)` : ""}.
          </Banner>
        )}

        {/* ---------- Overview ---------- */}
        <div id="overview" className="grid scroll-mt-24 grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
          <FieldHero
            className="md:col-span-2 lg:col-span-8 lg:row-span-2"
            name={info?.device.name ?? "AJ Farm Pilot"}
            tone={deviceTone}
            label={deviceLabel}
            online={online}
            lastReport={ago(device.infoAt, now)}
            firmware={info?.device.firmware}
            clock={info?.time?.synced ? bNow : null}
            tz={info?.time?.tz}
            stats={[
              {
                label: "Battery",
                value: bat ? (bat.present ? (bat.charging ? "⚡ Charging" : `${bat.percent}%`) : "USB") : "—",
                sub: bat?.present ? `${bat.voltage.toFixed(2)} V` : "power",
              },
              {
                label: "Tank",
                value: tank ? (tank.ok && tank.percent >= 0 ? `${tank.percent}%` : "No reading") : "—",
                sub: tank?.ok && tank.litres ? `≈ ${tank.litres.toLocaleString("en-IN")} L` : pumps ? `${pumpsOn} pump${pumpsOn === 1 ? "" : "s"} on` : "",
              },
              { label: "Light", value: grid ? (grid.present ? "ON" : "OFF") : "—", sub: grid ? (grid.present ? `≈ ${grid.volts} V AC` : "power cut") : "mains" },
              { label: "Lights on", value: lights ? `${onCount}/${lights.length}` : "—", sub: info ? `up ${duration(uptime)}` : "" },
            ]}
            hint={!info && broker.connected
              ? <>No report yet. Flash the firmware and check it uses topic <code className="font-mono">{snap.topics.info}</code>.</>
              : null}
          />
          <BatteryCard className="lg:col-span-4" info={info} online={online} history={hist.volt} />
          <GridCard className="lg:col-span-4" info={info} online={online} />
        </div>

        {/* ---------- Lights ---------- */}
        <SectionTitle
          id="lights"
          kicker="Control"
          title="Lights"
          right={lights ? <span className="text-sm text-mute">{onCount} of {lights.length} on</span> : null}
        />
        <SlotTiles
          channels={lights}
          online={online}
          boardNow={bNow}
          timeSynced={!!info?.time?.synced}
          status={slotStatus}
          onManual={onManual}
          onConfig={onConfig}
        />

        {/* ---------- Water ---------- */}
        <SectionTitle
          id="water"
          kicker="Irrigation"
          title="Water & pumps"
          right={pumps ? <span className="text-sm text-mute">{pumpsOn} of {pumps.length} running</span> : null}
        />
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <TankCard className="lg:col-span-4" info={info} online={online} />
          <div className="lg:col-span-8">
            <SlotTiles
              className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2"
              channels={pumps}
              online={online}
              boardNow={bNow}
              timeSynced={!!info?.time?.synced}
              status={slotStatus}
              onManual={onManual}
              onConfig={onConfig}
              automation={info?.automation}
              emptyText={online ? "Flash firmware 2.0 to get the drip and tank-fill pumps." : undefined}
            />
          </div>
          <PowerSavingCard className="lg:col-span-4" info={info} online={online} now={now} onUnauthorized={toLogin} />
          <WaterSettingsCard className="lg:col-span-8" info={info} online={online} now={now} onUnauthorized={toLogin} />
        </div>

        {/* ---------- Network & device ---------- */}
        <SectionTitle id="network" kicker="System" title="Network & device" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <LinkCard className="" snap={snap} online={online} now={now} fresh={fresh} sinceInfo={sinceInfo} />
          <SignalCard className="" info={info} online={online} history={hist.rssi} onOpen={() => setWifiOpen(true)} />

          <Card>
            <CardHead
              title="WiFi"
              icon={<IconWifi />}
              right={
                <button onClick={() => setWifiOpen(true)} className="h-8 rounded-lg border border-line px-3 text-sm font-medium hover:bg-surface-2">
                  Change
                </button>
              }
            />
            {info ? (
              <>
                <div className="mb-3 flex items-center gap-4 rounded-2xl bg-surface-2 px-4 py-3">
                  <Bars n={signal(info.wifi.rssi).bars} tone={signal(info.wifi.rssi).tone} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{info.wifi.ssid}</p>
                    <p className="text-sm text-mute">{signal(info.wifi.rssi).label} · {info.wifi.rssi} dBm · ch {info.wifi.channel}</p>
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
            <CardHead
              title="Device"
              icon={<IconChip />}
              right={<RestartButton info={info} infoAt={device.infoAt} online={online} onUnauthorized={toLogin} />}
            />
            {info ? (
              <Rows rows={[
                ["Chip", `${info.device.chip} @ ${info.device.cpuMhz} MHz`],
                ["Firmware", info.device.firmware],
                ["Free memory", bytes(info.device.freeHeap)],
                ["Uptime", duration(uptime)],
                ["Board clock", info.time?.synced && bNow ? `${bNow.toLocaleString("en-IN", { hour12: false })} (${info.time.tz})` : "Not set"],
                ["Device ID", info.device.id],
              ]} />
            ) : <Empty />}
            <details className="group mt-4 rounded-2xl bg-surface-2 px-4 py-2 text-sm">
              <summary className="cursor-pointer list-none py-1 font-medium text-mute group-open:text-ink">
                <span className="inline-block transition group-open:rotate-90">›</span> MQTT topics
              </summary>
              <Rows rows={[
                ["Status", snap.topics.status],
                ["Info", snap.topics.info],
                ["Output command", snap.topics.channelSet],
                ["Output config", snap.topics.channelConfig],
                ["Automation", snap.topics.automation],
              ]} />
            </details>
          </Card>
        </div>

        <p className="pb-2 text-center text-xs text-mute">AJ Farm Pilot · updates live over MQTT</p>
      </main>

      {/* ---------- Mobile bottom bar ---------- */}
      <nav
        aria-label="Sections"
        className="card-shadow fixed inset-x-3 bottom-3 z-20 grid grid-cols-5 rounded-2xl border border-line bg-surface/90 p-1.5 backdrop-blur-md lg:hidden"
        style={{ paddingBottom: "max(.375rem, env(safe-area-inset-bottom))" }}
      >
        {NAV.map((n) => (
          <a key={n.href} href={n.href} className="flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium text-mute active:bg-surface-2">
            {n.icon}
            {n.label}
          </a>
        ))}
        <button onClick={() => setWifiOpen(true)} className="flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium text-mute active:bg-surface-2">
          <IconWifi />
          WiFi
        </button>
      </nav>
    </div>
  );
}

const NAV = [
  { href: "#overview", label: "Overview", icon: <IconHome /> },
  { href: "#lights", label: "Lights", icon: <IconBulb /> },
  { href: "#water", label: "Water", icon: <IconDrop /> },
  { href: "#network", label: "Network", icon: <IconLink /> },
];

/* ---------- user menu ---------- */

function UserMenu({ user }: { user: string }) {
  return (
    <details className="relative">
      <summary
        aria-label="Account"
        className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-full bg-leaf/20 text-sm font-semibold uppercase text-brand [&::-webkit-details-marker]:hidden"
      >
        {user.slice(0, 1)}
      </summary>
      <div className="card-shadow absolute right-0 mt-2 w-52 rounded-2xl border border-line bg-surface p-2 text-sm">
        <p className="px-3 py-2 text-mute">Signed in as <b className="text-ink">{user}</b></p>
        <form action={logout}>
          <button className="w-full rounded-xl px-3 py-2 text-left font-medium hover:bg-surface-2">Sign out</button>
        </form>
      </div>
    </details>
  );
}

/* ---------- hero: sky over a field ---------- */

function FieldHero({
  className, name, tone, label, online, lastReport, firmware, clock, tz, stats, hint,
}: {
  className: string;
  name: string;
  tone: Tone;
  label: string;
  online: boolean;
  lastReport: string;
  firmware?: string;
  clock: Date | null;
  tz?: string;
  stats: { label: string; value: string; sub: string }[];
  hint: ReactNode;
}) {
  const sky = online
    ? "linear-gradient(165deg, #0f3d26 0%, #1f6a3c 45%, #6fae3a 100%)"
    : "linear-gradient(165deg, #1d2329 0%, #323c45 55%, #56606a 100%)";
  return (
    <section
      className={`card-shadow relative isolate flex min-h-[22rem] flex-col overflow-hidden rounded-[2rem] p-5 text-white sm:p-7 ${className}`}
      style={{ background: sky, transition: "background .8s" }}
    >
      {/* scene */}
      <svg className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <g className={online ? "breathe" : ""}>
          <circle cx="470" cy="215" r="70" fill={online ? "#ffd24a" : "#cfd6dc"} opacity=".14" />
          <circle cx="470" cy="215" r="38" fill={online ? "#ffd24a" : "#cfd6dc"} opacity={online ? ".85" : ".3"} />
        </g>
        <path d="M0 300 C160 250 300 270 420 285 S680 250 800 270 V400 H0Z" fill="#000" opacity=".12" />
        <path d="M0 335 C180 300 360 320 520 330 S720 310 800 320 V400 H0Z" fill="#000" opacity=".2" />
        {Array.from({ length: 13 }).map((_, i) => (
          <path key={i} d={`M${400 + (i - 6) * 26} 330 L${400 + (i - 6) * 150} 400`} stroke="#fff" strokeOpacity=".08" strokeWidth="3" />
        ))}
      </svg>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-white/70">{name}</p>
          <h1 className="mt-1 flex items-center gap-3 text-3xl font-semibold tracking-tight sm:text-5xl">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-white/15"><Dot tone={tone} big /></span>
            {label}
          </h1>
          <p className="mt-2 text-sm text-white/75">
            Last report {lastReport}{firmware ? <> · firmware {firmware}</> : null}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="font-mono text-3xl font-semibold tabular-nums sm:text-4xl">
            {clock ? clock.toTimeString().slice(0, 8) : "--:--:--"}
          </p>
          <p className="text-sm text-white/70">
            {clock ? `${clock.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })} · ${tz ?? ""}` : "Board clock not set"}
          </p>
        </div>
      </div>

      {hint && <p className="mt-4 rounded-xl bg-black/20 px-4 py-3 text-sm text-white/85">{hint}</p>}

      <div className="mt-auto grid grid-cols-2 gap-2 pt-8 sm:grid-cols-4 sm:gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
            <p className="text-xs uppercase tracking-wider text-white/65">{s.label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{s.value}</p>
            <p className="truncate text-xs text-white/65">{s.sub || " "}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- gauges ---------- */

function BatteryCard({ className, info, online, history }: { className: string; info: DeviceInfo | null; online: boolean; history: number[] }) {
  const bat = info?.battery;
  const pct = bat?.present ? Math.max(0, Math.min(100, bat.percent)) : 0;
  const charging = online && !!bat?.charging;
  const tone: Tone = !bat || !bat.present || !online ? "idle" : charging ? "ok" : pct <= 20 ? "bad" : pct <= 50 ? "warn" : "ok";
  const label = !info
    ? "Waiting for board"
    : !bat ? "Needs firmware 1.2+"
      : !bat.present ? "No battery · on USB power"
        : charging ? "Charging"
          : pct <= 20 ? "Low, recharge soon" : pct <= 50 ? "Half charged" : "Good";

  return (
    <Card className={`flex flex-col ${className}`}>
      <CardHead
        title="Battery"
        icon={<IconBolt />}
        right={charging
          ? <span className="charge inline-flex items-center gap-1 rounded-full bg-ok/12 px-2.5 py-1 text-xs font-semibold text-ok">⚡ Charging</span>
          : <span className="text-xs text-mute">{bat ? `12 V · GPIO ${bat.pin}` : "12 V"}</span>}
      />
      <div className="flex items-center gap-5">
        <Ring value={pct / 100} color={toneColor[tone]} size={112} stroke={11}>
          <span>
            <span className="block text-2xl font-semibold tabular-nums" style={{ color: bat?.present ? toneColor[tone] : undefined }}>
              {charging
                ? <svg className="charge mx-auto" width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-label="Charging"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" /></svg>
                : bat?.present ? `${pct}%` : "—"}
            </span>
            <span className="text-xs text-mute">{bat?.present ? `${bat.voltage.toFixed(2)} V` : "no battery"}</span>
          </span>
        </Ring>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{label}</p>
          <p className="mt-1 text-xs text-mute">
            {charging
              ? "The charger is on, so the voltage reads high. The % shows again once charging stops."
              : "Estimated from voltage (12 V lead-acid). Full ≈ 12.7 V, empty ≈ 10.5 V."}
          </p>
        </div>
      </div>
      <div className="mt-4">
        <Sparkline data={history} color={toneColor[tone === "idle" ? "ok" : tone]} label="voltage" />
      </div>
    </Card>
  );
}

function SignalCard({
  className, info, online, history, onOpen,
}: { className: string; info: DeviceInfo | null; online: boolean; history: number[]; onOpen: () => void }) {
  const sig = info ? signal(info.wifi.rssi) : null;
  const tone: Tone = online && sig ? sig.tone : "idle";
  const value = info ? (info.wifi.rssi + 100) / 60 : 0;   // -100 dBm = empty, -40 dBm = full

  return (
    <Card className={`flex flex-col ${className}`}>
      <CardHead title="Signal" icon={<IconWifi />} right={<button onClick={onOpen} className="text-xs font-medium text-brand hover:underline">Networks</button>} />
      <div className="flex items-center gap-5">
        <Ring value={value} color={toneColor[tone]} size={112} stroke={11}>
          <span>
            <span className="block text-2xl font-semibold tabular-nums" style={{ color: sig ? toneColor[tone] : undefined }}>{info ? info.wifi.rssi : "—"}</span>
            <span className="text-xs text-mute">dBm</span>
          </span>
        </Ring>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{sig ? sig.label : "No data"}</p>
          <p className="mt-1 truncate text-xs text-mute">{info ? `${info.wifi.ssid} · channel ${info.wifi.channel}` : "Waiting for the board"}</p>
        </div>
      </div>
      <div className="mt-4">
        <Sparkline data={history} color={toneColor[tone === "idle" ? "ok" : tone]} label="signal" />
      </div>
    </Card>
  );
}

/* ---------- connection diagram ---------- */

function LinkCard({
  className, snap, online, now, fresh, sinceInfo,
}: { className: string; snap: Snapshot; online: boolean; now: number; fresh: boolean; sinceInfo: number }) {
  const { broker, device } = snap;
  const info = device.info;
  return (
    <Card className={className}>
      <CardHead title="MQTT link" icon={<IconLink />} />
      <div className="mb-5 flex items-center rounded-2xl bg-surface-2 px-3 py-4">
        <Node label="Board" sub={info ? info.wifi.ip : "—"} on={online} icon={<IconChip />} />
        <Wire on={online} />
        <Node label="Broker" sub={info ? info.mqtt.broker : broker.url.replace(/^\w+:\/\//, "")} on={broker.connected} icon={<IconLink />} />
        <Wire on={broker.connected} />
        <Node label="Dashboard" sub="this server" on icon={<Leaf />} />
      </div>
      <div className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-1">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-mute">Board</p>
          {info ? (
            <Rows rows={[
              ["Broker", `${info.mqtt.broker}:${info.mqtt.port}`],
              ["Connected for", duration(info.mqtt.connectedSec + (fresh ? sinceInfo : 0))],
              ["Connections", String(info.mqtt.connectCount)],
            ]} />
          ) : <Empty />}
        </div>
        <div className="mt-4 sm:mt-0 xl:mt-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-mute">Dashboard</p>
          <Rows rows={[
            ["Status", broker.connected ? "Connected" : "Disconnected"],
            ["Connected for", broker.since ? duration((now - broker.since) / 1000) : "—"],
          ]} />
        </div>
      </div>
    </Card>
  );
}

function Node({ label, sub, on, icon }: { label: string; sub: string; on: boolean; icon: ReactNode }) {
  return (
    <div className="flex w-20 shrink-0 flex-col items-center text-center sm:w-24">
      <span
        className="grid h-11 w-11 place-items-center rounded-2xl border-2 bg-surface transition"
        style={{ borderColor: on ? "var(--ok)" : "var(--line)", color: on ? "var(--ok)" : "var(--mute)" }}
      >
        {icon}
      </span>
      <span className="mt-1.5 text-xs font-semibold">{label}</span>
      <span className="w-full truncate font-mono text-[10px] text-mute" title={sub}>{sub}</span>
    </div>
  );
}

function Wire({ on }: { on: boolean }) {
  return (
    <span className="relative -mt-9 flex h-4 w-0 min-w-3 flex-1 items-center" aria-hidden>
      <svg width="100%" height="4" className="block">
        <line x1="0" y1="2" x2="100%" y2="2" stroke={on ? "var(--ok)" : "var(--line)"} strokeWidth="3" strokeLinecap="round" className={on ? "flow" : ""} />
      </svg>
      {!on && (
        <span className="absolute left-1/2 grid h-4 w-4 -translate-x-1/2 place-items-center rounded-full bg-bad text-[9px] font-bold text-white">✕</span>
      )}
    </span>
  );
}
