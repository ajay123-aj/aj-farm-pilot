import type { Metadata } from "next";
import { ThemeButton } from "../theme";
import Link from "next/link";
import { SignupForm } from "./SignupForm";
import { LogoTile } from "../Brand";
import { VisitTracker } from "../VisitTracker";

export const metadata: Metadata = {
  title: "Sign up · AJ Farm",
  description: "Create your AJ Farm Pilot account, add your ESP32 board and control farm lights and water pumps from your phone.",
  alternates: { canonical: "/signup" },
};

const STEPS = [
  ["1", "Create your account"],
  ["2", "Add your ESP32 board: you get a board ID and the Config.h lines"],
  ["3", "Flash it, and control your lights and pumps from here"],
];

export default function SignupPage() {
  return (
    <main className="grid flex-1 lg:grid-cols-[1.1fr_1fr]">
      <VisitTracker />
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
          <h1 className="text-5xl font-semibold leading-[1.05] tracking-tight">Run your farm from your phone.</h1>
          <ul className="mt-8 space-y-3">
            {STEPS.map(([n, text]) => (
              <li key={n} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-sm">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/20 text-sm font-semibold">{n}</span>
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
          <div className="w-full max-w-md">
            <div className="mb-8 flex items-center gap-3 text-lg font-semibold lg:hidden">
              <LogoTile size={40} /> <span className="font-bold tracking-tight">AJ Farm</span>
            </div>
            <h2 className="text-3xl font-semibold tracking-tight">Create your account</h2>
            <p className="mt-2 text-mute">You see and control only your own boards.</p>
            <div className="card-shadow mt-8 rounded-3xl border border-line bg-surface p-6">
              <SignupForm />
            </div>
            <p className="mt-6 text-center text-sm text-mute">
              Already have an account? <Link href="/login" className="font-medium text-brand hover:underline">Sign in</Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
