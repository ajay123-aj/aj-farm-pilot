import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LogoTile } from "./Brand";
import { VisitTracker } from "./VisitTracker";
import { ContactForm } from "./ContactForm";
import { ThemeButton } from "./theme";

export const metadata: Metadata = {
  title: "AJ Farm · Smart farm control from your phone",
  description:
    "Lights, drip irrigation, tank filling, water level, mains power and battery: watch and control your farm live from one simple dashboard.",
};

/* Public landing page. New clients sign up at /signup; the dashboard is behind /login. */
export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <VisitTracker />
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <Features />
        <HowItWorks />
        <Safety />
        <Hardware />
        <Cta />
        <Contact />
      </main>
      <footer className="border-t border-line px-4 py-8 text-center text-sm text-mute">
        <p className="flex items-center justify-center gap-2 font-medium text-ink">
          <LogoTile size={22} /> AJ Farm Pilot
        </p>
        <p className="mt-1">ESP32 · MQTT · built for Indian farms</p>
      </footer>
    </div>
  );
}

/* ---------------- header ---------------- */

function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
      <div className="card-shadow mx-auto flex max-w-6xl items-center gap-3 rounded-2xl border border-line bg-surface/85 px-3 py-2 backdrop-blur-md sm:px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <LogoTile size={36} />
          <span className="leading-tight">
            <span className="block font-bold tracking-tight">AJ Farm</span>
            <span className="block text-xs text-mute">Pilot</span>
          </span>
        </Link>
        <nav aria-label="Page" className="ml-6 hidden items-center gap-1 text-sm md:flex">
          {[["#features", "Features"], ["#how", "How it works"], ["#safety", "Safety"], ["#hardware", "Hardware"], ["#contact", "Contact"]].map(([h, l]) => (
            <a key={h} href={h} className="rounded-lg px-3 py-1.5 text-mute transition hover:bg-surface-2 hover:text-ink">{l}</a>
          ))}
        </nav>
        <ThemeButton className="ml-auto h-10 w-10 rounded-xl" />
        <Link
          href="/signup"
          className="hidden h-10 items-center rounded-xl border border-line px-4 text-sm font-semibold transition hover:bg-surface-2 sm:inline-flex"
        >
          Sign up
        </Link>
        <Link
          href="/login"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink shadow-sm transition hover:brightness-110"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
          </svg>
          Sign in
        </Link>
      </div>
    </header>
  );
}

/* ---------------- hero ---------------- */

function Hero() {
  return (
    <section className="px-3 pt-6 sm:px-6">
      <div
        className="card-shadow relative isolate mx-auto max-w-6xl overflow-hidden rounded-[2rem] px-6 py-12 text-white sm:px-10 sm:py-16"
        style={{ background: "linear-gradient(165deg, #0f3d26 0%, #1f6a3c 45%, #6fae3a 100%)" }}
      >
        <svg className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" aria-hidden>
          <g className="breathe">
            <circle cx="640" cy="120" r="80" fill="#ffd24a" opacity=".14" />
            <circle cx="640" cy="120" r="42" fill="#ffd24a" opacity=".8" />
          </g>
          <path d="M0 300 C160 250 300 270 420 285 S680 250 800 270 V400 H0Z" fill="#000" opacity=".12" />
          <path d="M0 335 C180 300 360 320 520 330 S720 310 800 320 V400 H0Z" fill="#000" opacity=".2" />
          {Array.from({ length: 13 }).map((_, i) => (
            <path key={i} d={`M${400 + (i - 6) * 26} 330 L${400 + (i - 6) * 150} 400`} stroke="#fff" strokeOpacity=".08" strokeWidth="3" />
          ))}
        </svg>

        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-xs font-medium backdrop-blur-sm">
              <span className="pulse-dot h-2 w-2 rounded-full bg-[#8cf0b0]" /> Live farm control
            </p>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              Your whole farm,<br />in your pocket.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/85">
              Switch lights, water your crops, fill the tank from the well and see if the power is on,
              all from one simple screen, wherever you are.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="inline-flex h-12 items-center rounded-xl bg-white px-6 font-semibold text-[#14532d] shadow-lg transition hover:brightness-95">
                Create an account
              </Link>
              <Link href="/login" className="inline-flex h-12 items-center rounded-xl border border-white/35 px-6 font-semibold transition hover:bg-white/10">
                Sign in to your farm
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/80">
              <li>✓ Works on any phone</li>
              <li>✓ Schedules run even offline</li>
              <li>✓ Pumps protected automatically</li>
            </ul>
          </div>

          <PhonePreview />
        </div>
      </div>
    </section>
  );
}

/** A small picture of the dashboard, drawn with plain HTML (no screenshots to go stale). */
function PhonePreview() {
  const tiles = [
    { l: "Light", v: "ON", s: "231 V AC", c: "#178a4a" },
    { l: "Battery", v: "⚡ 86%", s: "charging", c: "#178a4a" },
    { l: "Tank", v: "72%", s: "≈ 720 L", c: "#1e88c8" },
    { l: "Pumps", v: "1 / 2", s: "drip running", c: "#1e88c8" },
  ];
  return (
    <div className="mx-auto w-full max-w-sm rounded-[2rem] border border-white/25 bg-white/10 p-3 backdrop-blur-md">
      <div className="rounded-[1.5rem] bg-[#f3f5ee] p-4 text-[#14201a] shadow-2xl">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold">AJ Farm</p>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#178a4a]/12 px-2 py-0.5 text-[11px] font-semibold text-[#178a4a]">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#178a4a]" /> Online
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {tiles.map((t) => (
            <div key={t.l} className="rounded-2xl border border-[#dfe6d9] bg-white p-3">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#5d6b62]">{t.l}</p>
              <p className="text-xl font-semibold" style={{ color: t.c }}>{t.v}</p>
              <p className="text-[11px] text-[#5d6b62]">{t.s}</p>
            </div>
          ))}
        </div>
        <div className="mt-2 space-y-1.5 rounded-2xl border border-[#dfe6d9] bg-white p-3">
          {[["Light 1", true], ["Light 2", false], ["Drip pump", true], ["Tank fill pump", false]].map(([n, on]) => (
            <div key={String(n)} className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: on ? "#f5b81c" : "#dfe6d9", boxShadow: on ? "0 0 8px #f5b81c" : "none" }} />
                {n}
              </span>
              <span className="relative h-5 w-9 rounded-full" style={{ background: on ? "#178a4a" : "#dfe6d9" }}>
                <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow" style={{ left: on ? 18 : 2 }} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- icons ---------------- */

const ic = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const I = {
  Bulb: () => <svg {...ic}><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4.9 1 .9 1.6V16h5.2v-.5c0-.6.3-1.2.9-1.6A6 6 0 0 0 12 3Z" /></svg>,
  Drop: () => <svg {...ic}><path d="M12 3c-3.5 4.6-6 8-6 11a6 6 0 0 0 12 0c0-3-2.5-6.4-6-11Z" /></svg>,
  Tank: () => <svg {...ic}><rect x="5" y="4" width="14" height="16" rx="2" /><path d="M5 13c2.3-1.3 4.7 1.3 7 0s4.7 1.3 7 0" /></svg>,
  Gauge: () => <svg {...ic}><path d="M4 18a8 8 0 1 1 16 0" /><path d="M12 18l4-6" /></svg>,
  Plug: () => <svg {...ic}><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0V8ZM12 17v4" /></svg>,
  Battery: () => <svg {...ic}><rect x="3" y="7" width="16" height="10" rx="2" /><path d="M21 11v2M11 9l-2 3h4l-2 3" /></svg>,
  Leaf: () => <svg {...ic}><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z" /><path d="M5 19l6-6" /></svg>,
  Clock: () => <svg {...ic}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
};

/* ---------------- features ---------------- */

const FEATURES: { icon: ReactNode; title: string; text: string; color: string }[] = [
  { icon: <I.Bulb />, title: "Smart lights", text: "Turn 4 farm lights on or off with one tap, or set a daily timetable: on at sunset, off at sunrise.", color: "var(--bulb)" },
  { icon: <I.Drop />, title: "Drip irrigation", text: "Run the drip pump by hand or on a schedule: every morning, one time, or every few hours.", color: "var(--water)" },
  { icon: <I.Tank />, title: "Auto tank filling", text: "The well pump fills the tank when it gets low and stops by itself when it's full. No overflow.", color: "var(--water)" },
  { icon: <I.Gauge />, title: "Live water level", text: "See how full the tank is in % and litres, measured by a waterproof ultrasonic sensor.", color: "var(--info)" },
  { icon: <I.Plug />, title: "Power cut alert", text: "Know at once if the light (mains) has gone at the farm, and when it comes back.", color: "var(--warn)" },
  { icon: <I.Battery />, title: "Battery & charging", text: "Battery % and voltage live, with a charging sign whenever the charger is working.", color: "var(--ok)" },
  { icon: <I.Leaf />, title: "Power saving mode", text: "Set a battery limit. Below it the pumps stop so the controller and internet keep running.", color: "var(--leaf)" },
  { icon: <I.Clock />, title: "Works without internet", text: "Schedules live on the board itself. If the network drops, your lights and pumps still run on time.", color: "var(--brand)" },
];

function Features() {
  return (
    <section id="features" className="scroll-mt-24 px-3 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <Heading kicker="Features" title="Everything your farm needs, on one screen" text="Made to be simple: big buttons, clear colours, and no technical words you need to learn." />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <article key={f.title} className="card-shadow rounded-3xl border border-line bg-surface p-5 transition hover:-translate-y-0.5">
              <span className="grid h-11 w-11 place-items-center rounded-2xl" style={{ background: `color-mix(in srgb, ${f.color} 16%, transparent)`, color: f.color }}>
                {f.icon}
              </span>
              <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-mute">{f.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- how it works ---------------- */

function HowItWorks() {
  const steps = [
    { n: "1", title: "Sensors & switches at the farm", text: "Relays switch your lights and pumps. Sensors read the tank level, mains power and battery." },
    { n: "2", title: "ESP32 controller sends it live", text: "A small ESP32 board connects through a 4G WiFi router and reports every few seconds." },
    { n: "3", title: "You watch and control", text: "Open the dashboard on your phone or computer, see everything at a glance, tap to change." },
  ];
  return (
    <section id="how" className="scroll-mt-24 bg-surface-2/60 px-3 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <Heading kicker="How it works" title="Three simple parts" />
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.n} className="relative rounded-3xl border border-line bg-surface p-6">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-brand text-lg font-bold text-brand-ink">{s.n}</span>
              <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-mute">{s.text}</p>
              {i < steps.length - 1 && (
                <span aria-hidden className="absolute top-10 -right-3 hidden text-2xl text-leaf md:block">›</span>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------------- safety ---------------- */

function Safety() {
  const items = [
    ["No dry running", "The drip pump will not start when the tank is almost empty."],
    ["No overflow", "Tank filling always stops at your 'full' level, in every mode."],
    ["Motor rest", "The well motor stops after a maximum run time and rests before starting again."],
    ["Battery protection", "Power saving keeps the controller alive instead of draining the battery on pumps."],
    ["Safe restarts", "After a reboot, pumps stay off until you or the schedule turn them on."],
    ["Private login", "Each account sees and controls only its own boards."],
  ];
  return (
    <section id="safety" className="scroll-mt-24 px-3 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto grid max-w-6xl items-start gap-10 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <Heading kicker="Safety first" title="It protects your pumps for you" text="Pumps and motors are costly. AJ Farm watches the water and the battery and stops a pump before it gets hurt." left />
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map(([t, d]) => (
            <li key={t} className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ok/15 text-sm font-bold text-ok">✓</span>
              <span>
                <span className="block font-semibold">{t}</span>
                <span className="block text-sm text-mute">{d}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------------- hardware ---------------- */

function Hardware() {
  const parts = [
    ["ESP32", "the controller"],
    ["Relay modules", "4 lights + 2 pumps"],
    ["JSN-SR04T", "waterproof tank sensor"],
    ["ZMPT101B", "mains power sensor"],
    ["12 V battery", "backup power"],
    ["JioFi 4G router", "internet at the farm"],
  ];
  return (
    <section id="hardware" className="scroll-mt-24 bg-surface-2/60 px-3 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <Heading kicker="Hardware" title="Built from simple, low-cost parts" text="Easy to find in any electronics shop. Full wiring guide and pin map included." />
        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {parts.map(([n, d]) => (
            <div key={n} className="rounded-2xl border border-line bg-surface p-4 text-center">
              <p className="font-semibold">{n}</p>
              <p className="mt-0.5 text-xs text-mute">{d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- call to action ---------------- */

function Cta() {
  return (
    <section className="px-3 py-16 sm:px-6 sm:py-20">
      <div className="card-shadow mx-auto flex max-w-4xl flex-col items-center rounded-[2rem] border border-line bg-surface px-6 py-12 text-center">
        <LogoTile size={56} />
        <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Ready to check on your farm?</h2>
        <p className="mt-3 max-w-lg text-mute">Create an account, add your board, and see live status and control your lights and pumps.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="inline-flex h-12 items-center rounded-xl bg-brand px-8 font-semibold text-brand-ink shadow-sm transition hover:brightness-110">
            Create an account
          </Link>
          <Link href="/login" className="inline-flex h-12 items-center rounded-xl border border-line px-8 font-semibold transition hover:bg-surface-2">
            Sign in
          </Link>
        </div>
        <p className="mt-5 text-sm text-mute">
          Questions first? <a href="#contact" className="font-medium text-brand hover:underline">Contact us</a>
        </p>
      </div>
    </section>
  );
}

/* ---------------- contact ---------------- */

function Contact() {
  const points: { icon: ReactNode; title: string; text: string }[] = [
    { icon: <I.Leaf />, title: "Free advice for your farm", text: "Tell us your lights, pumps and tank. We suggest what you need." },
    { icon: <I.Plug />, title: "Help with parts & wiring", text: "Which relay, sensor and battery to buy, and how to connect them." },
    { icon: <I.Clock />, title: "Quick reply", text: "We call or email you back, usually within one working day." },
  ];
  return (
    <section id="contact" className="scroll-mt-24 px-3 pb-16 sm:px-6 sm:pb-20">
      <div className="card-shadow mx-auto grid max-w-6xl overflow-hidden rounded-[2rem] border border-line bg-surface lg:grid-cols-[1fr_1.2fr]">
        <div
          className="relative isolate px-6 py-10 text-white sm:px-10 sm:py-12"
          style={{ background: "linear-gradient(165deg, #0f3d26 0%, #1f6a3c 55%, #4f8f33 100%)" }}
        >
          <svg className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 400 400" preserveAspectRatio="xMidYMax slice" aria-hidden>
            <circle cx="340" cy="70" r="60" fill="#ffd24a" opacity=".12" />
            <path d="M0 330 C100 300 220 320 400 300 V400 H0Z" fill="#000" opacity=".15" />
          </svg>
          <p className="text-xs font-semibold uppercase tracking-[.14em] text-[#b8f0c8]">Contact us</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Talk to us about your farm</h2>
          <p className="mt-3 text-white/80">Leave your name, mobile and email. We&apos;ll get back to you to help you set up AJ Farm.</p>
          <ul className="mt-8 space-y-5">
            {points.map((p) => (
              <li key={p.title} className="flex gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/12">{p.icon}</span>
                <span>
                  <span className="block font-semibold">{p.title}</span>
                  <span className="block text-sm text-white/75">{p.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="px-6 py-10 sm:px-10 sm:py-12">
          <h3 className="text-xl font-semibold">Send us a message</h3>
          <p className="mt-1 mb-6 text-sm text-mute">Fields marked <span className="text-bad">*</span> are required.</p>
          <ContactForm />
        </div>
      </div>
    </section>
  );
}

function Heading({ kicker, title, text, left }: { kicker: string; title: string; text?: string; left?: boolean }) {
  return (
    <div className={left ? "" : "mx-auto max-w-2xl text-center"}>
      <p className="text-xs font-semibold uppercase tracking-[.14em] text-leaf">{kicker}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-mute">{text}</p>}
    </div>
  );
}
