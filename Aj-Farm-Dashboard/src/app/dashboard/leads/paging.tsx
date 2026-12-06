"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import type { LeadTable, Paged } from "@/lib/types";

export const SIZES = [10, 20, 50, 100];

async function fetchPage<P>(table: LeadTable, page: number, size: number, status: string | null): Promise<P> {
  const q = new URLSearchParams({ page: String(page), size: String(size) });
  if (status) q.set("status", status);
  const res = await fetch(`/api/leads/${table}?${q}`, { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Error ${res.status}`);
  return body as P;
}

/**
 * One Leads table page by page. Starts with the page the server rendered;
 * the next ones come from GET /api/leads/[table].
 */
export function usePaged<T, P extends Paged<T> = Paged<T>>(table: LeadTable, initial: P) {
  const [data, setData] = useState<P>(initial);
  const [filter, setFilterState] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);   // only the newest answer counts

  const load = useCallback(async (page: number, size: number, f: string | null) => {
    const my = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      let next = await fetchPage<P>(table, page, size, f);
      // The last page got empty (e.g. after a status change): show the new last page
      if (!next.items.length && next.total && page > 1) next = await fetchPage<P>(table, Math.ceil(next.total / size), size, f);
      if (my === seq.current) setData(next);
    } catch (e) {
      if (my === seq.current) setError((e as Error).message || "Can't load. Try again.");
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [table]);

  return {
    data,
    loading,
    error,
    filter,
    goTo: (page: number) => load(page, data.size, filter),
    setSize: (size: number) => load(1, size, filter),
    setFilter: (f: string | null) => { setFilterState(f); return load(1, data.size, f); },
    reload: () => load(data.page, data.size, filter),
  };
}

/** Page numbers to show: 1 … 4 5 [6] 7 8 … 20 */
function pageList(page: number, pages: number): (number | "…")[] {
  const out: (number | "…")[] = [];
  for (let p = 1; p <= pages; p++) {
    if (p === 1 || p === pages || Math.abs(p - page) <= 1 || (page <= 3 && p <= 4) || (page >= pages - 2 && p >= pages - 3)) out.push(p);
    else if (out[out.length - 1] !== "…") out.push("…");
  }
  return out;
}

const btn = "grid h-10 min-w-10 place-items-center sm:h-8 sm:min-w-8 rounded-lg px-2 text-sm font-medium tabular-nums transition disabled:pointer-events-none disabled:opacity-40";

/** "Showing 21–40 of 134" · rows per page · ‹ 1 2 [3] 4 … 7 › */
export function Pager({ data, loading, goTo, setSize, unit }: {
  data: Paged<unknown>; loading: boolean; goTo: (p: number) => void; setSize: (n: number) => void; unit: string;
}) {
  const pages = Math.max(1, Math.ceil(data.total / data.size));
  const from = data.total ? (data.page - 1) * data.size + 1 : 0;
  const to = Math.min(data.total, data.page * data.size);
  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2">
      {/* phone: count and rows on one line, pages centred under them; wider: all in one row */}
      <div className="flex items-center justify-between gap-3 sm:contents">
      <p className="min-w-0 text-mute tabular-nums">
        {data.total ? <>Showing <b className="font-medium text-ink">{from}–{to}</b> of <b className="font-medium text-ink">{data.total.toLocaleString("en-IN")}</b> {unit}{data.total === 1 ? "" : "s"}</> : `No ${unit}s`}
        {loading && <span className="ml-2" aria-live="polite">· loading…</span>}
      </p>
      <label className="flex shrink-0 items-center gap-2 text-mute">
        Rows
        <select
          value={data.size}
          onChange={(e) => setSize(Number(e.target.value))}
          className="h-8 rounded-lg border border-line bg-surface px-2 text-sm text-ink outline-none focus:border-brand"
        >
          {SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      </div>
      <nav aria-label={`${unit} pages`} className="flex items-center justify-center gap-1 sm:ml-auto">
        <button type="button" className={`${btn} hover:bg-surface-2`} disabled={data.page <= 1 || loading} onClick={() => goTo(data.page - 1)} aria-label="Previous page">‹</button>
        {pageList(data.page, pages).map((p, i) =>
          p === "…" ? (
            <span key={`gap${i}`} className="px-1 text-mute">…</span>
          ) : (
            <button
              key={p}
              type="button"
              disabled={loading && p !== data.page}
              onClick={() => p !== data.page && goTo(p)}
              aria-current={p === data.page ? "page" : undefined}
              className={`${btn} ${p === data.page ? "bg-brand text-brand-ink" : "hover:bg-surface-2"}`}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" className={`${btn} hover:bg-surface-2`} disabled={data.page >= pages || loading} onClick={() => goTo(data.page + 1)} aria-label="Next page">›</button>
      </nav>
    </div>
  );
}

/** Phone version of a table: a plain list of cards (md and up show the <Table> instead). */
export function MobileList({ loading, children }: { loading: boolean; children: ReactNode }) {
  return <ul className={`divide-y divide-line transition-opacity md:hidden ${loading ? "opacity-50" : ""}`}>{children}</ul>;
}

/** Scrollable table with the shared header style (tablet and up; phones get a <MobileList>). */
export function Table({ head, loading, children }: { head: ReactNode[]; loading: boolean; children: ReactNode }) {
  return (
    <div className="-mx-1 hidden overflow-x-auto px-1 md:block">
      <table className="w-full text-left text-[13px]">
        <thead>
          <tr className="border-b border-line text-mute">
            {head.map((h, i) => <th key={i} className={`py-2 font-medium whitespace-nowrap ${i ? "px-2" : "pr-3"}`}>{h}</th>)}
          </tr>
        </thead>
        <tbody className={`divide-y divide-line transition-opacity ${loading ? "opacity-50" : ""}`}>{children}</tbody>
      </table>
    </div>
  );
}

export function LoadError({ error, retry }: { error: string | null; retry: () => void }) {
  if (!error) return null;
  return (
    <p role="alert" className="mb-3 flex items-center gap-3 rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">
      {error}
      <button type="button" onClick={retry} className="ml-auto font-medium underline">Retry</button>
    </p>
  );
}
