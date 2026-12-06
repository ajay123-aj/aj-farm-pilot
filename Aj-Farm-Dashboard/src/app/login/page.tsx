import type { Metadata } from "next";
import { ThemeButton } from "../theme";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
import { LogoTile } from "../Brand";

export const metadata: Metadata = {
  title: "Sign in · AJ Farm",
  description: "Sign in to AJ Farm Pilot to watch and control your farm lights, water pumps and tank level live.",
  alternates: { canonical: "/login" },
};

async function FormWithNext({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : "/dashboard"} />;
}

const AFTER = [
  ["💡", "Switch your 4 lights and set their timetable"],
  ["💧", "Run your 4 water pumps and keep the tank full"],
  ["⚡", "See if the light (mains) is on and the battery %"],
  ["🛡️", "Pumps are protected automatically"],
];

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="grid flex-1 lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel: rows of a field */}
      <section
        className="relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex"
        style={{ background: "linear-gradient(165deg, #0f3d26 0%, #1f6a3c 50%, #6fae3a 100%)" }}
      >
        <svg className="absolute inset-0 h-full w-full opacity-25" viewBox="0 0 600 800" preserveAspectRatio="xMidYMax slice" aria-hidden>
          {Array.from({ length: 14 }).map((_, i) => (
            <path key={i} d={`M${300 + (i - 7) * 18} 300 L${300 + (i - 7) * 120} 800`} stroke="currentColor" strokeWidth={10 - Math.abs(i - 7) * 0.4} />
          ))}
          <circle cx="470" cy="170" r="60" fill="#ffd24a" opacity=".6" />
        </svg>
        <Link href="/" className="relative flex w-fit items-center gap-3 text-lg font-semibold">
          <LogoTile size={40} className="rounded-xl ring-1 ring-white/30" />
          <span className="font-bold tracking-tight">AJ Farm</span>
        </Link>
        <div className="relative max-w-md">
          <h1 className="text-5xl font-semibold leading-[1.05] tracking-tight">Your field, one screen away.</h1>
          <p className="mt-4 text-lg text-white/80">After you sign in you can:</p>
          <ul className="mt-4 space-y-3">
            {AFTER.map(([icon, text]) => (
              <li key={text} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-sm">
                <span className="text-xl" aria-hidden>{icon}</span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/70">AJ Farm Pilot · live over MQTT</p>
      </section>

      <section className="flex flex-col p-6 sm:p-12">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-mute transition hover:bg-surface-2 hover:text-ink">
            ‹ Back to home
          </Link>
          <ThemeButton />
        </div>
        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-sm">
            <div className="mb-8 flex items-center gap-3 text-lg font-semibold lg:hidden">
              <LogoTile size={40} /> <span className="font-bold tracking-tight">AJ Farm</span>
            </div>
            <h2 className="text-3xl font-semibold tracking-tight">Welcome back 👋</h2>
            <p className="mt-2 text-mute">Sign in to see and control your farm.</p>
            <div className="card-shadow mt-8 rounded-3xl border border-line bg-surface p-6">
              <Suspense fallback={<LoginForm next="/dashboard" />}>
                <FormWithNext searchParams={searchParams} />
              </Suspense>
            </div>
            <p className="mt-6 text-center text-sm text-mute">
              New here? <Link href="/signup" className="font-medium text-brand hover:underline">Create an account</Link>
            </p>
            <p className="mt-2 text-center text-xs text-mute">
              Forgot the password? Ask the admin to reset it.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
