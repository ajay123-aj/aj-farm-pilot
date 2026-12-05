import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/session";
import { listBoardConns } from "@/lib/boards";
import { summarize } from "@/lib/mqtt";
import { logout } from "../login/actions";
import { Banner } from "./ui";
import { BoardsOverview } from "./BoardsOverview";
import { LogoTile } from "../Brand";
import { ThemeButton } from "../theme";
import { AddBoardCard } from "./boards/BoardsAdmin";
import { accountLinks, roleName } from "./nav";
import type { BoardSummary } from "@/lib/types";

export const metadata: Metadata = { title: "Boards · AJ Farm" };

/** /dashboard: every board with its live status; click one for its full dashboard. */
export default function BoardsHome({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center p-12 text-mute">Loading boards…</div>}>
      <BoardList searchParams={searchParams} />
    </Suspense>
  );
}

async function BoardList({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  await connection();
  const { missing } = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login?next=/dashboard");

  let boards: BoardSummary[] | null;
  const serverTime = await readTime();
  try {
    boards = summarize(await listBoardConns(session));
  } catch (e) {
    console.error("[boards]", (e as Error).message);
    boards = null;
  }
  const staff = session.role !== "client";

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-5 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <LogoTile size={40} />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{staff ? "All boards" : "Your boards"}</h1>
          <p className="text-sm text-mute">Signed in as <b className="font-medium text-ink">{session.user}</b> · {roleName(session.role)}</p>
        </div>
        <nav aria-label="Account" className="-mx-3 flex w-[calc(100%+1.5rem)] items-center gap-2 overflow-x-auto px-3 pb-1 text-sm whitespace-nowrap [scrollbar-width:none] sm:mx-0 sm:ml-auto sm:w-auto sm:px-0 sm:pb-0">
          {accountLinks(session.role).map((l) => (
            <Link key={l.href} href={l.href} className="shrink-0 rounded-lg border border-line bg-surface px-3 py-1.5 font-medium hover:bg-surface-2">{l.label}</Link>
          ))}
          <ThemeButton />
          <form action={logout} className="shrink-0"><button className="rounded-lg px-3 py-1.5 font-medium text-mute hover:bg-surface-2">Sign out</button></form>
        </nav>
      </div>

      {typeof missing === "string" && missing && (
        <Banner tone="warn">
          Board <code className="font-mono">{missing.slice(0, 40)}</code> isn&apos;t on your account{boards?.length ? ". Here are your boards." : ". Add your own board below."}
        </Banner>
      )}

      {!boards ? (
        <Banner tone="bad">Can&apos;t reach the database. Check the <code className="font-mono">DB_*</code> settings in <code className="font-mono">.env.local</code> and run <code className="font-mono">npm run migrate</code>.</Banner>
      ) : boards.length === 0 ? (
        <AddBoardCard firstBoard />
      ) : (
        <BoardsOverview initial={boards} serverTime={serverTime} staff={staff} />
      )}
    </main>
  );
}

/** Server time for the "last report … ago" labels (async so it runs once per request, not per render). */
async function readTime(): Promise<number> {
  return Date.now();
}
