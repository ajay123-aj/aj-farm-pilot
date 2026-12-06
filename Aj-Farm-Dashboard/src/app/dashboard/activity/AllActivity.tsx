"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ActivityItem, Paged } from "@/lib/types";
import { ActivityFilterBar, CATEGORY_LABEL, NO_FILTERS, byLabel, filterParams, levelTone, type ActivityFilters } from "../ActivityLog";
import { LoadError, MobileList, Pager, Table } from "../leads/paging";
import { Card, Dot, Empty } from "../ui";
import { Stamp } from "../../clock";

const REFRESH_MS = 20_000;
const EMPTY: Paged<ActivityItem> = { items: [], total: 0, page: 1, size: 20 };

/** Super admin: activity of every board, sign-ins and user / board changes, as a table page by page. */
export function AllActivity({ boards }: { boards: { boardId: string; name: string }[] }) {
  const router = useRouter();
  const [f, setF] = useState<ActivityFilters>(NO_FILTERS);
  const [data, setData] = useState<Paged<ActivityItem>>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);   // only the newest answer counts
  const at = useRef({ page: 1, size: EMPTY.size });
  const boardName = (id: string | null) => (id ? boards.find((b) => b.boardId === id)?.name ?? id : null);

  const load = useCallback(async (page: number, size: number, quiet = false) => {
    const my = ++seq.current;
    at.current = { page, size };
    if (!quiet) setLoading(true);
    try {
      const p = filterParams(f, new URLSearchParams({ page: String(page), size: String(size) }));
      const res = await fetch(`/api/activity?${p}`, { cache: "no-store" });
      if (res.status === 401) { router.push("/login?next=/dashboard/activity"); return; }
      const body = (await res.json().catch(() => ({}))) as Partial<Paged<ActivityItem>> & { error?: string };
      if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
      if (my === seq.current) {
        setData({ items: body.items ?? [], total: body.total ?? 0, page: body.page ?? page, size: body.size ?? size });
        setError(null);
      }
    } catch (e) {
      if (my === seq.current && !quiet) setError((e as Error).message);
    } finally {
      if (my === seq.current) { setLoading(false); setLoaded(true); }
    }
  }, [f, router]);

  // Page 1 whenever a filter changes; then the shown page refreshes every 20 s
  useEffect(() => {
    void load(1, at.current.size);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load(at.current.page, at.current.size, true);
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const filtered = !!(f.category || f.source || f.day || f.q || f.board);

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-5 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
        <span className="text-sm text-mute">every board, sign-ins, user and board changes</span>
      </div>

      <ActivityFilterBar value={f} onChange={setF} boards={boards} />

      <Card>
        <LoadError error={error} retry={() => load(data.page, data.size)} />
        {!loaded ? (
          <Empty>Loading activity…</Empty>
        ) : !data.items.length ? (
          <Empty>{filtered ? "Nothing matches these filters." : "No activity yet. It is recorded while the dashboard server is running."}</Empty>
        ) : (
          <>
            {/* Phone: one card per line */}
            <MobileList loading={loading}>
              {data.items.map((i) => (
                <li key={i.id} className="flex gap-3 py-3">
                  <span className="pt-1.5"><Dot tone={levelTone[i.level]} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm">{i.message}</span>
                    <span className="mt-1 flex flex-wrap gap-x-2 text-xs text-mute">
                      <span className="tabular-nums"><Stamp value={i.at} /></span>
                      <span aria-hidden>·</span><span>{CATEGORY_LABEL[i.category] ?? i.category}</span>
                      <span aria-hidden>·</span><span>{byLabel(i)}</span>
                      {i.boardId && <><span aria-hidden>·</span><span>{boardName(i.boardId)}</span></>}
                    </span>
                  </span>
                </li>
              ))}
            </MobileList>

            <Table loading={loading} head={["Time", "", "What happened", "Type", "Done by", "Board"]}>
              {data.items.map((i) => (
                <tr key={i.id} className="align-top">
                  <td className="py-2 pr-3 whitespace-nowrap text-mute tabular-nums"><Stamp value={i.at} /></td>
                  <td className="px-2 py-2"><span className="inline-block pt-1"><Dot tone={levelTone[i.level]} /></span></td>
                  <td className="min-w-64 px-2 py-2">{i.message}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{CATEGORY_LABEL[i.category] ?? i.category}</td>
                  <td className="px-2 py-2 whitespace-nowrap text-mute">{byLabel(i)}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{i.boardId ? boardName(i.boardId) : <span className="text-mute">—</span>}</td>
                </tr>
              ))}
            </Table>
          </>
        )}
        {loaded && <Pager data={data} loading={loading} goTo={(p) => load(p, data.size)} setSize={(n) => load(1, n)} unit="event" />}
      </Card>
    </main>
  );
}
