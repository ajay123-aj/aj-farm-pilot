"use client";

import { Stamp } from "../../clock";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ContactPage, ContactRequest, ContactStatus } from "@/lib/types";
import { Card, Dot, Empty, type Tone } from "../ui";
import { updateContactStatus } from "./actions";
import { LoadError, MobileList, Pager, Table, usePaged } from "./paging";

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
      {/* Phone: title, then the status tabs full width under it. sm and up: one line */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-semibold">Contact requests</h2>
        <nav aria-label="Status" className="grid grid-cols-4 rounded-xl border border-line bg-surface p-1 sm:inline-flex">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => t.setFilter(f.key === "all" ? null : f.key)}
              aria-pressed={filter === f.key}
              className={`h-8 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition ${filter === f.key ? "bg-brand text-brand-ink" : "text-mute hover:bg-surface-2"}`}
            >
              {f.label} <span className="tabular-nums opacity-75">{t.data.counts[f.key]}</span>
            </button>
          ))}
        </nav>
      </div>
      <LoadError error={t.error ?? saveError} retry={t.reload} />
      {t.data.items.length ? (
        <>
        {/* Phone: one card per request */}
        <MobileList loading={t.loading}>
          {t.data.items.map((c) => (
            <li key={c.id} className={`py-3 ${c.status === "closed" ? "text-mute" : ""}`}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c.fullName}</p>
                  <p className="text-xs text-mute tabular-nums"><Stamp value={c.at} /> · {c.source}</p>
                </div>
                <StatusSelect c={c} saving={saving === c.id} onChange={change} />
              </div>
              <div className="mt-2 space-y-1 text-sm">
                <a href={`tel:${c.mobile}`} className="flex items-center gap-2 text-brand"><IconPhone />{c.mobile}</a>
                <a href={`mailto:${c.email}`} className="flex min-w-0 items-center gap-2 text-brand"><IconMail /><span className="truncate">{c.email}</span></a>
              </div>
              {c.message && (
                <button type="button" onClick={() => toggle(c.id)}
                  className={`mt-2 w-full rounded-xl bg-surface-2 px-3 py-2 text-left text-sm whitespace-pre-wrap break-words ${open.has(c.id) ? "" : "line-clamp-3"}`}>
                  {c.message}
                </button>
              )}
              <p className="mt-2 text-xs text-mute">
                Account: {c.user ? <Link href={`/dashboard/users/${c.user.id}`} className="font-medium text-brand">{c.user.username}</Link> : "none"}
              </p>
            </li>
          ))}
        </MobileList>
        <Table loading={t.loading} head={["Received", "Name", "Mobile", "Email", "Message", "Source", "Account", "Status"]}>
          {t.data.items.map((c) => (
            <tr key={c.id} className={`align-top ${c.status === "closed" ? "text-mute" : ""}`}>
              <td className="py-2 pr-3 whitespace-nowrap tabular-nums"><Stamp value={c.at} /></td>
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
              <td className="px-2 py-2"><StatusSelect c={c} saving={saving === c.id} onChange={change} /></td>
            </tr>
          ))}
        </Table>
        </>
      ) : (
        <Empty>{t.data.counts.all ? "Nothing with this status." : "No contact requests yet. They appear when someone sends the “Contact us” form on the main page."}</Empty>
      )}
      <Pager data={t.data} loading={t.loading} goTo={t.goTo} setSize={t.setSize} unit="request" />
    </Card>
  );
}

function StatusSelect({ c, saving, onChange }: { c: ContactRequest; saving: boolean; onChange: (id: number, s: ContactStatus) => void }) {
  return (
    <label className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface pl-2 text-ink">
      <Dot tone={STATUS[c.status].tone} />
      <span className="sr-only">Status of {c.fullName}</span>
      <select
        value={c.status}
        disabled={saving}
        onChange={(e) => onChange(c.id, e.target.value as ContactStatus)}
        className="h-8 rounded-lg bg-transparent pr-1 text-xs font-medium outline-none disabled:opacity-50"
      >
        {(Object.keys(STATUS) as ContactStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
      </select>
    </label>
  );
}

const icon = { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, className: "shrink-0" };
const IconPhone = () => <svg {...icon}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></svg>;
const IconMail = () => <svg {...icon}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>;
