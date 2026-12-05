"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ContactPage, ContactRequest, ContactStatus } from "@/lib/types";
import { Card, CardHead, Dot, Empty, type Tone } from "../ui";
import { updateContactStatus } from "./actions";
import { LoadError, Pager, Table, usePaged } from "./paging";

const STATUS: Record<ContactStatus, { label: string; tone: Tone }> = {
  new: { label: "New", tone: "warn" },
  contacted: { label: "Contacted", tone: "ok" },
  closed: { label: "Closed", tone: "idle" },
};
const FILTERS: { key: ContactStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "new", label: "New" },
  { key: "contacted", label: "Contacted" },
  { key: "closed", label: "Closed" },
];

/** "Contact us" requests from the main page, page by page, with a status the super admin sets. */
export function ContactRequests({ initial }: { initial: ContactPage }) {
  const t = usePaged<ContactRequest, ContactPage>("contacts", initial);
  const [saving, setSaving] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const router = useRouter();
  const filter = (t.filter ?? "all") as ContactStatus | "all";

  const change = async (id: number, status: ContactStatus) => {
    setSaving(id);
    setSaveError(null);
    const r = await updateContactStatus(id, status);
    if (r.error) setSaveError(r.error);
    await t.reload();
    setSaving(null);
    router.refresh();   // the "new to answer" count at the top
  };
  const toggle = (id: number) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <Card id="contacts">
      <CardHead
        title="Contact requests"
        right={
          <nav aria-label="Status" className="inline-flex rounded-xl border border-line bg-surface p-1">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => t.setFilter(f.key === "all" ? null : f.key)}
                aria-pressed={filter === f.key}
                className={`h-7 rounded-lg px-2.5 text-xs font-medium transition ${filter === f.key ? "bg-brand text-brand-ink" : "text-mute hover:bg-surface-2"}`}
              >
                {f.label} <span className="tabular-nums opacity-75">{t.data.counts[f.key]}</span>
              </button>
            ))}
          </nav>
        }
      />
      <LoadError error={t.error ?? saveError} retry={t.reload} />
      {t.data.items.length ? (
        <Table loading={t.loading} head={["Received", "Name", "Mobile", "Email", "Message", "Source", "Account", "Status"]}>
          {t.data.items.map((c) => (
            <tr key={c.id} className={`align-top ${c.status === "closed" ? "text-mute" : ""}`}>
              <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{c.at.slice(0, 16)}</td>
              <td className="px-2 py-2 font-medium">{c.fullName}</td>
              <td className="px-2 py-2 whitespace-nowrap"><a href={`tel:${c.mobile}`} className="text-brand hover:underline">{c.mobile}</a></td>
              <td className="px-2 py-2 break-all"><a href={`mailto:${c.email}`} className="text-brand hover:underline">{c.email}</a></td>
              <td className="max-w-72 min-w-48 px-2 py-2">
                {c.message ? (
                  <button type="button" onClick={() => toggle(c.id)} title={open.has(c.id) ? "Show less" : "Show all"}
                    className={`text-left whitespace-pre-wrap break-words ${open.has(c.id) ? "" : "line-clamp-2"}`}>
                    {c.message}
                  </button>
                ) : <span className="text-mute">—</span>}
              </td>
              <td className="px-2 py-2">{c.source}</td>
              <td className="px-2 py-2 whitespace-nowrap">
                {c.user ? <Link href={`/dashboard/users/${c.user.id}`} className="font-medium text-brand hover:underline">{c.user.username}</Link> : <span className="text-mute">none</span>}
              </td>
              <td className="px-2 py-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface pl-2 text-ink">
                  <Dot tone={STATUS[c.status].tone} />
                  <span className="sr-only">Status of {c.fullName}</span>
                  <select
                    value={c.status}
                    disabled={saving === c.id}
                    onChange={(e) => change(c.id, e.target.value as ContactStatus)}
                    className="h-8 rounded-lg bg-transparent pr-1 text-xs font-medium outline-none disabled:opacity-50"
                  >
                    {(Object.keys(STATUS) as ContactStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
                  </select>
                </label>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty>{t.data.counts.all ? "Nothing with this status." : "No contact requests yet. They appear when someone sends the “Contact us” form on the main page."}</Empty>
      )}
      <Pager data={t.data} loading={t.loading} goTo={t.goTo} setSize={t.setSize} unit="request" />
    </Card>
  );
}
