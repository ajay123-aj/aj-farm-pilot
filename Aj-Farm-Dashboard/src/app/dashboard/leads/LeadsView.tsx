"use client";

import { useState } from "react";
import Link from "next/link";
import type { LeadsRange, LeadsReport } from "@/lib/types";
import { Card, CardHead, Empty } from "../ui";
import { ContactRequests } from "./ContactRequests";
import { SignupsTable, VisitsTable } from "./LeadTables";

const RANGES: { key: LeadsRange; label: string }[] = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
];
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const fmt = (n: number) => n.toLocaleString("en-IN");

export function LeadsView({ report: r }: { report: LeadsReport }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-3 py-5 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/dashboard" className="rounded-lg px-2 py-1 text-sm font-medium text-mute transition hover:bg-surface-2 hover:text-ink">‹ Dashboard</Link>
        <h1 className="text-2xl font-semibold tracking-tight">Visitors &amp; leads</h1>
        <span className="text-sm text-mute">main page, sign-ups and contact requests · only you can see this</span>
        <nav aria-label="Range" className="ml-auto inline-flex rounded-xl border border-line bg-surface p-1">
          {RANGES.map((x) => (
            <Link
              key={x.key}
              href={`/dashboard/leads?range=${x.key}`}
              aria-current={r.range === x.key ? "page" : undefined}
              className={`h-8 rounded-lg px-3 text-sm leading-8 font-medium transition ${r.range === x.key ? "bg-brand text-brand-ink" : "text-mute hover:bg-surface-2"}`}
            >
              {x.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
        <Stat label="Visits" value={fmt(r.totals.visits)} sub={`${fmt(r.totals.today)} today`} />
        <Stat label="Unique visitors" value={fmt(r.totals.visitors)} sub="different browsers" />
        <Stat label="Sign-ups" value={fmt(r.totals.signups)} sub="new clients" />
        <Stat label="Conversion" value={r.totals.conversionPct !== null ? `${r.totals.conversionPct}%` : "—"} sub="visitors who signed up" />
        <Stat label="Contact requests" value={fmt(r.totals.contacts)} sub={r.totals.contactsNew ? `${fmt(r.totals.contactsNew)} new to answer` : "all answered"} href="#contacts" />
        <Stat label="Top source" value={r.sources[0]?.name ?? "—"} sub={r.sources[0] ? `${fmt(r.sources[0].visits)} visits` : "no visits yet"} />
      </div>

      <ContactRequests initial={r.contacts} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHead title="Visits per day" />
          <CountColumns values={r.visitsPerDay} days={r.days} color="var(--info)" unit="visit" />
        </Card>
        <Card>
          <CardHead title="Sign-ups per day" />
          <CountColumns values={r.signupsPerDay} days={r.days} color="var(--leaf)" unit="sign-up" />
        </Card>
        <Card>
          <CardHead title="Contact requests per day" />
          <CountColumns values={r.contactsPerDay} days={r.days} color="var(--warn)" unit="request" />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHead title="Sources" />
          <Bars rows={r.sources.map((s) => ({ name: s.name, value: s.visits, note: s.signups ? `${s.signups} sign-up${s.signups === 1 ? "" : "s"}` : undefined }))} />
        </Card>
        <Card>
          <CardHead title="Devices" />
          <Bars rows={r.devices.map((d) => ({ name: d.name, value: d.visits }))} />
        </Card>
        <Card>
          <CardHead title="Browsers" />
          <Bars rows={r.browsers.map((d) => ({ name: d.name, value: d.visits }))} />
        </Card>
      </div>

      <SignupsTable initial={r.signups} />

      <VisitsTable initial={r.visits} />
    </main>
  );
}

function Stat({ label, value, sub, href }: { label: string; value: string; sub: string; href?: string }) {
  const body = (
    <>
      <p className="text-xs font-medium text-mute">{label}</p>
      <p className="mt-1 truncate text-xl font-semibold">{value}</p>
      <p className="mt-0.5 truncate text-xs text-mute">{sub}</p>
    </>
  );
  const cls = "card-shadow block rounded-2xl border border-line bg-surface p-4";
  return href ? <a href={href} className={`${cls} transition hover:border-brand`}>{body}</a> : <div className={cls}>{body}</div>;
}

/** Horizontal bars: one value per row (single series, so one colour). */
function Bars({ rows }: { rows: { name: string; value: number; note?: string }[] }) {
  if (!rows.length) return <Empty>No data yet.</Empty>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.name}</span>
            <span className="shrink-0 tabular-nums"><b className="font-medium">{fmt(r.value)}</b>{r.note && <span className="text-xs text-mute"> · {r.note}</span>}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-surface-2">
            <div className="h-2 rounded-full bg-[var(--info)]" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Columns per day with a hover value. */
function CountColumns({ values, days, color, unit }: { values: number[]; days: string[]; color: string; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...values, 0);
  const top = max <= 5 ? 5 : Math.ceil(max / 5) * 5;
  const h = 120;
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <div>
      <div className="relative" style={{ height: h + 18 }}>
        <span className="absolute top-0 left-0 text-[11px] tabular-nums text-mute">{top}</span>
        <div className="absolute inset-x-0 border-t border-line" style={{ top: 18 }} aria-hidden />
        <div className="absolute inset-x-0 bottom-0 border-t border-mute/50" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-[2px]" style={{ height: h }} onPointerLeave={() => setHover(null)}>
          {values.map((v, i) => (
            <div key={days[i]} className="flex h-full flex-1 items-end justify-center" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}
              role="img" aria-label={`${shortDay(days[i])}: ${v} ${unit}${v === 1 ? "" : "s"}`}>
              <div className="w-full max-w-6 rounded-t-[4px]" style={{ height: v ? `${Math.max(2, (v / top) * 100)}%` : 0, background: color, opacity: hover === null || hover === i ? 1 : 0.45 }} />
            </div>
          ))}
        </div>
        {hover !== null && (
          <span
            className="card-shadow pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-surface px-2 py-1 text-xs whitespace-nowrap"
            style={{ left: `${((hover + 0.5) / values.length) * 100}%`, transform: `translateX(${hover / values.length > 0.6 ? "-100%" : "0"})` }}
          >
            <span className="text-mute">{shortDay(days[hover])}</span> · <b className="tabular-nums">{values[hover]}</b> {unit}{values[hover] === 1 ? "" : "s"}
          </span>
        )}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-mute">
        <span>{shortDay(days[0])}</span>
        <span>{total ? `${fmt(total)} in total` : `no ${unit}s yet`}</span>
        <span>today</span>
      </div>
    </div>
  );
}
