import type { ReactNode } from "react";

export type Tone = "ok" | "warn" | "bad" | "idle";
export const toneColor: Record<Tone, string> = { ok: "var(--ok)", warn: "var(--warn)", bad: "var(--bad)", idle: "var(--mute)" };

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`card-shadow rounded-3xl border border-line bg-surface p-5 sm:p-6 ${className}`}>
      {children}
    </section>
  );
}

export function CardHead({ title, icon, right }: { title: string; icon?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2.5 text-base font-semibold">
        {icon && <span className="grid h-8 w-8 place-items-center rounded-xl bg-surface-2 text-brand">{icon}</span>}
        {title}
      </h2>
      {right}
    </div>
  );
}

export function SectionTitle({ id, kicker, title, right }: { id?: string; kicker: string; title: string; right?: ReactNode }) {
  return (
    <div id={id} className="flex scroll-mt-24 flex-wrap items-end justify-between gap-3 pt-2">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.14em] text-leaf">{kicker}</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h2>
      </div>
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
          <dd className="min-w-0 break-all text-right font-mono text-[13px]">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Empty({ children = "Waiting for the board to report…" }: { children?: ReactNode }) {
  return <p className="rounded-2xl bg-surface-2 px-4 py-6 text-center text-sm text-mute">{children}</p>;
}

export function Dot({ tone, big }: { tone: Tone; big?: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full ${big ? "h-3.5 w-3.5" : "h-2 w-2"} ${tone === "ok" ? "pulse-dot" : ""}`}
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
  return <div role="status" className={`rounded-2xl border px-4 py-3 text-sm ${c}`}>{children}</div>;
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

/** Light bulb drawing that glows when on. */
export function Bulb({ on, color, size = 56 }: { on: boolean; color: string; size?: number }) {
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <span
        className="absolute inset-0 rounded-full transition-opacity duration-500"
        style={{ background: `radial-gradient(circle, ${color} 0%, transparent 70%)`, opacity: on ? 0.45 : 0 }}
      />
      <svg width={size * 0.7} height={size * 0.7} viewBox="0 0 24 24" aria-hidden className="relative">
        <path
          d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.6.4.9 1 .9 1.7v.5h5.8V16c0-.7.3-1.3.9-1.7A6.5 6.5 0 0 0 12 2.5Z"
          fill={on ? color : "transparent"}
          stroke={on ? color : "var(--mute)"}
          strokeWidth="1.6"
          style={{ transition: "fill .4s" }}
        />
        <path d="M9.5 19h5M10.3 21.5h3.4" stroke="var(--mute)" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/** Pump drawing; the impeller spins and water drops fall when running. */
export function PumpGlyph({ on, color, size = 56 }: { on: boolean; color: string; size?: number }) {
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <span
        className="absolute inset-0 rounded-full transition-opacity duration-500"
        style={{ background: `radial-gradient(circle, ${color} 0%, transparent 70%)`, opacity: on ? 0.35 : 0 }}
      />
      <svg width={size * 0.78} height={size * 0.78} viewBox="0 0 32 32" aria-hidden className="relative">
        <circle cx="13" cy="15" r="8.5" fill="none" stroke={on ? color : "var(--mute)"} strokeWidth="1.8" />
        <g className={on ? "spin" : ""} style={{ transformOrigin: "13px 15px" }}>
          {[0, 120, 240].map((a) => (
            <path key={a} d="M13 15 L13 9.2" stroke={on ? color : "var(--mute)"} strokeWidth="2.2" strokeLinecap="round" transform={`rotate(${a} 13 15)`} />
          ))}
        </g>
        <path d="M21.5 15H27v4" fill="none" stroke={on ? color : "var(--mute)"} strokeWidth="1.8" strokeLinecap="round" />
        {on && (
          <path className="drip" d="M27 22.5c-1 1.3-1.5 2.1-1.5 2.8a1.5 1.5 0 0 0 3 0c0-.7-.5-1.5-1.5-2.8Z" fill={color} />
        )}
      </svg>
    </span>
  );
}

/** Water tank with a fill level (0..1, or null when there is no reading). */
export function TankGlyph({ level, color = "var(--water)", width = 96, height = 120 }: { level: number | null; color?: string; width?: number; height?: number }) {
  const v = level === null ? 0 : Math.max(0, Math.min(1, level));
  const inner = height - 16;
  const h = inner * v;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={level === null ? "No tank reading" : `Tank ${Math.round(v * 100)}% full`}>
      <defs>
        <clipPath id="tank-clip"><rect x="8" y="8" width={width - 16} height={inner} rx="10" /></clipPath>
      </defs>
      <rect x="8" y="8" width={width - 16} height={inner} rx="10" fill="var(--surface-2)" />
      <g clipPath="url(#tank-clip)">
        <g style={{ transform: `translateY(${8 + inner - h}px)`, transition: "transform .9s cubic-bezier(.2,.7,.2,1)" }}>
          <path className="wave" d={`M-40 4 Q-30 0 -20 4 T0 4 T20 4 T40 4 T60 4 T80 4 T100 4 T120 4 T140 4 V${inner + 10} H-40Z`} fill={color} opacity=".9" />
        </g>
      </g>
      <rect x="8" y="8" width={width - 16} height={inner} rx="10" fill="none" stroke="var(--line)" strokeWidth="2" />
      {[0.25, 0.5, 0.75].map((t) => (
        <line key={t} x1={width - 8} x2={width - 16} y1={8 + inner * (1 - t)} y2={8 + inner * (1 - t)} stroke="var(--mute)" strokeOpacity=".5" strokeWidth="1.5" />
      ))}
    </svg>
  );
}

/** Accessible on/off switch. */
export function Switch({
  checked, onChange, disabled, label, color = "var(--ok)",
}: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string; color?: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative h-8 w-14 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      style={{ background: checked ? color : "var(--line)" }}
    >
      <span
        className="absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow transition-transform"
        style={{ transform: checked ? "translateX(24px)" : "none" }}
      />
    </button>
  );
}

/** Circular gauge, value 0..1. */
export function Ring({
  value, color, size = 140, stroke = 12, children,
}: { value: number; color: string; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset .8s cubic-bezier(.2,.7,.2,1), stroke .4s" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Tiny line chart of recent values (collected in the browser while the page is open). */
export function Sparkline({ data, color, height = 40, label }: { data: number[]; color: string; height?: number; label: string }) {
  if (data.length < 2) {
    return <div style={{ height }} className="grid place-items-center text-xs text-mute">Collecting {label}…</div>;
  }
  const w = 200;
  const min = Math.min(...data), max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, height - 4 - ((v - min) / span) * (height - 8)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const id = `spark-${label.replace(/\W/g, "")}`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} role="img" aria-label={`Recent ${label}`}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w} ${height} L0 ${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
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

/* ---------- small line icons ---------- */
const ic = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
export const IconWifi = () => <svg {...ic}><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 15.8a5 5 0 0 1 6.8 0" /><circle cx="12" cy="19.2" r="1" fill="currentColor" /></svg>;
export const IconLink = () => <svg {...ic}><path d="M9 15l6-6M10 6.5l1-1a4.2 4.2 0 0 1 6 6l-1 1M14 17.5l-1 1a4.2 4.2 0 0 1-6-6l1-1" /></svg>;
export const IconChip = () => <svg {...ic}><rect x="6" y="6" width="12" height="12" rx="2" /><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></svg>;
export const IconBolt = () => <svg {...ic}><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" /></svg>;
export const IconHome = () => <svg {...ic}><path d="M3 11 12 4l9 7M5 10v10h14V10" /></svg>;
export const IconDrop = () => <svg {...ic}><path d="M12 3c-3.5 4.6-6 8-6 11a6 6 0 0 0 12 0c0-3-2.5-6.4-6-11Z" /></svg>;
export const IconPlug = () => <svg {...ic}><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0V8ZM12 17v4" /></svg>;
export const IconLeafSave = () => <svg {...ic}><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z" /><path d="M5 19l6-6" /></svg>;
export const IconBulb = () => <svg {...ic}><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4.9 1 .9 1.6V16h5.2v-.5c0-.6.3-1.2.9-1.6A6 6 0 0 0 12 3Z" /></svg>;
export const IconSprout = () => <svg {...ic}><path d="M12 21v-9M12 12c0-4 3-6 7-6 0 4-3 6-7 6ZM12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5ZM5 21h14" /></svg>;
export const IconChart = () => <svg {...ic}><path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6" /></svg>;
