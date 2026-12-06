"use client";

import { Stamp } from "../../clock";
import Link from "next/link";
import type { LeadSignup, LeadVisit, Paged } from "@/lib/types";
import { Card, CardHead, Empty } from "../ui";
import { LoadError, MobileList, Pager, Table, usePaged } from "./paging";

/** Every public sign-up, page by page. */
export function SignupsTable({ initial }: { initial: Paged<LeadSignup> }) {
  const t = usePaged<LeadSignup>("signups", initial);
  return (
    <Card id="signups">
      <CardHead title="Sign-ups (leads)" />
      <LoadError error={t.error} retry={t.reload} />
      {t.data.items.length ? (
        <>
        <MobileList loading={t.loading}>
          {t.data.items.map((s) => (
            <li key={s.id} className={`py-3 ${s.active ? "" : "text-mute"}`}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.fullName || s.username}</p>
                  <p className="truncate text-xs text-mute">{s.username}{s.active ? "" : " · disabled"} · <Stamp value={s.createdAt} /></p>
                </div>
                <Link href={`/dashboard/users/${s.id}`} className="h-8 shrink-0 rounded-lg border border-line px-3 text-xs leading-8 font-medium text-ink hover:bg-surface-2">Details</Link>
              </div>
              <p className="mt-2 truncate text-sm">
                <a href={`tel:${s.mobile}`} className="text-brand">{s.mobile}</a>
                {s.email && <> · <a href={`mailto:${s.email}`} className="text-brand">{s.email}</a></>}
              </p>
              <p className="mt-1 text-xs text-mute">
                {s.source ?? "direct"} · {s.visitsBefore} visit{s.visitsBefore === 1 ? "" : "s"} before · {s.boards} board{s.boards === 1 ? "" : "s"} · last login <Stamp value={s.lastLoginAt} fallback="never" />
              </p>
            </li>
          ))}
        </MobileList>
        <Table loading={t.loading} head={["Signed up", "Name", "Email", "Mobile", "Source", "Visits before", "Boards", "Last login", ""]}>
          {t.data.items.map((s) => (
            <tr key={s.id} className={s.active ? "" : "text-mute"}>
              <td className="py-2 pr-3 whitespace-nowrap tabular-nums"><Stamp value={s.createdAt} /></td>
              <td className="px-2 py-2"><b className="font-medium">{s.fullName || s.username}</b><span className="block text-xs text-mute">{s.username}{s.active ? "" : " · disabled"}</span></td>
              <td className="px-2 py-2 break-all">{s.email ? <a href={`mailto:${s.email}`} className="hover:underline">{s.email}</a> : "—"}</td>
              <td className="px-2 py-2 whitespace-nowrap"><a href={`tel:${s.mobile}`} className="hover:underline">{s.mobile}</a></td>
              <td className="px-2 py-2">{s.source ?? "—"}</td>
              <td className="px-2 py-2 text-right tabular-nums">{s.visitsBefore}</td>
              <td className="px-2 py-2 text-right tabular-nums">{s.boards}</td>
              <td className="px-2 py-2 whitespace-nowrap tabular-nums"><Stamp value={s.lastLoginAt} fallback="never" /></td>
              <td className="px-2 py-2"><Link href={`/dashboard/users/${s.id}`} className="font-medium text-brand hover:underline">Details</Link></td>
            </tr>
          ))}
        </Table>
        </>
      ) : <Empty>No sign-ups yet. They appear when someone uses “Create an account” on the main page.</Empty>}
      <Pager data={t.data} loading={t.loading} goTo={t.goTo} setSize={t.setSize} unit="sign-up" />
    </Card>
  );
}

/** Every recorded main-page visit, page by page. */
/** Friendly name for a visited path ("/" -> "Main page"). */
const PAGE_NAMES: Record<string, string> = { "/": "Main page", "/signup": "Sign-up page", "/login": "Sign-in page" };
const pageName = (path: string) => PAGE_NAMES[path] ?? path;

export function VisitsTable({ initial }: { initial: Paged<LeadVisit> }) {
  const t = usePaged<LeadVisit>("visits", initial);
  return (
    <Card id="visits">
      <CardHead title="Latest visits" />
      <LoadError error={t.error} retry={t.reload} />
      {t.data.items.length ? (
        <>
        <MobileList loading={t.loading}>
          {t.data.items.map((v) => (
            <li key={v.id} className="py-3.5">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate font-semibold">{pageName(v.path)}</span>
                    {pageName(v.path) !== v.path && <span className="shrink-0 font-mono text-xs text-mute">{v.path}</span>}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-mute tabular-nums"><Stamp value={v.at} /> · {v.source}</p>
                </div>
                {v.user ? (
                  <Link href={`/dashboard/users/${v.user.id}`} className="max-w-[45%] shrink-0 truncate rounded-full bg-ok/12 px-2.5 py-1 text-xs font-semibold text-ok">
                    ✓ {v.user.username}
                  </Link>
                ) : (
                  <span className="shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-mute">Visitor</span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                {[v.device, v.browser, v.os].filter(Boolean).map((x) => (
                  <span key={x} className="rounded-md bg-surface-2 px-2 py-0.5 text-mute">{x}</span>
                ))}
                {!v.device && !v.browser && !v.os && <span className="rounded-md bg-surface-2 px-2 py-0.5 text-mute">unknown device</span>}
                {v.ip && <span className="rounded-md bg-surface-2 px-2 py-0.5 font-mono text-mute">{v.ip}</span>}
              </div>
            </li>
          ))}
        </MobileList>
        <Table loading={t.loading} head={["Time", "Page", "Source", "Device", "Browser", "OS", "IP", "Became"]}>
          {t.data.items.map((v) => (
            <tr key={v.id}>
              <td className="py-2 pr-3 whitespace-nowrap tabular-nums"><Stamp value={v.at} /></td>
              <td className="px-2 py-2 font-mono">{v.path}</td>
              <td className="px-2 py-2" title={v.referrer ?? undefined}>{v.source}</td>
              <td className="px-2 py-2">{v.device ?? "—"}</td>
              <td className="px-2 py-2">{v.browser ?? "—"}</td>
              <td className="px-2 py-2">{v.os ?? "—"}</td>
              <td className="px-2 py-2 font-mono">{v.ip ?? "—"}</td>
              <td className="px-2 py-2">{v.user ? <Link href={`/dashboard/users/${v.user.id}`} className="font-medium text-brand hover:underline">{v.user.username}</Link> : <span className="text-mute">visitor</span>}</td>
            </tr>
          ))}
        </Table>
        </>
      ) : <Empty>No visits recorded yet. Visits to the main page and the sign-up page are counted (bots are skipped).</Empty>}
      <Pager data={t.data} loading={t.loading} goTo={t.goTo} setSize={t.setSize} unit="visit" />
    </Card>
  );
}
