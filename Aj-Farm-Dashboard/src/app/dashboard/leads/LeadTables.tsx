"use client";

import Link from "next/link";
import type { LeadSignup, LeadVisit, Paged } from "@/lib/types";
import { Card, CardHead, Empty } from "../ui";
import { LoadError, Pager, Table, usePaged } from "./paging";

/** Every public sign-up, page by page. */
export function SignupsTable({ initial }: { initial: Paged<LeadSignup> }) {
  const t = usePaged<LeadSignup>("signups", initial);
  return (
    <Card id="signups">
      <CardHead title="Sign-ups (leads)" />
      <LoadError error={t.error} retry={t.reload} />
      {t.data.items.length ? (
        <Table loading={t.loading} head={["Signed up", "Name", "Email", "Mobile", "Source", "Visits before", "Boards", "Last login", ""]}>
          {t.data.items.map((s) => (
            <tr key={s.id} className={s.active ? "" : "text-mute"}>
              <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{s.createdAt.slice(0, 16)}</td>
              <td className="px-2 py-2"><b className="font-medium">{s.fullName || s.username}</b><span className="block text-xs text-mute">{s.username}{s.active ? "" : " · disabled"}</span></td>
              <td className="px-2 py-2 break-all">{s.email ? <a href={`mailto:${s.email}`} className="hover:underline">{s.email}</a> : "—"}</td>
              <td className="px-2 py-2 whitespace-nowrap"><a href={`tel:${s.mobile}`} className="hover:underline">{s.mobile}</a></td>
              <td className="px-2 py-2">{s.source ?? "—"}</td>
              <td className="px-2 py-2 text-right tabular-nums">{s.visitsBefore}</td>
              <td className="px-2 py-2 text-right tabular-nums">{s.boards}</td>
              <td className="px-2 py-2 whitespace-nowrap tabular-nums">{s.lastLoginAt?.slice(0, 16) ?? "never"}</td>
              <td className="px-2 py-2"><Link href={`/dashboard/users/${s.id}`} className="font-medium text-brand hover:underline">Details</Link></td>
            </tr>
          ))}
        </Table>
      ) : <Empty>No sign-ups yet. They appear when someone uses “Create an account” on the main page.</Empty>}
      <Pager data={t.data} loading={t.loading} goTo={t.goTo} setSize={t.setSize} unit="sign-up" />
    </Card>
  );
}

/** Every recorded main-page visit, page by page. */
export function VisitsTable({ initial }: { initial: Paged<LeadVisit> }) {
  const t = usePaged<LeadVisit>("visits", initial);
  return (
    <Card id="visits">
      <CardHead title="Latest visits" />
      <LoadError error={t.error} retry={t.reload} />
      {t.data.items.length ? (
        <Table loading={t.loading} head={["Time", "Page", "Source", "Device", "Browser", "OS", "IP", "Became"]}>
          {t.data.items.map((v) => (
            <tr key={v.id}>
              <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{v.at.slice(0, 16)}</td>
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
      ) : <Empty>No visits recorded yet. Visits to the main page and the sign-up page are counted (bots are skipped).</Empty>}
      <Pager data={t.data} loading={t.loading} goTo={t.goTo} setSize={t.setSize} unit="visit" />
    </Card>
  );
}
