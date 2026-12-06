"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BoardSummary, Role } from "@/lib/types";
import { Dot, type Tone } from "./ui";
import { ago, duration, signal } from "./format";
import { BoardContext } from "./board-context";
import { RestartButton } from "./RestartButton";
import { AppHeader, LiveChip } from "./AppHeader";
import { AddBoardDialog, ConfigDialog, DeleteBoardDialog, EditBoardDialog, type Client, type ManagedBoard, type ModelOption } from "./BoardManage";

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
export function BoardsOverview({ initial, managed, clients, models, serverTime, staff, user, role, section, intro }: {
  initial: BoardSummary[];
  /** Settings for the ⋮ menu's edit form (no passwords). */
  managed: ManagedBoard[];
  /** Staff: clients a board can be given to. */
  clients?: Client[];
  /** Board models for the add / edit form. */
  models: ModelOption[];
  serverTime: number;
  staff: boolean;
  user: string;
  role: Role;
  /** Under "AJ Farm" in the header ("All boards" / "Your boards"). */
  section: string;
  /** Page title and notices, above the stats. */
  intro?: ReactNode;
}) {
  const [boards, setBoards] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {   // page data reloaded after an add / edit / delete
    setPrevInitial(initial);
    setBoards(initial);
  }
  // The live stream serves a fixed board list: reconnect when a board is added or removed
  const listKey = initial.map((b) => b.boardId).join(",");
  const [adding, setAdding] = useState(false);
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
  }, [router, listKey]);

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

  const streamTone: Tone = stream === "live" ? "ok" : stream === "lost" ? "warn" : "idle";

  return (
    <div className="flex-1">
    <AppHeader
      section={section}
      logoHref="/dashboard"
      user={user}
      role={role}
      right={<LiveChip tone={streamTone} title="Updates by themselves while this page is open" label={stream === "live" ? "Live" : stream === "lost" ? "Reconnecting…" : "Connecting…"} />}
    />

    <main className="mx-auto w-full max-w-7xl space-y-5 px-3 py-5 sm:px-6 sm:py-8">
      {intro}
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
      </div>

      {shown.length ? (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map(({ b, live }) => (
            <li key={b.boardId}>
              <BoardCard
                b={b} live={live} now={now} staff={staff} clients={clients} models={models}
                settings={managed.find((m) => m.boardId === b.boardId)}
                onUnauthorized={() => router.push("/login?next=/dashboard")}
              />
            </li>
          ))}
          {filter === "all" && !needle && <li><AddBoardTile onClick={() => setAdding(true)} /></li>}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-mute">No board matches.</p>
      )}

      {adding && <AddBoardDialog last={managed[managed.length - 1]} clients={clients} models={models} onClose={() => setAdding(false)} />}
    </main>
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

function BoardCard({ b, live, now, staff, clients, models, settings, onUnauthorized }: {
  b: BoardSummary; live: LiveKey; now: number; staff: boolean; clients?: Client[]; models: ModelOption[];
  settings: ManagedBoard | undefined; onUnauthorized: () => void;
}) {
  const [dialog, setDialog] = useState<"edit" | "config" | "delete" | null>(null);
  const st = LIVE[live];
  const up = live === "online";
  const known = b.infoAt !== null;
  const sig = b.wifi ? signal(b.wifi.rssi) : null;
  const uptime = b.uptimeSec !== null && up && b.infoAt ? b.uptimeSec + (now - b.infoAt) / 1000 : null;

  const href = `/dashboard/${encodeURIComponent(b.boardId)}`;
  return (
    <article className="card-shadow group relative flex h-full flex-col rounded-3xl border border-line bg-surface transition hover:-translate-y-0.5 hover:border-brand/40 has-[a:focus-visible]:border-brand has-[[data-menu-open]]:z-20">
    {/* ⋮ menu: outside the link so its buttons don't open the board */}
    <div className="absolute top-4 right-3">
      <CardMenu label={`Manage ${b.name}`}>
        <MenuLink href={href}>Open dashboard</MenuLink>
        {settings && (
          <>
            <MenuItem onClick={() => setDialog("edit")}>Edit board</MenuItem>
            <MenuItem onClick={() => setDialog("config")}>Config.h</MenuItem>
            <div className="my-1 border-t border-line" />
            <MenuItem danger onClick={() => setDialog("delete")}>Delete board</MenuItem>
          </>
        )}
      </CardMenu>
    </div>
    {/* Everything but the footer opens the board (the footer has its own buttons) */}
    <Link href={href} className="flex flex-1 flex-col rounded-t-3xl p-5 pb-0 outline-none">
      <div className="flex items-start gap-3 pr-9">
        <span className="mt-1.5"><Dot tone={st.tone} big /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold">{b.name}</span>
          <span className="block truncate text-xs text-mute">
            <span className="font-mono">{b.boardId}</span>
            {b.modelName && <> · model <b className="font-medium text-ink">{b.modelName}</b></>}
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
      {b.reportedModel && b.modelCode && b.reportedModel !== b.modelCode && (
        <p className="mt-1 text-xs font-medium text-warn">
          Board runs {b.reportedModel.toUpperCase()} firmware but is set as {b.modelName ?? b.modelCode}. Fix the model or re-flash.
        </p>
      )}

      {known ? (
        <>
          <div className={`mt-4 grid grid-cols-4 gap-2 ${up ? "" : "opacity-60"}`}>
            <Metric label="Lights" value={b.lights ? `${b.lights.on}/${b.lights.total}` : "—"} on={!!b.lights?.on} />
            <Metric label="Pumps" value={b.pumps ? `${b.pumps.on}/${b.pumps.total}` : "—"} on={!!b.pumps?.on} />
            <Metric label={b.soil !== null ? "Tank · soil" : "Tank"} value={`${b.tank !== null ? `${b.tank}%` : "—"}${b.soil !== null ? ` · ${b.soil}%` : ""}`} />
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

    {settings && dialog === "edit" && <EditBoardDialog b={settings} clients={clients} models={models} onClose={() => setDialog(null)} />}
    {dialog === "config" && <ConfigDialog boardId={b.boardId} name={b.name} modelCode={b.modelCode} onClose={() => setDialog(null)} />}
    {dialog === "delete" && <DeleteBoardDialog boardId={b.boardId} name={b.name} onClose={() => setDialog(null)} />}
    </article>
  );
}

/** Last tile in the grid: same card shape as a board, opens the "Add board" popup. */
function AddBoardTile({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="card-shadow group flex h-full min-h-64 w-full flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-line bg-surface p-5 text-center outline-none transition hover:-translate-y-0.5 hover:border-brand/40 focus-visible:border-brand"
    >
      <span className="flex size-14 items-center justify-center rounded-full bg-brand/12 text-brand transition group-hover:bg-brand group-hover:text-brand-ink" aria-hidden>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
      </span>
      <span className="text-lg font-semibold">Add board</span>
      <span className="max-w-60 text-sm text-mute">Get a board ID and the Config.h lines to flash a new ESP32.</span>
    </button>
  );
}

/** ⋮ button with a small dropdown. Closes on a click outside, Escape, or picking an item. */
function CardMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); ref.current?.querySelector("button")?.focus(); }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative" data-menu-open={open ? "" : undefined}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`grid size-8 place-items-center rounded-lg text-mute transition hover:bg-surface-2 hover:text-ink ${open ? "bg-surface-2 text-ink" : ""}`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" /></svg>
      </button>
      {open && (
        <div
          role="menu"
          onClick={(e) => { if ((e.target as Element).closest("a, button")) setOpen(false); }}
          className="card-shadow absolute top-full right-0 z-30 mt-1 w-52 rounded-2xl border border-line bg-surface p-1.5 text-sm"
        >
          {children}
        </div>
      )}
    </div>
  );
}

const menuItemCls = "flex w-full items-center rounded-xl px-3 py-2 text-left font-medium transition";

function MenuItem({ children, onClick, danger }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className={`${menuItemCls} ${danger ? "text-bad hover:bg-bad/10" : "hover:bg-surface-2"}`}>
      {children}
    </button>
  );
}

function MenuLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} role="menuitem" className={`${menuItemCls} hover:bg-surface-2`}>{children}</Link>;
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
