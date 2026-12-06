"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ActivityCategory, ActivityItem, ActivityLevel, ActivityPage } from "@/lib/types";
import { Card, Dot, Empty, type Tone } from "./ui";
import { fmtHM } from "@/lib/time-format";
import { useHour12 } from "../clock";

export const CATEGORY_LABEL: Record<ActivityCategory, string> = {
  output: "Lights & pumps",
  water: "Water",
  power: "Power",
  board: "Board",
  network: "Network",
  settings: "Settings",
  admin: "Admin",
  auth: "Sign-in",
};

export const levelTone: Record<ActivityLevel, Tone> = { ok: "ok", warn: "warn", bad: "bad", info: "idle" };

/** Filters shared by the History list and the All activity table. */
export type ActivityFilters = { category: string; source: string; day: string; board: string; q: string };
export const NO_FILTERS: ActivityFilters = { category: "", source: "", day: "", board: "", q: "" };

/** Adds the filters to an activity URL's query string. */
export function filterParams(f: ActivityFilters, p = new URLSearchParams()): URLSearchParams {
  if (f.category) p.set("category", f.category);
  if (f.source) p.set("source", f.source);
  if (f.day) p.set("day", f.day);
  if (f.q) p.set("q", f.q);
  if (f.board) p.set("board", f.board);
  return p;
}

const isFiltered = (f: ActivityFilters) => !!(f.category || f.source || f.day || f.q || f.board);
const REFRESH_MS = 20_000;

/**
 * Activity history, newest first, with filters and "Load older".
 * url = /api/boards/<id>/activity (one board) or /api/activity (master: every board + sign-ins).
 */
export function ActivityLog({
  url, boards, categories, onUnauthorized,
}: {
  url: string;
  /** Show a board filter and the board on each line (all-boards page). */
  boards?: { boardId: string; name: string }[];
  categories?: ActivityCategory[];
  onUnauthorized: () => void;
}) {
  const [f, setF] = useState<ActivityFilters>(NO_FILTERS);
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "more">("loading");
  const [error, setError] = useState<string | null>(null);
  const unauthorized = useRef(onUnauthorized);
  useEffect(() => { unauthorized.current = onUnauthorized; });

  const query = useCallback((before?: number) => {
    const p = filterParams(f);
    if (before) p.set("before", String(before));
    const s = p.toString();
    return s ? `${url}?${s}` : url;
  }, [url, f]);

  const fetchPage = useCallback(async (before?: number): Promise<ActivityPage | null> => {
    const res = await fetch(query(before), { cache: "no-store" });
    if (res.status === 401) { unauthorized.current(); return null; }
    const body = (await res.json().catch(() => ({}))) as Partial<ActivityPage> & { error?: string };
    if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
    return { items: body.items ?? [], next: body.next ?? null };
  }, [query]);

  // First page whenever a filter changes, then new lines every 20 s
  useEffect(() => {
    let alive = true;
    const first = async () => {
      try {
        const page = await fetchPage();
        if (!alive || !page) return;
        setItems(page.items);
        setNext(page.next);
        setError(null);
      } catch (e) {
        if (alive) setError((e as Error).message);
      } finally {
        if (alive) setState("ready");
      }
    };
    const fresh = async () => {
      try {
        const page = await fetchPage();
        if (!alive || !page) return;
        setItems((prev) => {
          const top = prev[0]?.id ?? 0;
          const add = page.items.filter((i) => i.id > top);
          return add.length ? [...add, ...prev] : prev;
        });
        setError(null);
      } catch { /* keep what is shown; next tick retries */ }
    };
    void first();
    const t = setInterval(() => { if (document.visibilityState === "visible") void fresh(); }, REFRESH_MS);
    return () => { alive = false; clearInterval(t); };
  }, [fetchPage]);

  async function loadOlder() {
    if (!next) return;
    setState("more");
    try {
      const page = await fetchPage(next);
      if (page) {
        setItems((prev) => [...prev, ...page.items.filter((i) => !prev.some((p) => p.id === i.id))]);
        setNext(page.next);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setState("ready");
    }
  }

  const filtered = isFiltered(f);
  const boardName = (id: string | null) => (id ? boards?.find((b) => b.boardId === id)?.name ?? id : null);
  const groups = groupByDay(items);

  return (
    <div className="space-y-4">
      <ActivityFilterBar value={f} onChange={setF} boards={boards} categories={categories} />

      {error && <p role="alert" className="rounded-2xl border border-bad/30 bg-bad/10 px-4 py-3 text-sm">{error}</p>}

      <Card className="!p-0">
        {state === "loading" ? (
          <div className="p-5"><Empty>Loading activity…</Empty></div>
        ) : !items.length ? (
          <div className="p-5">
            <Empty>{filtered ? "Nothing matches these filters." : "No activity yet. It is recorded while the dashboard server is running."}</Empty>
          </div>
        ) : (
          <div>
            {groups.map(([d, list]) => (
              <section key={d}>
                <h3 className="sticky top-[76px] z-[1] border-b border-line bg-surface/95 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-mute backdrop-blur sm:px-6">
                  {dayLabel(d)}
                </h3>
                <ul className="divide-y divide-line">
                  {list.map((i) => (
                    <li key={i.id} className="flex gap-3 px-5 py-3 sm:px-6">
                      <TimeCell at={i.at} />
                      <span className="pt-1.5"><Dot tone={levelTone[i.level]} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm">{i.message}</span>
                        <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-mute">
                          <span>{CATEGORY_LABEL[i.category] ?? i.category}</span>
                          <span aria-hidden>·</span>
                          <span>{byLabel(i)}</span>
                          {boards && i.boardId && (<><span aria-hidden>·</span><span>{boardName(i.boardId)}</span></>)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>

      {next && (
        <div className="text-center">
          <button
            onClick={loadOlder}
            disabled={state === "more"}
            className="h-10 rounded-xl border border-line bg-surface px-5 text-sm font-medium hover:bg-surface-2 disabled:opacity-60"
          >
            {state === "more" ? "Loading…" : "Load older"}
          </button>
        </div>
      )}
    </div>
  );
}

/** Search, board, type, done-by and day filters in one row. The search waits until typing stops. */
export function ActivityFilterBar({ value: f, onChange, boards, categories }: {
  value: ActivityFilters;
  onChange: (f: ActivityFilters) => void;
  boards?: { boardId: string; name: string }[];
  categories?: ActivityCategory[];
}) {
  const [qInput, setQInput] = useState(f.q);
  const latest = useRef({ f, onChange });
  useEffect(() => { latest.current = { f, onChange }; });

  useEffect(() => {
    const t = setTimeout(() => {
      const { f: cur, onChange: set } = latest.current;
      if (qInput.trim() !== cur.q) set({ ...cur, q: qInput.trim() });
    }, 400);
    return () => clearTimeout(t);
  }, [qInput]);

  const set = (k: keyof ActivityFilters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...f, [k]: e.target.value });
  const sel = "h-9 rounded-lg border border-line bg-surface px-2.5 text-sm";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="search"
        value={qInput}
        onChange={(e) => setQInput(e.target.value)}
        placeholder="Search activity…"
        aria-label="Search activity"
        className={`${sel} min-w-0 flex-1 basis-48 px-3`}
      />
      {boards && (
        <select value={f.board} onChange={set("board")} aria-label="Board" className={sel}>
          <option value="">All boards</option>
          {boards.map((b) => <option key={b.boardId} value={b.boardId}>{b.name}</option>)}
        </select>
      )}
      <select value={f.category} onChange={set("category")} aria-label="Type" className={sel}>
        <option value="">All types</option>
        {(categories ?? (Object.keys(CATEGORY_LABEL) as ActivityCategory[])).map((c) => (
          <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
        ))}
      </select>
      <select value={f.source} onChange={set("source")} aria-label="Done by" className={sel}>
        <option value="">Board &amp; people</option>
        <option value="board">Board only</option>
        <option value="user">People only</option>
      </select>
      <input type="date" value={f.day} onChange={set("day")} aria-label="Day" className={sel} />
      {(isFiltered(f) || qInput) && (
        <button
          onClick={() => { setQInput(""); onChange(NO_FILTERS); }}
          className="h-9 rounded-lg px-3 text-sm font-medium text-mute hover:bg-surface-2"
        >
          Clear
        </button>
      )}
    </div>
  );
}

/** "by the board" / "by ajay" / "system" */
/** Time of day in the list's left column ("14:05" / "2:05 PM"). */
function TimeCell({ at }: { at: string }) {
  const h12 = useHour12();
  return <span className={`${h12 ? "w-16" : "w-11"} shrink-0 pt-0.5 font-mono text-xs tabular-nums text-mute`}>{fmtHM(at.slice(11, 16), h12)}</span>;
}

export function byLabel(i: ActivityItem) {
  return i.source === "user" ? <>by <b className="font-medium text-ink">{i.username ?? "someone"}</b></> : i.source === "board" ? "by the board" : "system";
}

function groupByDay(items: ActivityItem[]): [string, ActivityItem[]][] {
  const out: [string, ActivityItem[]][] = [];
  for (const i of items) {
    const d = i.at.slice(0, 10);
    const last = out[out.length - 1];
    if (last && last[0] === d) last[1].push(i);
    else out.push([d, [i]]);
  }
  return out;
}

function dayLabel(d: string): string {
  const today = new Date();
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  if (d === iso(today)) return "Today";
  const y = new Date(today);
  y.setDate(y.getDate() - 1);
  if (d === iso(y)) return "Yesterday";
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** The last few lines, for the Overview page. */
export function RecentActivity({ url, onUnauthorized }: { url: string; onUnauthorized: () => void }) {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const unauthorized = useRef(onUnauthorized);
  useEffect(() => { unauthorized.current = onUnauthorized; });

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`${url}?limit=6`, { cache: "no-store" });
        if (res.status === 401) { unauthorized.current(); return; }
        if (!res.ok) { if (alive) setItems((p) => p ?? []); return; }
        const page = (await res.json()) as ActivityPage;
        if (alive) setItems(page.items);
      } catch { if (alive) setItems((p) => p ?? []); }
    };
    void load();
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, REFRESH_MS);
    return () => { alive = false; clearInterval(t); };
  }, [url]);

  if (items === null) return <Empty>Loading activity…</Empty>;
  if (!items.length) return <Empty>No activity recorded yet.</Empty>;
  return (
    <ul className="divide-y divide-line">
      {items.map((i) => (
        <li key={i.id} className="flex gap-3 py-2.5">
          <TimeCell at={i.at} />
          <span className="pt-1.5"><Dot tone={levelTone[i.level]} /></span>
          <span className="min-w-0 flex-1 text-sm">
            {i.message}
            {i.source === "user" && <span className="text-xs text-mute"> · by {i.username}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
