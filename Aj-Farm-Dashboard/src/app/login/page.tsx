import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in · AJ Farm Dashboard" };

async function FormWithNext({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : "/dashboard"} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex-1 grid lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel: rows of a field */}
      <section className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-brand p-12 text-brand-ink">
        <svg className="absolute inset-0 h-full w-full opacity-25" viewBox="0 0 600 800" preserveAspectRatio="xMidYMax slice" aria-hidden>
          {Array.from({ length: 14 }).map((_, i) => (
            <path key={i} d={`M${300 + (i - 7) * 18} 300 L${300 + (i - 7) * 120} 800`} stroke="currentColor" strokeWidth={10 - Math.abs(i - 7) * 0.4} />
          ))}
          <circle cx="470" cy="170" r="60" fill="currentColor" opacity=".5" />
        </svg>
        <div className="relative flex items-center gap-3 text-lg font-semibold">
          <Logo /> AJ Farm
        </div>
        <div className="relative max-w-md">
          <h1 className="text-5xl font-semibold leading-[1.05] tracking-tight">Your field, one screen away.</h1>
          <p className="mt-4 text-lg text-white/80">
            Watch the ESP32 pilot&apos;s WiFi and MQTT link live, and switch outputs from anywhere on your network.
          </p>
        </div>
        <p className="relative text-sm text-white/70">AJ Farm Pilot firmware 1.1 · MQTT</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 text-lg font-semibold lg:hidden">
            <span className="text-brand"><Logo /></span> AJ Farm
          </div>
          <h2 className="text-3xl font-semibold tracking-tight">Admin sign in</h2>
          <p className="mt-2 text-mute">Use the admin account set in the dashboard&apos;s environment file.</p>
          <Suspense fallback={<LoginForm next="/dashboard" />}>
            <FormWithNext searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </main>
  );
}

function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden>
      <path d="M16 29V14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M16 18c0-6 4-10 11-10 0 7-4 11-11 10Z" fill="currentColor" />
      <path d="M16 22c0-5-3-8-9-8 0 6 3 9 9 8Z" fill="currentColor" opacity=".7" />
    </svg>
  );
}
