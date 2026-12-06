"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Analytics, ReportRange } from "@/lib/types";
import { useBoardApi } from "./board-context";
import { kindLabel } from "@/lib/channels";
import { fmtHM, fmtHour } from "@/lib/time-format";
import { useHour12 } from "../clock";
import { Card, CardHead, Empty, IconBolt, IconBulb, IconChip, IconDrop, IconSprout } from "./ui";

const RANGES: { key: ReportRange; label: string }[] = [
  { key: "24h", label: "24 hours" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
];

/** "0", "45 min", "3 h 20 min", "41 h" */
export function hm(sec: number): string {
  const m = Math.round(sec / 60);
  if (!m) return sec > 0 ? "< 1 min" : "0";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h >= 24 || !(m % 60) ? `${h} h` : `${h} h ${m % 60} min`;
}

const litres = (n: number) => `${n.toLocaleString("en-IN")} L`;
const wall = (s: string) => Date.parse(s.replace(" ", "T") + "Z");
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const stampLabel = (s: string, range: ReportRange, h12: boolean) =>
  range === "24h" ? fmtHM(s.slice(11, 16), h12) : `${shortDay(s.slice(0, 10))}${range === "7d" ? `, ${fmtHM(s.slice(11, 16), h12)}` : ""}`;

/** Analysis of one board's history (stored by the dashboard server). */
export function Reports({ onUnauthorized }: { onUnauthorized: () => void }) {
  const api = useBoardApi();
  const [range, setRange] = useState<ReportRange>("7d");
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const unauthorized = useRef(onUnauthorized);
  useEffect(() => { unauthorized.current = onUnauthorized; });
  const url = api(`/analytics?range=${range}`);
  const h12 = useHour12();

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (res.status === 401) { unauthorized.current(); return; }
        const body = (await res.json().catch(() => ({}))) as Analytics & { error?: string };
        if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
        if (alive) { setData(body); setError(null); }
      } catch (e) {
        if (alive) setError((e as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, [url]);

  const d = data?.range === range ? data : null;
  const lights = d?.outputs.filter((o) => o.kind === "light") ?? [];
  const pumps = d?.outputs.filter((o) => o.kind !== "light") ?? [];
  const sum = (a: { totalSec: number }[]) => a.reduce((s, o) => s + o.totalSec, 0);

  return (
    <div className="space-y-6">
      {/* Range: one control row above the charts */}
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Report range" className="inline-flex rounded-xl border border-line bg-surface p-1">
          {RANGES.map((r) => (
            <button
              key={r.key}
              role="tab"
              aria-selected={range === r.key}
              onClick={() => { setRange(r.key); setLoading(true); }}
              className={`h-8 rounded-lg px-3 text-sm font-medium transition ${range === r.key ? "bg-brand text-brand-ink" : "text-mute hover:bg-surface-2"}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        {d && <span className="text-xs text-mute">{stampLabel(d.from, "7d", h12)} → {stampLabel(d.to, "7d", h12)} · farm time</span>}
        {loading && d && <span className="text-xs text-mute">Updating…</span>}
      </div>

      {error && <p role="alert" className="rounded-2xl border border-bad/30 bg-bad/10 px-4 py-3 text-sm">{error}</p>}

      {!d ? (
        <Card><Empty>{loading ? "Loading reports…" : "No report data."}</Empty></Card>
      ) : (
        <>
          {/* Headline numbers */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat label="Pumps ran" value={hm(sum(pumps))} sub={`${pumps.reduce((s, o) => s + o.runs, 0)} runs`} />
            <Stat label="Lights on" value={hm(sum(lights))} sub={`${lights.length} lights`} />
            <Stat
              label="Water (estimate)"
              value={d.tank.usedL !== null ? `${litres(d.tank.usedL)} used` : d.tank.minPct !== null ? `${d.tank.minPct}–${d.tank.maxPct}%` : "—"}
              sub={d.tank.filledL !== null ? `${litres(d.tank.filledL)} filled in` : "tank level range"}
            />
            <Stat
              label="Power cuts"
              value={String(d.grid.outages)}
              sub={d.grid.outages ? `${hm(d.grid.offSec)} without mains` : "mains stayed on"}
            />
            <Stat
              label="Board online"
              value={d.board.onlinePct !== null ? `${d.board.onlinePct}%` : "—"}
              sub={d.board.offlineCount ? `offline ${d.board.offlineCount}× · ${hm(d.board.offlineSec)}` : "no outages seen"}
            />
            <Stat label="Restarts" value={String(d.board.reboots)} sub="board reboots" />
            <Stat label="Power saving" value={hm(d.powerSavingSec)} sub="pumps held off by battery" />
            <Stat label="Changes by people" value={String(d.userActions)} sub={d.board.avgRssi !== null ? `avg WiFi ${d.board.avgRssi} dBm` : "switches & settings"} />
          </div>

          {d.readingsCount === 0 && !d.outputs.some((o) => o.totalSec) && (
            <p className="rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm text-mute">
              No history in this range yet. The dashboard server records the board while it is running: a reading every few minutes, and every on/off as it happens.
            </p>
          )}

          {/* Tank and battery over time */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card>
              <CardHead title="Tank level" icon={<IconDrop />} right={d.tank.minPct !== null ? <span className="text-sm text-mute">{d.tank.minPct}% – {d.tank.maxPct}%</span> : null} />
              <LineChart
                points={d.tank.points.map((p) => ({ at: p.at, v: p.pct }))}
                from={d.from} to={d.to} range={range}
                color="var(--water)" unit="%" label="tank level"
              />
            </Card>
            <Card>
              <CardHead title="Battery" icon={<IconBolt />} right={d.battery.avgPct !== null ? <span className="text-sm text-mute">avg {d.battery.avgPct}% · low {d.battery.minPct}%</span> : null} />
              <LineChart
                points={d.battery.points.map((p) => ({ at: p.at, v: p.pct, extra: p.v !== null ? `${p.v.toFixed(2)} V` : undefined }))}
                from={d.from} to={d.to} range={range}
                color="var(--leaf)" unit="%" label="battery charge"
              />
            </Card>
            <Card className="xl:col-span-2">
              <CardHead title="Soil moisture" icon={<IconSprout />}
                right={d.soil.avgPct !== null ? <span className="text-sm text-mute">avg {d.soil.avgPct}% · {d.soil.minPct}% – {d.soil.maxPct}%</span> : null} />
              <LineChart
                points={d.soil.points.map((p) => ({ at: p.at, v: p.pct }))}
                from={d.from} to={d.to} range={range}
                color="#a1662f" unit="%" label="soil moisture"
              />
              <p className="mt-2 text-xs text-mute">
                {d.soil.avgPct !== null
                  ? "0% = dry soil, 100% = wet. A rise shows watering (or rain); a slow fall shows the soil drying out."
                  : "Soil moisture is saved once the board runs firmware 2.3 or newer with a soil sensor on GPIO 39. Check the Water page: when it shows a soil %, this chart fills in from then on."}
              </p>
            </Card>
          </div>

          {/* Run time per output: one small chart each */}
          <Card>
            <CardHead title={range === "24h" ? "Run time per hour" : "Run time per day"} icon={<IconChip />} />
            {d.outputs.length ? (
              <>
                <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2">
                  {[...pumps, ...lights].map((o) => (
                    <div key={o.id}>
                      <div className="mb-2 flex items-baseline justify-between gap-3">
                        <p className="flex min-w-0 items-center gap-2 font-medium">
                          <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: o.kind === "light" ? "var(--bulb)" : "var(--water)" }} />
                          <span className="truncate">{o.name}</span>
                          <span className="shrink-0 text-xs font-normal text-mute">{kindLabel(o.kind).toLowerCase()}</span>
                        </p>
                        <p className="shrink-0 text-sm tabular-nums">
                          <b>{hm(o.totalSec)}</b>
                          <span className="text-mute"> · {o.runs} run{o.runs === 1 ? "" : "s"}{o.longestSec ? ` · longest ${hm(o.longestSec)}` : ""}</span>
                        </p>
                      </div>
                      <Columns values={o.perBucket} labels={d.buckets} range={range} color={o.kind === "light" ? "var(--bulb)" : "var(--water)"} name={o.name} />
                    </div>
                  ))}
                </div>
                <details className="group mt-6 rounded-2xl bg-surface-2 px-4 py-2 text-sm">
                  <summary className="cursor-pointer list-none py-1 font-medium text-mute group-open:text-ink">
                    <span className="inline-block transition group-open:rotate-90">›</span> Show as table
                  </summary>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-[13px] tabular-nums">
                      <thead>
                        <tr className="border-b border-line text-mute">
                          <th className="py-1.5 pr-3 font-medium">{range === "24h" ? "Hour" : "Day"}</th>
                          {d.outputs.map((o) => <th key={o.id} className="px-2 py-1.5 font-medium">{o.name}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {d.buckets.map((b, i) => (
                          <tr key={b}>
                            <td className="py-1.5 pr-3 whitespace-nowrap">{range === "24h" ? b : shortDay(b)}</td>
                            {d.outputs.map((o) => <td key={o.id} className="px-2 py-1.5 whitespace-nowrap">{hm(o.perBucket[i])}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            ) : <Empty>No outputs reported yet.</Empty>}
          </Card>

          {/* Power cuts */}
          <Card>
            <CardHead title="Power cuts (mains)" icon={<IconBulb />} right={d.grid.outages ? <span className="text-sm text-mute">longest {hm(d.grid.longestSec)}</span> : null} />
            {d.grid.recent.length ? (
              <ul className="divide-y divide-line text-sm">
                {d.grid.recent.map((o) => (
                  <li key={o.start} className="flex items-center justify-between gap-3 py-2">
                    <span>{stampLabel(o.start, "7d", h12)} → {o.end ? (o.end.slice(0, 10) === o.start.slice(0, 10) ? fmtHM(o.end.slice(11, 16), h12) : stampLabel(o.end, "7d", h12)) : <b>still off</b>}</span>
                    <span className="font-medium tabular-nums">{hm(o.sec)}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty>No power cuts recorded in this range.</Empty>}
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card-shadow rounded-2xl border border-line bg-surface p-4">
      <p className="text-xs font-medium text-mute">{label}</p>
      <p className="mt-1 truncate text-xl font-semibold">{value}</p>
      <p className="mt-0.5 truncate text-xs text-mute">{sub}</p>
    </div>
  );
}

/* ---------------- charts ---------------- */

const H = 170;

/**
 * Line over time, 0-100 scale, single series (the card title names it).
 * Gaps (null) break the line. Hover / touch shows a crosshair and the value.
 */
function LineChart({
  points, from, to, range, color, unit, label,
}: {
  points: { at: string; v: number | null; extra?: string }[];
  from: string; to: string; range: ReportRange; color: string; unit: string; label: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const h12 = useHour12();
  const has = points.some((p) => p.v !== null);
  if (!has) return <div style={{ height: H }} className="grid place-items-center rounded-2xl bg-surface-2 text-sm text-mute">No {label} readings in this range</div>;

  const t0 = wall(from), t1 = Math.max(wall(to), t0 + 1);
  const W = 600;
  const x = (at: string) => ((wall(at) - t0) / (t1 - t0)) * W;
  const y = (v: number) => H - 6 - (Math.max(0, Math.min(100, v)) / 100) * (H - 12);

  // Path segments between gaps
  const segs: string[] = [];
  let cur = "";
  for (const p of points) {
    if (p.v === null) { if (cur) segs.push(cur); cur = ""; continue; }
    cur += `${cur ? "L" : "M"}${x(p.at).toFixed(1)} ${y(p.v).toFixed(1)}`;
  }
  if (cur) segs.push(cur);
  const areas = segs.map((s) => {
    const xs = [...s.matchAll(/[ML](-?[\d.]+) /g)].map((m) => m[1]);
    return `${s}L${xs[xs.length - 1]} ${H}L${xs[0]} ${H}Z`;
  });

  const valid = points.filter((p) => p.v !== null);
  const last = valid[valid.length - 1];
  const hp = hover !== null ? valid[hover] : null;

  function move(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const tx = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0);
    let best = 0, bd = Infinity;
    valid.forEach((p, i) => { const dd = Math.abs(wall(p.at) - tx); if (dd < bd) { bd = dd; best = i; } });
    setHover(best);
  }

  const pct = (at: string) => `${(x(at) / W) * 100}%`;

  return (
    <div>
      <div className="flex gap-2">
        {/* y ticks */}
        <div className="relative w-9 shrink-0 text-right text-[11px] tabular-nums text-mute" style={{ height: H }}>
          {[100, 50, 0].map((v) => (
            <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: y(v) }}>{v}{unit}</span>
          ))}
        </div>
        <div
          className="relative min-w-0 flex-1 touch-pan-y"
          style={{ height: H }}
          onPointerMove={move}
          onPointerDown={move}
          onPointerLeave={() => setHover(null)}
          role="img"
          aria-label={`${label} over time${last?.v !== null && last ? `, latest ${last.v}${unit}` : ""}`}
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {[100, 50, 0].map((v) => (
              <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} stroke={v === 0 ? "var(--mute)" : "var(--line)"} strokeOpacity={v === 0 ? 0.5 : 1} strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
            {areas.map((a, i) => <path key={i} d={a} fill={color} fillOpacity=".1" />)}
            {segs.map((s, i) => (
              <path key={i} d={s} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {/* end dot + label (HTML so it stays round when the chart stretches) */}
          {last && last.v !== null && hover === null && (
            <>
              <span className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: pct(last.at), top: y(last.v), background: color, boxShadow: "0 0 0 2px var(--surface)" }} />
              <span className="absolute -translate-x-full -translate-y-full pr-1.5 pb-1 text-xs font-semibold tabular-nums" style={{ left: pct(last.at), top: y(last.v) }}>{last.v}{unit}</span>
            </>
          )}
          {hp && hp.v !== null && (
            <>
              <span className="pointer-events-none absolute inset-y-0 w-px bg-mute/40" style={{ left: pct(hp.at) }} />
              <span className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: pct(hp.at), top: y(hp.v), background: color, boxShadow: "0 0 0 2px var(--surface)" }} />
              <span
                className="card-shadow pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap"
                style={{ left: pct(hp.at), transform: `translateX(${x(hp.at) > W * 0.7 ? "calc(-100% - 8px)" : "8px"})` }}
              >
                <span className="block text-mute">{stampLabel(hp.at, range === "24h" ? "24h" : "7d", h12)}</span>
                <b className="tabular-nums">{hp.v}{unit}</b>{hp.extra ? <span className="text-mute"> · {hp.extra}</span> : null}
              </span>
            </>
          )}
        </div>
      </div>
      <TimeAxis from={from} to={to} range={range} />
    </div>
  );
}

function TimeAxis({ from, to, range }: { from: string; to: string; range: ReportRange }) {
  const h12 = useHour12();
  const t0 = wall(from), t1 = wall(to);
  const mid = new Date((t0 + t1) / 2).toISOString().slice(0, 19).replace("T", " ");
  const fmt = (s: string) => (range === "24h" ? fmtHM(s.slice(11, 16), h12) : shortDay(s.slice(0, 10)));
  return (
    <div className="mt-1 ml-11 flex justify-between text-[11px] text-mute">
      <span>{fmt(from)}</span><span>{fmt(mid)}</span><span>{range === "24h" ? "now" : "today"}</span>
    </div>
  );
}

/** Columns: seconds ON per hour / day for one output. Hover a column for its value. */
function Columns({ values, labels, range, color, name }: { values: number[]; labels: string[]; range: ReportRange; color: string; name: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const h12 = useHour12();
  const max = Math.max(...values, 0);
  const h = 96;
  // Clean top tick: 15 / 30 min, 1 / 2 / 4 / 6 / 12 / 24 h
  const steps = [900, 1800, 3600, 7200, 14400, 21600, 43200, 86400];
  const top = steps.find((s) => s >= max) ?? Math.max(max, 1);
  const label = (i: number) => {
    if (range !== "24h") return shortDay(labels[i]);
    const hr = Number(labels[i].slice(0, 2));
    return `${fmtHour(hr, h12)}–${fmtHour(hr + 1, h12)}`;
  };

  return (
    <div>
      <div className="relative" style={{ height: h + 18 }}>
        <span className="absolute top-0 left-0 text-[11px] tabular-nums text-mute">{max ? hm(top) : ""}</span>
        <div className="absolute inset-x-0 border-t border-line" style={{ top: 18 }} aria-hidden />
        <div className="absolute inset-x-0 bottom-0 border-t border-mute/50" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-[2px]" style={{ height: h }} onPointerLeave={() => setHover(null)}>
          {values.map((v, i) => (
            <div
              key={i}
              className="flex h-full flex-1 items-end justify-center"
              onPointerEnter={() => setHover(i)}
              onPointerDown={() => setHover(i)}
              aria-label={`${name}, ${label(i)}: ${hm(v)}`}
              role="img"
            >
              <div
                className="w-full max-w-6 rounded-t-[4px] transition-opacity"
                style={{
                  height: v ? `${Math.max(2, (v / top) * 100)}%` : 0,
                  background: color,
                  opacity: hover === null || hover === i ? 1 : 0.45,
                }}
              />
            </div>
          ))}
        </div>
        {hover !== null && (
          <span
            className="card-shadow pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-surface px-2 py-1 text-xs whitespace-nowrap"
            style={{ left: `${((hover + 0.5) / values.length) * 100}%`, transform: `translateX(${hover / values.length > 0.6 ? "-100%" : "0"})` }}
          >
            <span className="text-mute">{label(hover)}</span> · <b className="tabular-nums">{hm(values[hover])}</b>
          </span>
        )}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-mute">
        <span>{range === "24h" ? labels[0] : shortDay(labels[0])}</span>
        <span>{range === "24h" ? "now" : "today"}</span>
      </div>
    </div>
  );
}
