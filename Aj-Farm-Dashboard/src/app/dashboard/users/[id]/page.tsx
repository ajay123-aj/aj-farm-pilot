import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/session";
import { getUserDetail, isStaff } from "@/lib/users";
import { listBoardConns } from "@/lib/boards";
import { summarize } from "@/lib/mqtt";
import { listActivity } from "@/lib/activity";
import type { ActivityItem, BoardSummary } from "@/lib/types";
import { ROLE_LABEL } from "@/lib/user-rules.mjs";
import { Card, CardHead, Dot, Empty, Pill, type Tone } from "../../ui";
import { PageHeader } from "../../PageHeader";
import { Stamp } from "../../../clock";

export const metadata: Metadata = { title: "User details · AJ Farm" };

/** Everything about one user: account, sign-up source, visits, boards, activity. Staff only. */
export default function UserDetailPage({ params }: PageProps<"/dashboard/users/[id]">) {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center p-12 text-mute">Loading…</div>}>
      <Detail params={params} />
    </Suspense>
  );
}

const tone = (b: BoardSummary): Tone => (!b.brokerConnected ? "idle" : b.status === "online" ? "ok" : b.status === "offline" ? "bad" : "idle");
const label = (b: BoardSummary) => (!b.brokerConnected ? "Broker not reachable" : b.status === "online" ? "Online" : b.status === "offline" ? "Offline" : "Waiting for board");
const levelTone: Record<ActivityItem["level"], Tone> = { ok: "ok", warn: "warn", bad: "bad", info: "idle" };

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id: raw } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=/dashboard/users/${encodeURIComponent(raw)}`);
  if (!isStaff(session.role)) redirect("/dashboard");
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) notFound();

  const u = await getUserDetail(session, id);
  if (!u) notFound();
  const owned = (await listBoardConns({ uid: u.id, role: "client" }));
  const boards = summarize(owned);
  const [did, onBoards] = await Promise.all([
    listActivity({ boardId: "*", userId: u.id, limit: 30 }),
    u.role === "client" ? listActivity({ boardId: "*", boardIds: owned.map((b) => b.boardId), limit: 30 }) : Promise.resolve(null),
  ]);

  return (
    <>
    <PageHeader
      session={session}
      title={u.fullName || u.username}
      parents={[{ label: session.role === "master" ? "Users & clients" : "Clients", href: "/dashboard/users" }]}
    />
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-5 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-leaf/20 font-semibold uppercase text-brand">{u.username.slice(0, 1)}</span>
        <h1 className="text-2xl font-semibold tracking-tight">{u.fullName || u.username}</h1>
        <Pill tone="idle">{ROLE_LABEL[u.role]}</Pill>
        <Pill tone={u.active ? "ok" : "bad"}>{u.active ? "Active" : "Disabled"}</Pill>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="Account" />
          <Facts rows={[
            ["Username", u.username],
            ["Full name", u.fullName || "—"],
            ["Email", u.email ?? "—"],
            ["Mobile", u.mobile],
            ["Role", ROLE_LABEL[u.role]],
            ["Joined", <><Stamp value={u.createdAt} />{u.createdBy ? ` (added by ${u.createdBy})` : u.role === "client" ? " (signed up)" : ""}</>],
            ["Last login", <Stamp key="last-login" value={u.lastLoginAt} fallback="Never" />],
            ["Boards", String(boards.length)],
          ]} />
        </Card>

        <Card>
          <CardHead title="Where they came from" />
          {u.role !== "client" && !u.visitCount ? (
            <Empty>Not a client.</Empty>
          ) : (
            <Facts rows={[
              ["Source", u.signupSource ?? (u.createdBy ? "Added by an admin" : "—")],
              ["Referrer", u.signupReferrer ?? "—"],
              ["Sign-up IP", u.signupIp ?? "—"],
              ["First visit", <Stamp key="first-visit" value={u.firstVisitAt} />],
              ["Main-page visits", String(u.visitCount)],
            ]} />
          )}
        </Card>
      </div>

      <Card>
        <CardHead title={`Boards (${boards.length})`} />
        {boards.length ? (
          <ul className="divide-y divide-line">
            {boards.map((b, i) => (
              <li key={b.boardId} className="flex flex-wrap items-center gap-3 py-2.5">
                <Dot tone={tone(b)} big />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{b.name}</span>
                  <span className="block text-xs text-mute">
                    <span className="font-mono">{b.boardId}</span> · {label(b)} · {owned[i].mqttHost}:{owned[i].mqttPort} · added {owned[i].createdAt.slice(0, 10)}
                  </span>
                </span>
                <Link href={`/dashboard/${encodeURIComponent(b.boardId)}`} className="h-9 rounded-lg border border-line px-3 text-sm leading-9 font-medium hover:bg-surface-2">Open</Link>
              </li>
            ))}
          </ul>
        ) : <Empty>{u.role === "client" ? "No boards yet." : "Staff see every board; they don't own boards."}</Empty>}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="What they did" />
          <ActivityList items={did.items} empty="No actions yet." />
        </Card>
        {onBoards && (
          <Card>
            <CardHead title="On their boards" />
            <ActivityList items={onBoards.items} empty="Nothing recorded on their boards yet." />
          </Card>
        )}
      </div>

      {u.visits.length > 0 && (
        <Card>
          <CardHead title="Main-page visits" right={<span className="text-sm text-mute">latest {u.visits.length}</span>} />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-mute">
                  <th className="py-1.5 pr-3 font-medium">Time</th><th className="px-2 font-medium">Page</th><th className="px-2 font-medium">Source</th>
                  <th className="px-2 font-medium">Device</th><th className="px-2 font-medium">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {u.visits.map((v, i) => (
                  <tr key={i}>
                    <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums"><Stamp value={v.at} /></td>
                    <td className="px-2 font-mono">{v.path}</td>
                    <td className="px-2">{v.source}</td>
                    <td className="px-2 whitespace-nowrap">{[v.device, v.browser, v.os].filter(Boolean).join(" · ")}</td>
                    <td className="px-2 font-mono">{v.ip ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </main>
    </>
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 py-2">
          <dt className="shrink-0 text-mute">{k}</dt>
          <dd className="min-w-0 break-all text-right">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function ActivityList({ items, empty }: { items: ActivityItem[]; empty: string }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-line">
      {items.map((i) => (
        <li key={i.id} className="flex gap-3 py-2">
          <span className="w-32 shrink-0 font-mono text-xs tabular-nums text-mute"><Stamp value={i.at} date="short" /></span>
          <span className="pt-1.5"><Dot tone={levelTone[i.level]} /></span>
          <span className="min-w-0 flex-1 text-sm">{i.message}{i.boardId && <span className="text-xs text-mute"> · {i.boardId}</span>}</span>
        </li>
      ))}
    </ul>
  );
}
