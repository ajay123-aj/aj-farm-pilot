"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import type { Role } from "@/lib/types";
import { logout } from "../login/actions";
import { accountLinks, roleName } from "./nav";
import { LogoTile } from "../Brand";
import { Menu } from "./Menu";
import { ThemeButton, ThemeSwitch } from "../theme";
import { ClockSwitch } from "../clock";
import { Dot, type Tone } from "./ui";

/*
 * Top bar shared by /dashboard (all boards) and /dashboard/<board>:
 *   logo + "AJ Farm / Pilot" · ... · live state · extras · theme · account
 * and under it (not sticky) the breadcrumb row: ▦ All boards › ● Board 1
 */

/** The sticky frosted bar. `children` (the breadcrumb) go in a row under it, scrolling with the page. */
export function AppHeader({
  section, logoHref, user, role, children, right,
}: {
  /** Shown under "AJ Farm" (e.g. "Overview", "All boards"). */
  section: string;
  logoHref: string;
  user: string;
  role: Role;
  /** Row under the bar (the breadcrumb). */
  children?: ReactNode;
  /** Extra buttons before the theme + account buttons (live state, WiFi...). */
  right?: ReactNode;
}) {
  return (
    <>
    <header className="sticky top-0 z-20 px-3 pt-3 sm:px-6">
      <div className="card-shadow relative mx-auto flex max-w-7xl items-center gap-2 rounded-2xl border border-line bg-surface/80 px-2 py-2 backdrop-blur-md sm:gap-3 sm:px-4">
        {/* Logo + "AJ Farm / Pilot" on every screen; tablet and up add the section ("Pilot · Overview") */}
        <a href={logoHref} className="flex min-w-0 shrink-0 items-center gap-2 font-semibold sm:gap-2.5">
          <LogoTile size={36} />
          <span className="leading-tight">
            <span className="block text-sm font-bold tracking-tight whitespace-nowrap sm:text-base">AJ Farm</span>
            <span className="block text-[11px] font-medium whitespace-nowrap text-mute sm:text-xs">
              <span className="font-semibold text-brand">Pilot</span>
              <span className="hidden sm:inline"> · {section}</span>
            </span>
          </span>
        </a>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {right}
          <ThemeButton className="hidden sm:grid" />
          <UserMenu user={user} role={role} />
        </div>
      </div>
    </header>
    {children && (
      <div className="px-3 pt-3 sm:px-6">
        <div className="mx-auto max-w-7xl px-1">{children}</div>
      </div>
    )}
    </>
  );
}

/** "Live" / "Reconnecting…" chip (hidden on a phone, where the dot in the breadcrumb shows it). */
export function LiveChip({ tone, label, title }: { tone: Tone; label: string; title?: string }) {
  return (
    <span className="hidden h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm sm:inline-flex" title={title}>
      <Dot tone={tone} />
      <span>{label}</span>
    </span>
  );
}

/* ---------- breadcrumb ---------- */

const GridIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
  </svg>
);

/**
 * Where you are, in a row under the header:  ▦ All boards › [parents ›] ● Board 1
 * "All boards" goes back to the board list, `parents` are links in between (e.g. Users & clients),
 * the last part is the current page (not a link).
 */
export function Breadcrumb({ current, tone, parents = [] }: {
  current?: { name: string }; tone?: Tone; parents?: { label: string; href: string }[];
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        <li className="shrink-0">
          {current ? (
            <Link
              href="/dashboard"
              title="All boards"
              className="flex h-8 items-center gap-1.5 rounded-lg px-2 font-medium text-mute transition hover:bg-surface hover:text-brand"
            >
              <GridIcon />All boards
            </Link>
          ) : (
            <span aria-current="page" className="flex h-8 items-center gap-1.5 px-2 font-semibold">
              <span className="text-brand"><GridIcon /></span>All boards
            </span>
          )}
        </li>
        {current && parents.map((p) => (
          <li key={p.href} className="flex min-w-0 shrink items-center gap-1">
            <Chevron />
            <Link href={p.href} className="flex h-8 min-w-0 items-center rounded-lg px-2 font-medium text-mute transition hover:bg-surface hover:text-brand">
              <span className="truncate">{p.label}</span>
            </Link>
          </li>
        ))}
        {current && (
          <>
            <li aria-hidden className="shrink-0"><Chevron /></li>
            <li aria-current="page" className="flex h-8 min-w-0 items-center gap-2 px-2 font-semibold">
              {tone && <Dot tone={tone} />}
              <span className="truncate">{current.name}</span>
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}

const Chevron = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-mute/60" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
);

/* ---------- user menu ---------- */

function UserMenu({ user, role }: { user: string; role: Role }) {
  const links = accountLinks(role);
  return (
    <Menu
      label="Account"
      align="right"
      width="sm:w-72"
      summaryClassName="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-leaf/30 to-brand/25 text-sm font-bold uppercase text-brand ring-1 ring-line transition hover:ring-brand/40 sm:h-9 sm:w-9"
      button={user.slice(0, 1)}
    >
      <div className="flex items-center gap-3 px-3 pt-2 pb-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-leaf/30 to-brand/25 font-bold uppercase text-brand">{user.slice(0, 1)}</span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink">{user}</span>
          <span className="block text-xs text-mute capitalize">{roleName(role)}</span>
        </span>
      </div>
      <div className="border-t border-line px-1 pt-3 pb-2">
        <p className="mb-1.5 px-2 text-xs font-medium uppercase tracking-wider text-mute">Theme</p>
        <ThemeSwitch />
      </div>
      <div className="px-1 pt-1 pb-2">
        <p className="mb-1.5 px-2 text-xs font-medium uppercase tracking-wider text-mute">Time format</p>
        <ClockSwitch />
      </div>
      {links.length > 0 && (
        <div className="border-t border-line pt-1">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="block rounded-xl px-3 py-2.5 font-medium hover:bg-surface-2">{l.label}</Link>
          ))}
        </div>
      )}
      <form action={logout} className="mt-1 border-t border-line pt-1">
        <button className="w-full rounded-xl px-3 py-2.5 text-left font-medium text-bad hover:bg-bad/10">Sign out</button>
      </form>
    </Menu>
  );
}
