import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LogoTile } from "./Brand";
import { VisitTracker } from "./VisitTracker";
import { ContactForm } from "./ContactForm";
import { AskKitButton } from "./AskKitButton";
import { HeroSlider } from "./HeroSlider";
import Image from "next/image";
import { ThemeButton } from "./theme";
import { SITE, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  description: SITE.description,
  alternates: { canonical: "/" },
  openGraph: { url: "/", title: SITE.title, description: SITE.description },
};

/* Public landing page. New clients sign up at /signup; the dashboard is behind /login. */
export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <StructuredData />
      <VisitTracker />
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <Stats />
        <Features />
        <Sensors />
        <UseCases />
        <WhatsNew />
        <HowItWorks />
        <Safety />
        <Hardware />
        <Faq />
        <Cta />
        <Contact />
      </main>
      <SiteFooter />
    </div>
  );
}

/* ---------------- structured data (Google rich results) ---------------- */

/** schema.org JSON-LD: who we are, the site, the app, and the FAQ shown on the page. */
function StructuredData() {
  const org = { "@type": "Organization", "@id": siteUrl("/#org"), name: SITE.name, url: siteUrl("/"), logo: siteUrl("/apple-icon") };
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      org,
      { "@type": "WebSite", "@id": siteUrl("/#website"), name: SITE.name, url: siteUrl("/"), inLanguage: "en-IN", publisher: { "@id": org["@id"] } },
      {
        "@type": "SoftwareApplication",
        name: SITE.name,
        url: siteUrl("/"),
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Farm automation",
        operatingSystem: "Web browser (Android, iPhone, Windows, Mac)",
        description: SITE.description,
        featureList: FEATURES.map((f) => f.title),
        publisher: { "@id": org["@id"] },
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
      },
    ],
  };
  // "<" escaped so text can never close the script tag
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/* ---------------- header ---------------- */

const NAV = [["#features", "Features"], ["#sensors", "Sensors"], ["#uses", "Who it's for"], ["#how", "How it works"], ["#safety", "Safety"], ["#hardware", "M1 kit"], ["#faq", "FAQ"], ["#contact", "Contact"]] as const;

function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
      <div className="card-shadow mx-auto flex max-w-6xl items-center gap-3 rounded-2xl border border-line bg-surface/85 px-3 py-2 backdrop-blur-md sm:px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <LogoTile size={36} />
          <span className="leading-tight">
            <span className="block font-bold tracking-tight">AJ Farm</span>
            <span className="block text-xs font-semibold text-brand">Pilot</span>
          </span>
        </Link>
        <nav aria-label="Page" className="ml-6 hidden items-center gap-1 text-sm md:flex">
          {NAV.map(([h, l]) => (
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

/** Hero slider: the main promise, the all-in-one M1 kit, then one slide per sensor. */
function Hero() {
  const labels = ["Overview", "M1 kit", ...SENSORS.map((x) => x.short)];
  return (
    <section aria-label="Highlights" className="px-3 pt-6 sm:px-6">
      <div
        className="card-shadow relative isolate mx-auto max-w-6xl overflow-hidden rounded-[2rem] text-white"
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

        <HeroSlider label="AJ Farm Pilot highlights" labels={labels}>
          {/* 1. The main promise (the page's only h1) */}
          <Slide visual={<PhonePreview />}>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-xs font-medium backdrop-blur-sm">
              <span className="pulse-dot h-2 w-2 rounded-full bg-[#8cf0b0]" /> Live farm control
            </p>
            <h1 className="mt-3 text-[2.1rem] font-semibold leading-[1.05] tracking-tight sm:mt-4 sm:text-5xl xl:text-6xl">
              <span className="mb-2 block text-sm font-medium tracking-normal text-[#b8f0c8] sm:mb-3 sm:text-lg">Smart farm automation &amp; mobile pump controller</span>
              Your whole farm,<br />in your pocket.
            </h1>
            <p className={heroText}>
              Switch farm lights, run water pumps and borewell motors, water only when the soil is dry,
              keep the tank full automatically and know the moment the power goes. Every farm you own on one simple screen, from any phone.
            </p>
            <div className={heroActions}>
              <Link href="/signup" className={heroBtn}>Create an account</Link>
              <Link href="/login" className={heroBtn2}>Sign in<span className="hidden sm:inline">&nbsp;to your farm</span></Link>
            </div>
            <ul className="mt-6 hidden flex-wrap gap-x-6 gap-y-2 text-sm text-white/80 sm:flex">
              <li>✓ Works on any phone</li>
              <li>✓ Schedules run even offline</li>
              <li>✓ Each pump guarded by the tank sensor</li>
              <li>✓ Waters only when the soil is dry</li>
            </ul>
          </Slide>

          {/* 2. The all-in-one product */}
          <Slide
            fit="image"
            visual={
              <div className="flex h-full max-h-full w-full max-w-md items-center justify-center rounded-[1.5rem] lg:h-auto border border-white/25 bg-white/10 p-2 backdrop-blur-md sm:rounded-[2rem] sm:p-3">
                <Image
                  src="/products/aj-farm-pilot-m1.svg"
                  alt="AJ Farm Pilot M1 all-in-one smart farm controller with its tank level, soil moisture and mains sensors"
                  width={800} height={600} unoptimized
                  className="h-auto max-h-full w-auto max-w-full rounded-[1.1rem] object-contain sm:rounded-[1.5rem]"
                />
              </div>
            }
          >
            <HeroChip>All in one · Model M1</HeroChip>
            <h2 className={heroTitle}>AJ Farm Pilot M1: the whole system, ready to install</h2>
            <p className={heroText}>
              The controller and all its sensors in one product from our team, tested and set up to show on your
              dashboard as soon as it is powered on. No parts to hunt for, no wiring to work out.
            </p>
            <HeroBullets items={KIT_INCLUDES.map(([t]) => t)} />
            <div className={heroActions}>
              <AskKitButton className={heroBtn}>Contact our team</AskKitButton>
              <a href="#aj-farm-pilot-m1" className={heroBtn2}><span className="sm:hidden">What&apos;s inside</span><span className="hidden sm:inline">See what&apos;s in the kit</span></a>
            </div>
          </Slide>

          {/* 3-6. One slide per sensor */}
          {SENSORS.map((x) => (
            <Slide key={x.id} visual={x.preview}>
              <HeroChip>{x.part}</HeroChip>
              <h2 className={heroTitle}>{x.title}</h2>
              <p className={heroText}>{x.intro}</p>
              <HeroBullets items={x.steps.map(([t]) => t)} numbered />
              <div className={heroActions}>
                <a href={`#${x.id}`} className={heroBtn}>See how it works</a>
                <AskKitButton className={heroBtn2}><span className="sm:hidden">Get the M1 kit</span><span className="hidden sm:inline">Get it in the M1 kit</span></AskKitButton>
              </div>
            </Slide>
          ))}
        </HeroSlider>
      </div>
    </section>
  );
}

const heroBtn = "inline-flex h-11 items-center justify-center whitespace-nowrap rounded-xl bg-white px-3 text-sm font-semibold text-[#14532d] shadow-lg transition hover:brightness-95 sm:h-12 sm:px-6 sm:text-base";
const heroBtn2 = "inline-flex h-11 items-center justify-center whitespace-nowrap rounded-xl border border-white/35 px-3 text-sm font-semibold transition hover:bg-white/10 sm:h-12 sm:px-6 sm:text-base";
const heroTitle = "mt-3 text-[1.7rem] font-semibold leading-[1.1] tracking-tight sm:mt-4 sm:text-4xl xl:text-5xl";
/** Phone: 3 lines at most, so the picture still fits on the screen. */
const heroText = "mt-3 line-clamp-3 max-w-xl text-[15px] leading-relaxed text-white/85 sm:mt-5 sm:line-clamp-none sm:text-lg";
/** Phone: the two buttons side by side, same width. */
const heroActions = "mt-5 grid grid-cols-2 gap-2 sm:mt-8 sm:flex sm:flex-wrap sm:gap-3";

/**
 * One hero slide, sized to the screen under the header so text and picture show without scrolling.
 * Phone: text on top, the picture shrunk into the space left. Desktop: text left, picture right.
 * fit="zoom" shrinks drawn cards (CSS zoom keeps their layout), fit="image" lets a picture scale to the box.
 */
function Slide({ children, visual, fit = "zoom" }: { children: ReactNode; visual: ReactNode; fit?: "zoom" | "image" }) {
  return (
    <div className="flex h-[calc(100svh-6.5rem)] max-h-[50rem] min-h-[36rem] flex-col gap-4 px-5 pt-7 pb-20 sm:px-10 sm:pt-10 sm:pb-24 lg:grid lg:h-[calc(100svh-8.5rem)] lg:max-h-[42rem] lg:min-h-[34rem] lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-10">
      <div className="shrink-0">{children}</div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden text-ink lg:h-full">
        {fit === "zoom"
          ? <div className="w-full max-w-md [zoom:0.62] sm:[zoom:0.72] lg:[zoom:0.82] xl:[zoom:0.9] max-lg:[@media(max-height:780px)]:[zoom:0.5]">{visual}</div>
          : visual}
      </div>
    </div>
  );
}

function HeroChip({ children }: { children: ReactNode }) {
  return <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-xs font-medium backdrop-blur-sm">{children}</p>;
}

function HeroBullets({ items, numbered }: { items: string[]; numbered?: boolean }) {
  return (
    <ul className={`mt-6 hidden max-w-xl gap-x-6 gap-y-2.5 text-sm text-white/85 sm:grid ${numbered ? "" : "sm:grid-cols-2"}`}>
      {items.map((t, i) => (
        <li key={t} className="flex items-start gap-2.5">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold">{numbered ? i + 1 : "✓"}</span>
          <span className="pt-0.5">{t}</span>
        </li>
      ))}
    </ul>
  );
}

/** A small picture of the dashboard, drawn with plain HTML (no screenshots to go stale). */
function PhonePreview() {
  const tiles = [
    { l: "Light", v: "ON", s: "231 V AC", c: "#178a4a" },
    { l: "Battery", v: "⚡ 86%", s: "charging", c: "#178a4a" },
    { l: "Tank", v: "72%", s: "≈ 720 L", c: "#1e88c8" },
    { l: "Pumps", v: "2 / 4", s: "running", c: "#1e88c8" },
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
          {([["Light 1", true, ""], ["Pump 1", true, "tank sensor"], ["Pump 2", true, "fills tank · 72%"], ["Pump 3", false, "soil 64% · wet"]] as const).map(([n, on, tag]) => (
            <div key={n} className="flex items-center justify-between text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: on ? (n.startsWith("Light") ? "#f5b81c" : "#1e88c8") : "#dfe6d9", boxShadow: on ? `0 0 8px ${n.startsWith("Light") ? "#f5b81c" : "#1e88c8"}` : "none" }} />
                {n}
                {tag && <span className="truncate rounded-full bg-[#1e88c8]/10 px-1.5 text-[10px] font-medium text-[#1e88c8]">{tag}</span>}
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
  Pump: () => <svg {...ic}><rect x="3" y="9" width="10" height="9" rx="2" /><path d="M13 12h4a2 2 0 0 1 2 2v4M8 9V6h4M19 21v-3" /></svg>,
  Sensor: () => <svg {...ic}><path d="M12 12h.01M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8" /></svg>,
  Grid: () => <svg {...ic}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>,
  Chart: () => <svg {...ic}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>,
  Wifi: () => <svg {...ic}><path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01" /></svg>,
  Pencil: () => <svg {...ic}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>,
  Restart: () => <svg {...ic}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>,
  Sprout: () => <svg {...ic}><path d="M12 21v-9M12 12c0-4 3-6 7-6 0 4-3 6-7 6ZM12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5ZM5 21h14" /></svg>,
  List: () => <svg {...ic}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>,
};

/* ---------------- features ---------------- */

const FEATURES: { icon: ReactNode; title: string; text: string; color: string }[] = [
  { icon: <I.Bulb />, title: "4 smart lights", text: "Turn each farm light on or off with one tap, or set a timetable: on at sunset, off at sunrise.", color: "var(--bulb)" },
  { icon: <I.Pump />, title: "4 water pumps", text: "Drip lines, well motor, tank filling, sprinklers: run up to 4 pumps by hand, on a schedule or by tank level.", color: "var(--water)" },
  { icon: <I.Sprout />, title: "Soil moisture irrigation", text: "A soil moisture sensor waters the field only when the soil is dry and stops when it is wet. Schedules skip watering wet soil.", color: "var(--leaf)" },
  { icon: <I.Gauge />, title: "Live water level", text: "See how full the tank is in % and litres. Any pump can follow the tank sensor with its own low and full limits.", color: "var(--info)" },
  { icon: <I.Clock />, title: "Flexible schedules", text: "Every day at set times, one time on a date, or repeat every few hours. Up to 6 rules per output.", color: "var(--brand)" },
  { icon: <I.Plug />, title: "Power cut alert", text: "Know at once if the light (mains) has gone at the farm, and when it comes back.", color: "var(--warn)" },
  { icon: <I.Battery />, title: "Battery & power saving", text: "Battery % and charging live. Below your limit the pumps stop so the controller keeps running.", color: "var(--ok)" },
  { icon: <I.Leaf />, title: "Works without internet", text: "Schedules and pump guards live on the board. If the network drops, everything still runs on time.", color: "var(--leaf)" },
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

/* ---------------- stats strip ---------------- */

function Stats() {
  const stats = [
    ["4", "lights per board"],
    ["4", "water pumps per board"],
    ["6", "schedule rules per output"],
    ["∞", "farms in one account"],
  ];
  return (
    <section className="px-3 pt-6 sm:px-6">
      <dl className="card-shadow mx-auto grid max-w-6xl grid-cols-2 divide-line overflow-hidden rounded-3xl border border-line bg-surface sm:grid-cols-4 sm:divide-x">
        {stats.map(([n, l]) => (
          <div key={l} className="px-4 py-5 text-center">
            <dt className="sr-only">{l}</dt>
            <dd className="text-3xl font-semibold tracking-tight text-brand">{n}</dd>
            <dd className="mt-0.5 text-sm text-mute">{l}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ---------------- what's new ---------------- */

const NEW: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <I.Sensor />, title: "Tank sensor for any pump", text: "Pick which pumps follow the tank level, each with its own low and full limits." },
  { icon: <I.Pencil />, title: "Name everything", text: "Tap the pencil to rename any light or pump: \u201cWell motor\u201d, \u201cMango drip\u201d." },
  { icon: <I.Grid />, title: "All farms on one screen", text: "Every board as a live card. Add, edit or remove a board from its \u22ee menu." },
  { icon: <I.List />, title: "Full activity history", text: "Every switch, alert and setting change in a searchable table with pages and filters." },
  { icon: <I.Chart />, title: "Reports", text: "How long each pump ran, power cuts, tank level and battery over days and weeks." },
  { icon: <I.Wifi />, title: "WiFi from the dashboard", text: "Scan and add a new WiFi network for the board without touching the code." },
  { icon: <I.Restart />, title: "Remote restart", text: "Restart a board from your phone and see when it is back online." },
  { icon: <I.Sensor />, title: "Sensor bypass", text: "Sensor broken? Let the pumps follow their schedule until it is fixed." },
];

function WhatsNew() {
  return (
    <section id="new" className="scroll-mt-24 bg-surface-2/60 px-3 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <Heading kicker="What's new" title="More in the latest update" text="Small things that make every day at the farm easier." />

        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {NEW.map((f) => (
            <article key={f.title} className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/12 text-brand">{f.icon}</span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-semibold">
                  {f.title}
                </span>
                <span className="mt-0.5 block text-sm leading-relaxed text-mute">{f.text}</span>
              </span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Drawn copy of a pump card's "Soil moisture sensor" settings (plain HTML, no screenshot to go stale). */
function SoilSettingsPreview() {
  const field = (label: string, value: string) => (
    <div className="rounded-xl border border-line bg-surface px-3 py-2">
      <p className="text-[11px] text-mute">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
  return (
    <div className="card-shadow mx-auto w-full max-w-md rounded-3xl border border-line bg-surface p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-water/15 text-water"><I.Pump /></span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-lg font-semibold">Mango drip <span className="text-mute"><I.Pencil /></span></p>
          <p className="text-xs text-mute">Relay 5 · GPIO 16 · Pump · tank + soil</p>
        </div>
        <span className="rounded-full bg-info/12 px-2.5 py-1 text-xs font-semibold text-info">Auto · soil</span>
      </div>
      <div className="mt-4 flex items-end justify-between">
        <div>
          <p className="text-3xl font-semibold text-ok">On</p>
          <p className="text-sm text-mute">Soil 31%: dry, watering until 60%</p>
        </div>
        <span className="relative h-7 w-12 rounded-full bg-water">
          <span className="absolute top-1 left-6 h-5 w-5 rounded-full bg-white shadow" />
        </span>
      </div>
      <div className="mt-4 space-y-3 rounded-2xl bg-surface-2 p-4 text-sm">
        <div className="flex items-center justify-between">
          <p className="font-medium">Soil moisture sensor</p>
          <span className="relative h-6 w-11 rounded-full bg-brand">
            <span className="absolute top-1 left-6 h-4 w-4 rounded-full bg-white shadow" />
          </span>
        </div>
        <div>
          <div className="relative h-3 rounded-full" style={{ background: "linear-gradient(90deg, #c08a4a, #d9c27a 40%, var(--water))" }}>
            <span className="absolute -top-1 h-5 w-0.5 rounded bg-ink/50" style={{ left: "35%" }} />
            <span className="absolute -top-1 h-5 w-0.5 rounded bg-ink/50" style={{ left: "60%" }} />
            <span className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-warn shadow" style={{ left: "31%" }} />
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-mute"><span>Dry</span><span>Wet</span></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {field("Water at or below", "35 %")}
          {field("Wet enough at", "60 %")}
        </div>
        <div className="grid grid-cols-4 rounded-xl border border-line bg-surface p-1 text-center text-xs font-medium">
          <span className="rounded-lg py-2 text-mute">Manual</span>
          <span className="rounded-lg py-2 text-mute">Schedule</span>
          <span className="rounded-lg py-2 text-mute">Level</span>
          <span className="rounded-lg bg-brand py-2 text-brand-ink shadow-sm">Moisture</span>
        </div>
      </div>
    </div>
  );
}

/* ---------------- sensors (one showcase per sensor, same design) ---------------- */

type SensorInfo = {
  id: string;            // anchor, e.g. #soil-moisture-sensor
  short: string;         // slider / chip label
  part: string;          // the part to buy
  title: string;         // keyword heading (h3)
  intro: string;
  steps: [string, string][];
  color: string;         // accent (CSS colour)
  preview: ReactNode;
};

const SENSORS: SensorInfo[] = [
  {
    id: "soil-moisture-sensor",
    short: "Soil moisture",
    part: "Capacitive soil moisture sensor",
    title: "Soil moisture sensor for automatic irrigation",
    intro: "Stop guessing and stop over-watering. The sensor tells each pump when your crop really needs water.",
    color: "var(--leaf)",
    preview: <SoilSettingsPreview />,
    steps: [
      ["Put the sensor in the root zone", "A low-cost capacitive soil moisture sensor goes into the soil near the plants. The dashboard shows moisture in % live, from 0% dry to 100% wet."],
      ["Turn it on for a pump", "In the pump\u2019s settings switch on Soil moisture sensor and set two numbers: water at 35%, wet enough at 60%."],
      ["Auto by moisture, or a smarter schedule", "Auto by moisture starts the pump when the soil is dry and stops it when wet. On a schedule, watering is skipped while the soil is still wet, saving water and power."],
    ],
  },
  {
    id: "water-tank-level-sensor",
    short: "Tank level",
    part: "JSN-SR04T waterproof ultrasonic sensor",
    title: "Water tank level sensor with automatic pump control",
    intro: "Know how much water is in the tank from anywhere, and let the pumps fill it or stop before it runs dry.",
    color: "var(--water)",
    preview: <TankPreview />,
    steps: [
      ["Fit the sensor on the tank lid", "The waterproof ultrasonic sensor measures the distance down to the water. Tell the dashboard the empty and full distances and the tank size in litres."],
      ["See the water level live", "Level in % and litres on every phone, a warning when the tank runs low, and the full history in Reports."],
      ["Let pumps follow the tank", "Any pump can use the tank sensor with its own limits: never run a drip pump dry below 10%, stop a filling pump at 95%, or fill automatically from 30% to 95%."],
    ],
  },
  {
    id: "power-cut-sensor",
    short: "Power cut",
    part: "ZMPT101B 230 V AC voltage sensor",
    title: "Power cut alert: know when the light goes at the farm",
    intro: "No more calling someone to ask if the light has come. See the mains supply live and every cut in the history.",
    color: "var(--warn)",   // amber: readable text (the preview icon keeps the bulb yellow)
    preview: <MainsPreview />,
    steps: [
      ["Connect the mains sensor", "A ZMPT101B voltage sensor watches the 230 V supply. It never switches anything, it only listens."],
      ["See Light ON or OFF", "The dashboard shows whether mains is on with the approximate voltage, and alerts you the moment it goes."],
      ["Every cut recorded", "Each power cut is saved with its start, end and length, so you can see how many hours the farm was without light this week."],
    ],
  },
  {
    id: "battery-monitor",
    short: "Battery",
    part: "12 V battery voltage sensor",
    title: "12 V battery monitor with power saving",
    intro: "The controller keeps running through power cuts on its battery. AJ Farm makes sure the pumps don\u2019t drain it.",
    color: "var(--ok)",
    preview: <BatteryPreview />,
    steps: [
      ["Read the backup battery", "A simple resistor divider lets the ESP32 read the 12 V battery. You see % and volts, and whether it is charging."],
      ["Low battery warning", "At 20% the dashboard warns you, so you can recharge before the controller stops."],
      ["Power saving protects the controller", "Switch on power saving and the pumps stop when the battery falls to 30%, and start again at 35% or when charging. Lights, sensors and schedules keep running."],
    ],
  },
];

function Sensors() {
  return (
    <section id="sensors" className="scroll-mt-24 bg-surface-2/60 px-3 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <Heading
          kicker="Sensors"
          title="Smart sensors that watch your farm for you"
          text="Soil moisture, tank level, mains power and battery: each sensor shows live on your phone and keeps your pumps safe on its own."
        />
        <nav aria-label="Sensors" className="mt-8 flex flex-wrap justify-center gap-2">
          {SENSORS.map((x) => (
            <a key={x.id} href={`#${x.id}`} className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium transition hover:border-brand/40 hover:text-brand">
              {x.short}
            </a>
          ))}
        </nav>
        <div className="mt-12 space-y-16 sm:space-y-20">
          {SENSORS.map((x, i) => <SensorBlock key={x.id} s={x} reverse={i % 2 === 1} />)}
        </div>
      </div>
    </section>
  );
}

/** One sensor: drawn dashboard card on one side, what it is and 3 steps on the other (sides alternate). */
function SensorBlock({ s, reverse }: { s: SensorInfo; reverse: boolean }) {
  const tint = (pct: number) => `color-mix(in srgb, ${s.color} ${pct}%, transparent)`;
  return (
    <article id={s.id} aria-labelledby={`${s.id}-title`} className="grid scroll-mt-24 items-center gap-8 lg:grid-cols-[1fr_1.1fr]">
      <div className={reverse ? "lg:order-2" : ""}>{s.preview}</div>
      <div>
        <p className="inline-flex rounded-full px-3 py-1 text-xs font-semibold" style={{ background: tint(14), color: s.color }}>{s.part}</p>
        <h3 id={`${s.id}-title`} className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{s.title}</h3>
        <p className="mt-2 text-mute">{s.intro}</p>
        <ol className="mt-6 space-y-4">
          {s.steps.map(([t, d], i) => (
            <li key={t} className="flex gap-4 rounded-2xl border border-line bg-surface p-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full font-bold" style={{ background: tint(15), color: s.color }}>{i + 1}</span>
              <span>
                <span className="block font-semibold">{t}</span>
                <span className="mt-0.5 block text-sm text-mute">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </article>
  );
}

/* Drawn dashboard cards (plain HTML, same look as SoilSettingsPreview, no screenshots to go stale) */

function PreviewField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2">
      <p className="text-[11px] text-mute">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function PreviewCard({ icon, color, name, sub, badge, badgeColor, big, bigColor, note, children }: {
  icon: ReactNode; color: string; name: string; sub: string; badge: string; badgeColor: string;
  big: string; bigColor: string; note: string; children: ReactNode;
}) {
  return (
    <div className="card-shadow mx-auto w-full max-w-md rounded-3xl border border-line bg-surface p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">{name}</p>
          <p className="text-xs text-mute">{sub}</p>
        </div>
        <span className="rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `color-mix(in srgb, ${badgeColor} 12%, transparent)`, color: badgeColor }}>{badge}</span>
      </div>
      <div className="mt-4">
        <p className="text-3xl font-semibold tabular-nums" style={{ color: bigColor }}>{big}</p>
        <p className="text-sm text-mute">{note}</p>
      </div>
      <div className="mt-4 space-y-3 rounded-2xl bg-surface-2 p-4 text-sm">{children}</div>
    </div>
  );
}

/** Gradient bar with limit marks and the current value, like the soil card's. */
function PreviewBar({ gradient, marks, value, knob, left, right }: {
  gradient: string; marks: number[]; value: number; knob: string; left: string; right: string;
}) {
  return (
    <div>
      <div className="relative h-3 rounded-full" style={{ background: gradient }}>
        {marks.map((m) => <span key={m} className="absolute -top-1 h-5 w-0.5 rounded bg-ink/50" style={{ left: `${m}%` }} />)}
        <span className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface shadow" style={{ left: `${value}%`, background: knob }} />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-mute"><span>{left}</span><span>{right}</span></div>
    </div>
  );
}

function TankPreview() {
  return (
    <PreviewCard
      icon={<I.Tank />} color="var(--water)" name="Water tank" sub="JSN-SR04T · ultrasonic · on the lid"
      badge="Normal" badgeColor="var(--ok)" big="72%" bigColor="var(--water)" note="≈ 720 L of 1,000 L · 64 cm from sensor"
    >
      <p className="font-medium">Water level</p>
      <PreviewBar gradient="linear-gradient(90deg, #c9d8e3, var(--water))" marks={[10, 95]} value={72} knob="var(--water)" left="Empty" right="Full" />
      <div className="grid grid-cols-3 gap-2">
        <PreviewField label="Empty at" value="150 cm" />
        <PreviewField label="Full at" value="30 cm" />
        <PreviewField label="Tank size" value="1,000 L" />
      </div>
      <div className="grid grid-cols-2 gap-2 text-center text-xs">
        <div className="rounded-xl bg-surface px-2 py-2"><p className="text-mute">Mango drip</p><p className="font-semibold">stops below 10%</p></div>
        <div className="rounded-xl bg-surface px-2 py-2"><p className="text-mute">Tank fill</p><p className="font-semibold">runs 30–95%</p></div>
      </div>
    </PreviewCard>
  );
}

function MainsPreview() {
  // 24 h strip: hours without mains (6-7 AM, 2-3 PM)
  const off = new Set([6, 14]);
  return (
    <PreviewCard
      icon={<I.Plug />} color="var(--bulb)" name="Light (mains)" sub="ZMPT101B · 230 V AC"
      badge="ON" badgeColor="var(--ok)" big="Light is ON" bigColor="var(--ok)" note="≈ 231 V AC · battery can charge"
    >
      <p className="font-medium">Last 24 hours</p>
      <div>
        <div className="flex h-3 gap-[2px] overflow-hidden rounded-full">
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="flex-1" style={{ background: off.has(h) ? "var(--bad)" : "var(--ok)" }} />)}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-mute"><span>Yesterday</span><span>Now</span></div>
      </div>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface px-3">
        <li className="flex justify-between py-2"><span>6:10 AM → 7:25 AM</span><span className="font-semibold tabular-nums">1h 15m</span></li>
        <li className="flex justify-between py-2"><span>2:40 PM → 2:55 PM</span><span className="font-semibold tabular-nums">15m</span></li>
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <PreviewField label="Power cuts this week" value="5" />
        <PreviewField label="Longest" value="2h 10m" />
      </div>
    </PreviewCard>
  );
}

function BatteryPreview() {
  return (
    <PreviewCard
      icon={<I.Battery />} color="var(--ok)" name="Battery" sub="12 V · voltage sensor"
      badge="⚡ Charging" badgeColor="var(--ok)" big="86%" bigColor="var(--ok)" note="13.4 V · charging from mains"
    >
      <div className="flex items-center justify-between">
        <p className="font-medium">Power saving</p>
        <span className="relative h-6 w-11 rounded-full bg-brand">
          <span className="absolute top-1 left-6 h-4 w-4 rounded-full bg-white shadow" />
        </span>
      </div>
      <PreviewBar gradient="linear-gradient(90deg, var(--bad), var(--warn) 35%, var(--ok))" marks={[30, 35]} value={86} knob="var(--ok)" left="0%" right="100%" />
      <div className="grid grid-cols-3 gap-2">
        <PreviewField label="Pumps stop at" value="30 %" />
        <PreviewField label="Start again" value="35 %" />
        <PreviewField label="Low warning" value="20 %" />
      </div>
    </PreviewCard>
  );
}

/* ---------------- how it works ---------------- */

function HowItWorks() {
  const steps = [
    { n: "1", title: "Sensors & switches at the farm", text: "8 relays switch your 4 lights and 4 pumps. Sensors read the tank level, soil moisture, mains power and battery." },
    { n: "2", title: "ESP32 controller sends it live", text: "A small ESP32 board connects through a 4G WiFi router and reports every few seconds." },
    { n: "3", title: "You watch and control", text: "Open the dashboard on your phone or computer, see all your farms at a glance, tap to change." },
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
    ["No dry running", "A pump with the water sensor won't start below its own low level."],
    ["No overflow", "A filling pump always stops at its 'stop at' level, in every mode."],
    ["No over-watering", "A pump with the soil moisture sensor stops when the soil is wet, and schedules skip wet soil."],
    ["Motor rest", "Give any pump a maximum run time. It stops and rests before starting again."],
    ["Battery protection", "Power saving keeps the controller alive instead of draining the battery on pumps."],
    ["Safe restarts", "After a reboot, pumps stay off until you or the schedule turn them on."],
    ["Private login", "Each account sees and controls only its own boards. Every change is logged."],
    ["Sensor fail-safe", "If a sensor stops reading you get an alert, and pumps that need it are held off safely."],
  ];
  return (
    <section id="safety" className="scroll-mt-24 px-3 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto grid max-w-6xl items-start gap-10 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <Heading kicker="Safety first" title="It protects your pumps for you" text="Pumps, motors and water are costly. AJ Farm watches the tank, the soil and the battery and stops a pump before it gets hurt or wastes water." left />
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

const KIT_INCLUDES: [string, string][] = [
  ["ESP32 controller, ready to go", "Assembled, tested and flashed with the M1 firmware and your own board ID."],
  ["8 relay outputs", "4 for lights and 4 for water pumps or motors (big motors through their starter)."],
  ["Tank level sensor", "Waterproof JSN-SR04T ultrasonic sensor for the tank lid, with cable."],
  ["Soil moisture sensor", "Capacitive, rust-free probe for the root zone."],
  ["Mains power sensor", "ZMPT101B, so you know about every power cut."],
  ["Battery backup input", "Keeps the controller and its schedules running through power cuts."],
];

function Hardware() {
  const parts = [
    ["ESP32", "the controller"],
    ["2 relay modules", "4 lights + 4 pumps"],
    ["JSN-SR04T", "waterproof tank sensor"],
    ["Soil moisture sensor", "capacitive, rust-free"],
    ["ZMPT101B", "mains power sensor"],
    ["12 V battery", "backup power"],
    ["4G WiFi router", "internet at the farm"],
    ["Wiring guide & pin map", "PDF, step by step"],
  ];
  return (
    <section id="hardware" className="scroll-mt-24 bg-surface-2/60 px-3 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <Heading
          kicker="Hardware"
          title="Get the all-in-one AJ Farm Pilot M1"
          text="Everything your farm needs in one ready-to-install controller, from our team. Or build it yourself from low-cost parts."
        />

        {/* The product: one kit with everything */}
        <article id="aj-farm-pilot-m1" aria-labelledby="m1-title" className="card-shadow mt-10 grid scroll-mt-24 overflow-hidden rounded-[2rem] border border-line bg-surface lg:grid-cols-[1fr_1.05fr]">
          <div className="relative flex items-center bg-surface-2 p-4 sm:p-6">
            <Image
              src="/products/aj-farm-pilot-m1.svg"
              alt="AJ Farm Pilot M1 all-in-one smart farm controller with 8 relay outputs, tank level sensor, soil moisture sensor, mains sensor and 12 V battery backup"
              width={800}
              height={600}
              unoptimized
              className="h-auto w-full rounded-3xl"
            />
            <span className="absolute top-7 left-7 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-brand-ink shadow sm:top-9 sm:left-9">All in one</span>
          </div>
          <div className="flex flex-col p-6 sm:p-10">
            <p className="text-xs font-semibold uppercase tracking-[.14em] text-leaf">Model M1 · ready to install</p>
            <h3 id="m1-title" className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">AJ Farm Pilot M1 smart farm controller kit</h3>
            <p className="mt-3 text-mute">
              Don&apos;t want to buy parts and wire them yourself? Get the complete AJ Farm Pilot M1 from us:
              the controller and all its sensors in one product, tested and set up to show on your dashboard
              as soon as it is powered on.
            </p>
            <p className="mt-6 text-sm font-semibold">What you get</p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {KIT_INCLUDES.map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ok/15 text-sm font-bold text-ok">✓</span>
                  <span>
                    <span className="block text-sm font-semibold">{t}</span>
                    <span className="block text-xs leading-relaxed text-mute">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-6 rounded-2xl bg-brand/8 px-4 py-3 text-sm">
              <b className="font-semibold">Price depends on your farm.</b>{" "}
              <span className="text-mute">Tell us how many lights and pumps you have and your tank size, and our team sends you the right kit and a quote.</span>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <AskKitButton className="inline-flex h-12 items-center rounded-xl bg-brand px-6 font-semibold text-brand-ink shadow-sm transition hover:brightness-110">
                Contact our team for the M1 kit
              </AskKitButton>
              <a href="#faq" className="inline-flex h-12 items-center rounded-xl border border-line px-6 font-semibold transition hover:bg-surface-2">
                Read the FAQ
              </a>
            </div>
          </div>
        </article>

        {/* Do it yourself */}
        <div className="mt-14">
          <h3 className="text-center text-xl font-semibold">Prefer to build it yourself?</h3>
          <p className="mx-auto mt-1 max-w-xl text-center text-sm text-mute">The same parts, easy to find in any electronics shop. A full wiring guide and pin map are included.</p>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {parts.map(([n, d]) => (
              <div key={n} className="rounded-2xl border border-line bg-surface p-4 text-center">
                <p className="font-semibold">{n}</p>
                <p className="mt-0.5 text-xs text-mute">{d}</p>
              </div>
            ))}
          </div>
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
        <p className="mt-3 max-w-lg text-mute">Create an account, add your boards, and control every light and pump on your farms, live.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="inline-flex h-12 items-center rounded-xl bg-brand px-8 font-semibold text-brand-ink shadow-sm transition hover:brightness-110">
            Create an account
          </Link>
          <Link href="/login" className="inline-flex h-12 items-center rounded-xl border border-line px-8 font-semibold transition hover:bg-surface-2">
            Sign in
          </Link>
        </div>
        <p className="mt-5 text-sm text-mute">
          Need the hardware too? <a href="#aj-farm-pilot-m1" className="font-medium text-brand hover:underline">Get the all-in-one M1 kit</a>
          {" · "}Questions? <a href="#contact" className="font-medium text-brand hover:underline">Contact us</a>
        </p>
      </div>
    </section>
  );
}

/* ---------------- contact ---------------- */

function Contact() {
  const points: { icon: ReactNode; title: string; text: string }[] = [
    { icon: <I.Grid />, title: "Order the M1 all-in-one kit", text: "Tell us your lights, pumps and tank size. We send the right kit and a quote." },
    { icon: <I.Leaf />, title: "Free advice for your farm", text: "Not sure what you need? We suggest the right setup for your fields." },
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
          <p className="mt-3 text-white/80">Want the AJ Farm Pilot M1 kit, or have a question? Leave your name, mobile and email and our team will get back to you.</p>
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

/* ---------------- who it's for ---------------- */

const USES: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <I.Drop />, title: "Drip irrigation & orchards", text: "Run drip lines on a timetable or by soil moisture for mango, pomegranate, banana or vegetable plots: water only dry soil, and stop before the tank runs dry." },
  { icon: <I.Pump />, title: "Borewell & well motors", text: "Start and stop the motor from your phone (through its starter or contactor) with a maximum run time so it can rest." },
  { icon: <I.Tank />, title: "Water tanks", text: "Fill the overhead or ground tank automatically: the pump starts when the level is low and stops before it overflows." },
  { icon: <I.Bulb />, title: "Farmhouse & yard lights", text: "Lights on at sunset and off at sunrise, or switch them from anywhere when you are away." },
  { icon: <I.Leaf />, title: "Greenhouses & nurseries", text: "Misting and watering cycles every few hours, skipped when the soil or pots are still moist, without someone on site." },
  { icon: <I.Battery />, title: "Farms with power cuts", text: "See when the mains goes and comes back, how long it was off, and protect the battery during long cuts." },
];

function UseCases() {
  return (
    <section id="uses" className="scroll-mt-24 px-3 pb-16 sm:px-6 sm:pb-20">
      <div className="mx-auto max-w-6xl">
        <Heading kicker="Who it's for" title="Made for real farms in India" text="From a small vegetable plot to several fields in different villages: one account, every farm." />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {USES.map((u) => (
            <article key={u.title} className="flex gap-4 rounded-3xl border border-line bg-surface p-5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-leaf/15 text-leaf">{u.icon}</span>
              <span className="min-w-0">
                <h3 className="font-semibold">{u.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-mute">{u.text}</p>
              </span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- FAQ (also in the structured data) ---------------- */

const FAQ: [string, string][] = [
  ["What is AJ Farm Pilot?",
    "AJ Farm Pilot is a smart farm controller and app. A small ESP32 board at the farm switches up to 4 lights and 4 water pumps and reads the tank level, soil moisture, mains power and battery. You watch and control it live from the dashboard on your phone or computer."],
  ["Can I start my water pump or borewell motor from my mobile?",
    "Yes. Each pump has a relay you switch from the dashboard, by hand, on a schedule or by tank level. Large motors are switched through their starter or a contactor, as an electrician would wire them."],
  ["Does it work without internet?",
    "Schedules, tank-level control and pump protection run on the board itself, so they keep working on time when the internet drops. You need internet only to see the farm live and change things from your phone."],
  ["How does automatic water level control work?",
    "A waterproof ultrasonic sensor (JSN-SR04T) on the tank lid measures the water level in % and litres. For each pump you set when it starts and when it stops, for example start at 30% and stop at 95%."],
  ["Can it water my field automatically based on soil moisture?",
    "Yes. Put a capacitive soil moisture sensor in the root zone and turn it on for a pump. In Auto by moisture the pump starts when the soil is dry (for example 35%) and stops when it is wet (for example 60%). On a schedule, watering is skipped while the soil is still wet, so you save water and electricity."],
  ["Will it protect my pump from dry running and overflow?",
    "Yes. A pump that follows the tank sensor will not run below its low level, a filling pump always stops at its full level, and you can give any pump a maximum run time followed by a rest."],
  ["Will I know when there is a power cut at the farm?",
    "Yes. A mains sensor (ZMPT101B) shows whether the light is on, and every power cut is recorded with how long it lasted. The battery level and charging are shown too."],
  ["What happens when the battery gets low during a long power cut?",
    "You get a low battery warning at 20%. With power saving on, the pumps stop when the battery reaches 30% and start again at 35% or when charging, so the controller, sensors and schedules keep running."],
  ["Can I control more than one farm?",
    "Yes. Add as many boards as you like to one account. All farms show as live cards on one screen, and each has its own lights, pumps, schedules and reports."],
  ["Can I buy a ready-made AJ Farm Pilot kit?",
    "Yes. Our team supplies the AJ Farm Pilot M1 all-in-one kit: the ESP32 controller with 8 relay outputs, the tank level sensor, soil moisture sensor and mains sensor, tested and set up for your dashboard account. Contact us with your lights, pumps and tank size for a quote."],
  ["What hardware do I need?",
    "An ESP32 board, two 4-channel relay modules, the JSN-SR04T tank sensor, a capacitive soil moisture sensor, a ZMPT101B mains sensor, a 12 V battery and a WiFi or 4G router at the farm. All are low-cost parts from any electronics shop, and a wiring guide is included."],
];

function Faq() {
  return (
    <section id="faq" className="scroll-mt-24 px-3 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-3xl">
        <Heading kicker="FAQ" title="Questions farmers ask us" />
        <div className="mt-10 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
          {FAQ.map(([q, a], i) => (
            <details key={q} className="group px-5 py-1" open={i === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                <h3>{q}</h3>
                <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-mute transition group-open:rotate-45">+</span>
              </summary>
              <p className="pb-5 text-sm leading-relaxed text-mute">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- footer ---------------- */

function SiteFooter() {
  return (
    <footer className="border-t border-line px-4 py-10 text-sm text-mute">
      <div className="mx-auto grid max-w-6xl gap-8 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="flex items-center gap-2 font-semibold text-ink"><LogoTile size={26} /> {SITE.name}</p>
          <p className="mt-2 max-w-sm">Smart farm automation for Indian farms: control lights and water pumps from your phone, with soil moisture based irrigation, automatic tank level control and power cut alerts.</p>
        </div>
        <nav aria-label="On this page">
          <p className="font-semibold text-ink">Explore</p>
          <ul className="mt-2 space-y-1.5">
            {NAV.map(([h, l]) => <li key={h}><a href={h} className="hover:text-brand">{l}</a></li>)}
          </ul>
        </nav>
        <nav aria-label="Account">
          <p className="font-semibold text-ink">Account</p>
          <ul className="mt-2 space-y-1.5">
            <li><Link href="/signup" className="hover:text-brand">Create an account</Link></li>
            <li><Link href="/login" className="hover:text-brand">Sign in</Link></li>
            <li><a href="#contact" className="hover:text-brand">Contact us</a></li>
          </ul>
        </nav>
      </div>
      <p className="mx-auto mt-8 max-w-6xl border-t border-line pt-6 text-center text-xs">
        © {SITE.name} · ESP32 · MQTT · built for Indian farms
      </p>
    </footer>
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
