import type { ReactNode } from "react";

export type Tone = "ok" | "warn" | "bad" | "idle";
export const toneColor: Record<Tone, string> = { ok: "var(--ok)", warn: "var(--warn)", bad: "var(--bad)", idle: "var(--mute)" };

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`rounded-2xl border border-line bg-surface p-5 sm:p-6 ${className}`}>{children}</section>;
}

export function CardHead({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {right}
    </div>
  );
}

export function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 py-2">
          <dt className="shrink-0 text-mute">{k}</dt>
          <dd className="min-w-0 break-all text-right font-mono">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <>
      <span className="text-sm text-mute">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </>
  );
}

export function Empty({ children = "Waiting for the board to report…" }: { children?: ReactNode }) {
  return <p className="rounded-lg bg-surface-2 px-4 py-6 text-center text-sm text-mute">{children}</p>;
}

export function Dot({ tone, big }: { tone: Tone; big?: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full ${big ? "h-4 w-4" : "h-2 w-2"} ${tone === "ok" ? "pulse-dot" : ""}`}
      style={{ background: toneColor[tone] }}
    />
  );
}

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm">
      <Dot tone={tone} /> {children}
    </span>
  );
}

export function Banner({ tone, children }: { tone: "bad" | "warn"; children: ReactNode }) {
  const c = tone === "bad" ? "border-bad/30 bg-bad/10" : "border-warn/30 bg-warn/10";
  return <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${c}`}>{children}</div>;
}

/** A round LED indicator. */
export function Lamp({ on, color, size = 20 }: { on: boolean; color: string; size?: number }) {
  return (
    <span
      className="inline-block shrink-0 rounded-full border-2 transition"
      style={{
        width: size,
        height: size,
        borderColor: color,
        background: on ? color : "transparent",
        boxShadow: on ? `0 0 ${size * 0.7}px ${color}` : "none",
      }}
    />
  );
}

export function BoardLed({ pin, name, on, note, color }: { pin: string; name: string; on: boolean; note: string; color: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-3">
      <Lamp on={on} color={color} />
      <div className="min-w-0">
        <p className="font-medium">{name} <span className="text-mute">· {pin}</span></p>
        <p className="truncate text-sm text-mute">{note}</p>
      </div>
    </div>
  );
}

export function Bars({ n, tone }: { n: number; tone: "ok" | "warn" | "bad" }) {
  return (
    <div className="flex h-10 items-end gap-1" aria-label={`${n} of 4 bars`}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className="w-2.5 rounded-sm" style={{ height: `${i * 25}%`, background: i <= n ? toneColor[tone] : "var(--line)" }} />
      ))}
    </div>
  );
}

export function Leaf() {
  return (
    <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden>
      <path d="M16 29V14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M16 18c0-6 4-10 11-10 0 7-4 11-11 10Z" fill="currentColor" />
      <path d="M16 22c0-5-3-8-9-8 0 6 3 9 9 8Z" fill="currentColor" opacity=".7" />
    </svg>
  );
}
