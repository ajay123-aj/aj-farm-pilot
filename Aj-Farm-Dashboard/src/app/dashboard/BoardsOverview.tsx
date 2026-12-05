"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BoardSummary } from "@/lib/types";
import { Dot, type Tone } from "./ui";
import { ago, duration, signal } from "./format";
import { BoardContext } from "./board-context";
import { RestartButton } from "./RestartButton";

const STALE_MS = 35_000;   // boards report every 10 s; 3+ missed reports = stale (same as the board page)

type LiveKey = "online" | "stale" | "offline" | "waiting" | "broker";
const LIVE: Record<LiveKey, { label: string; tone: Tone }> = {
  online: { label: "Online", tone: "ok" },
  stale: { label: "No recent data", tone: "warn" },
  offline: { label: "Offline", tone: "bad" },
  waiting: { label: "Waiting for board", tone: "idle" },
  broker: { label: "Broker not reachable", tone: "idle" },
};

function liveOf(b: BoardSummary, now: number): LiveKey {
  if (!b.brokerConnected) return "broker";
  if (b.status === "offline") return "offline";
  if (b.status === "online") return b.infoAt && now - b.infoAt < STALE_MS ? "online" : "stale";
  return "waiting";
}

type Filter = "all" | "online" | "down" | "attention";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "online", label: "Online" },
  { key: "down", label: "Offline" },
  { key: "attention", label: "Needs attention" },
];

/** /dashboard: every board as a live card. Click one to open its full dashboard. */
export function BoardsOverview({ initial, serverTime, staff }: { initial: BoardSummary[]; serverTime: number; staff: boolean }) {
  const [boards, setBoards] = useState(initial);
  const [skew, setSkew] = useState(0);            // server clock - browser clock
  const [now, setNow] = useState(serverTime);      // same on server and browser render
  const [stream, setStream] = useState<"connecting" | "live" | "lost">("connecting");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const router = useRouter();

  useEffect(() => {
    const es = new EventSource("/api/boards-live");
    es.onopen = () => setStream("live");
    es.onmessage = (e) => {
      const d = JSON.parse(e.data) as { boards: BoardSummary[]; serverTime: number };
      setBoards(d.boards);
      setSkew(d.serverTime - Date.now());
      setStream("live");
    };
    es.onerror = () => {
      setStream("lost");
      // Signed out meanwhile: EventSource can't see the 401, so check once
      void fetch("/api/boards", { cache: "no-store" }).then((r) => { if (r.status === 401) router.push("/login?next=/dashboard"); }).catch(() => {});
    };
    return () => es.close();
  }, [router]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(t);
  }, [skew]);

  const rows = useMemo(() => boards.map((b) => {
    const live = liveOf(b, now);
    const attention = live !== "online" || b.warnings.length > 0;
    return { b, live, attention };
  }), [boards, now]);

  const counts = {
    all: rows.length,
    online: rows.filter((r) => r.live === "online").length,
    down: rows.filter((r) => r.live !== "online").length,
    attention: rows.filter((r) => r.attention).length,
  };
  const outputsOn = rows.reduce((n, { b, live }) => n + (live === "online" ? (b.lights?.on ?? 0) + (b.pumps?.on ?? 0) : 0), 0);

  const needle = q.trim().toLowerCase();
  const shown = rows.filter(({ b, live, attention }) =>
    (filter === "all" || (filter === "online" && live === "online") || (filter === "down" && live !== "online") || (filter === "attention" && attention)) &&
    (!needle || [b.name, b.boardId, b.ownerName ?? ""].some((s) => s.toLowerCase().includes(needle))));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Boards" value={counts.all} sub={staff ? `${boards.filter((b) => b.ownerName).length} given to clients` : "on your account"} tone="idle" />
        <Stat label="Online" value={counts.online} sub={counts.down ? `${counts.down} not reporting` : "all reporting"} tone={counts.down ? "warn" : "ok"} />
        <Stat label="Needs attention" value={counts.attention} sub={counts.attention ? "offline or a warning" : "nothing to check"} tone={counts.attention ? "warn" : "ok"} />
        <Stat label="Outputs on" value={outputsOn} sub="lights + pumps running" tone={outputsOn ? "ok" : "idle"} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Show boards" className="inline-flex flex-wrap rounded-xl border border-line bg-surface p-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              aria-pressed={filter === f.key}
              className={`h-8 rounded-lg px-3 text-sm font-medium transition ${filter === f.key ? "bg-brand text-brand-ink" : "text-mute hover:bg-surface-2"}`}
            >
              {f.label} <span className="tabular-nums opacity-75">{counts[f.key]}</span>
            </button>
          ))}
        </nav>
        {boards.length > 3 && (
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={staff ? "Search name, ID or client" : "Search boards"}
            aria-label="Search boards"
            className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-brand sm:max-w-72"
          />
        )}
        <span className="ml-auto inline-flex items-center gap-2 text-sm text-mute" title="Updates by themselves while this page is open">
          <Dot tone={stream === "live" ? "ok" : stream === "lost" ? "warn" : "idle"} />
          {stream === "live" ? "Live" : stream === "lost" ? "Reconnecting…" : "Connecting…"}
        </span>
      </div>

      {shown.length ? (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map(({ b, live }) => <li key={b.boardId}><BoardCard b={b} live={live} now={now} staff={staff} onUnauthorized={() => router.push("/login?next=/dashboard")} /></li>)}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-mute">No board matches.</p>
      )}
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: number; sub: string; tone: Tone }) {
  return (
    <div className="card-shadow rounded-2xl border border-line bg-surface p-4">
      <p className="flex items-center gap-2 text-xs font-medium text-mute"><Dot tone={tone} /> {label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 truncate text-xs text-mute">{sub}</p>
    </div>
  );
}

function BoardCard({ b, live, now, staff, onUnauthorized }: {
  b: BoardSummary; live: LiveKey; now: number; staff: boolean; onUnauthorized: () => void;
}) {
  const st = LIVE[live];
  const up = live === "online";
  const known = b.infoAt !== null;
  const sig = b.wifi ? signal(b.wifi.rssi) : null;
  const uptime = b.uptimeSec !== null && up && b.infoAt ? b.uptimeSec + (now - b.infoAt) / 1000 : null;

  const href = `/dashboard/${encodeURIComponent(b.boardId)}`;
  return (
    <article className="card-shadow group flex h-full flex-col rounded-3xl border border-line bg-surface transition hover:-translate-y-0.5 hover:border-brand/40 has-[a:focus-visible]:border-brand">
    {/* Everything but the footer opens the board (the footer has its own buttons) */}
    <Link href={href} className="flex flex-1 flex-col rounded-t-3xl p-5 pb-0 outline-none">
      <div className="flex items-start gap-3">
        <span className="mt-1.5"><Dot tone={st.tone} big /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold">{b.name}</span>
          <span className="block truncate text-xs text-mute">
            <span className="font-mono">{b.boardId}</span>
            {staff && <> · {b.ownerName ? <>client <b className="font-medium text-ink">{b.ownerName}</b></> : "no client"}</>}
          </span>
        </span>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
          st.tone === "ok" ? "bg-ok/12 text-ok" : st.tone === "warn" ? "bg-warn/12 text-warn" : st.tone === "bad" ? "bg-bad/12 text-bad" : "bg-surface-2 text-mute"}`}>
          {st.label}
        </span>
      </div>

      <p className="mt-2 text-xs text-mute">
        {known ? <>Last report {ago(b.infoAt, now)}</> : "No report yet"}
        {uptime !== null && <> · up {duration(uptime)}</>}
        {known && !up && <> · <span className="text-warn">showing last known values</span></>}
      </p>

      {known ? (
        <>
          <div className={`mt-4 grid grid-cols-4 gap-2 ${up ? "" : "opacity-60"}`}>
            <Metric label="Lights" value={b.lights ? `${b.lights.on}/${b.lights.total}` : "—"} on={!!b.lights?.on} />
            <Metric label="Pumps" value={b.pumps ? `${b.pumps.on}/${b.pumps.total}` : "—"} on={!!b.pumps?.on} />
            <Metric label="Tank" value={b.tank !== null ? `${b.tank}%` : "—"} />
            <Metric label="Battery" value={b.battery ? <>{b.battery.percent}%{b.battery.charging && <span aria-label="charging"> ⚡</span>}</> : "—"} bad={!!b.battery?.low} />
          </div>
          <div className={`mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm ${up ? "" : "opacity-60"}`}>
            <span className="inline-flex items-center gap-1.5">
              <Dot tone={b.mains === null ? "idle" : b.mains ? "ok" : "warn"} />
              Mains {b.mains === null ? "—" : b.mains ? "on" : "off"}
            </span>
            {b.wifi && sig && (
              <span className="inline-flex min-w-0 items-center gap-1.5" title={`${b.wifi.rssi} dBm`}>
                <SignalBars n={sig.bars} tone={sig.tone} />
                <span className="truncate">{b.wifi.ssid}</span>
                <span className="text-mute">· {sig.label}</span>
              </span>
            )}
          </div>
        </>
      ) : (
        <p className="mt-4 rounded-xl bg-surface-2 px-3 py-3 text-sm text-mute">
          {live === "broker" ? "The dashboard can't reach this board's MQTT broker. Check the broker address in Manage boards." : "Waiting for the first report. Check the board is powered and on WiFi."}
        </p>
      )}

      {up && b.warnings.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {b.warnings.map((w) => <li key={w} className="rounded-full bg-warn/12 px-2.5 py-0.5 text-xs font-medium text-warn">{w}</li>)}
        </ul>
      )}

      <span className="mt-auto block pt-3 text-xs text-mute">{b.firmware ? `firmware ${b.firmware}` : " "}</span>
    </Link>

    <div className="mx-5 mt-3 mb-4 flex items-center justify-between gap-2 border-t border-line pt-3">
      <BoardContext value={b.boardId}>
        <RestartButton
          name={b.name}
          uptimeSec={b.uptimeSec}
          infoAt={b.infoAt}
          online={up}
          onUnauthorized={onUnauthorized}
          className="h-8 rounded-lg px-2.5 text-xs text-mute hover:text-ink"
        />
      </BoardContext>
      <Link href={href} tabIndex={-1} className="text-sm font-semibold text-brand transition group-hover:translate-x-0.5">
        Open dashboard ›
      </Link>
    </div>
    </article>
  );
}

function Metric({ label, value, on, bad }: { label: string; value: ReactNode; on?: boolean; bad?: boolean }) {
  return (
    <div className="rounded-xl bg-surface-2 px-2 py-2 text-center">
      <p className="text-[10px] font-medium uppercase tracking-wider text-mute">{label}</p>
      <p className={`mt-0.5 text-base font-semibold tabular-nums ${bad ? "text-bad" : on ? "text-ok" : ""}`}>{value}</p>
    </div>
  );
}

function SignalBars({ n, tone }: { n: number; tone: Tone }) {
  const color = tone === "ok" ? "var(--ok)" : tone === "warn" ? "var(--warn)" : "var(--bad)";
  return (
    <span className="inline-flex h-3 items-end gap-px" aria-hidden>
      {[1, 2, 3, 4].map((i) => <span key={i} className="w-[3px] rounded-[1px]" style={{ height: `${i * 25}%`, background: i <= n ? color : "var(--line)" }} />)}
    </span>
  );
}
