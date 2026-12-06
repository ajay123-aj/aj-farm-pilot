import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/session";
import { listBoardConns, listClients } from "@/lib/boards";
import { listModels } from "@/lib/board-models";
import { isStaff } from "@/lib/users";
import { summarize } from "@/lib/mqtt";
import { Banner } from "./ui";
import { BoardsOverview } from "./BoardsOverview";
import { AddBoardCard, type Client, type ManagedBoard, type ModelOption } from "./BoardManage";
import { roleName } from "./nav";
import { AppHeader } from "./AppHeader";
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
  let managed: ManagedBoard[] = [];
  let clients: Client[] | undefined;
  let models: ModelOption[] = [];
  const serverTime = await readTime();
  try {
    const conns = await listBoardConns(session);
    boards = summarize(conns);
    // For the ⋮ menu's edit form: settings without the MQTT password (never sent to the browser)
    managed = conns.map(({ boardId, name, mqttHost, mqttPort, mqttUsername, hasPassword, ownerId, ownerName, modelId, modelCode, modelName }) =>
      ({ boardId, name, mqttHost, mqttPort, mqttUsername, hasPassword, ownerId, ownerName, modelId, modelCode, modelName }));
    // For the board form's model picker
    models = (await listModels()).map(({ id, code, name, description, active }) => ({ id, code, name, description, active }));
    if (isStaff(session.role)) clients = await listClients();
  } catch (e) {
    console.error("[boards]", (e as Error).message);
    boards = null;
  }
  const staff = session.role !== "client";

  const title = staff ? "All boards" : "Your boards";
  const intro = (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-mute">Signed in as <b className="font-medium text-ink">{session.user}</b> · {roleName(session.role)}</p>
      </div>
      {typeof missing === "string" && missing && (
        <Banner tone="warn">
          Board <code className="font-mono">{missing.slice(0, 40)}</code> isn&apos;t on your account{boards?.length ? ". Here are your boards." : ". Add your own board below."}
        </Banner>
      )}
    </>
  );

  if (boards?.length) {
    return (
      <BoardsOverview
        initial={boards} managed={managed} clients={clients} models={models} serverTime={serverTime} staff={staff}
        user={session.user} role={session.role} section={title} intro={intro}
      />
    );
  }
  // No boards yet, or the database is down: same header, no live list
  return (
    <div className="flex-1">
      <AppHeader section={title} logoHref="/dashboard" user={session.user} role={session.role} />
      <main className="mx-auto w-full max-w-7xl space-y-5 px-3 py-5 sm:px-6 sm:py-8">
        {intro}
        {!boards ? (
          <Banner tone="bad">Can&apos;t reach the database. Check the <code className="font-mono">DB_*</code> settings in <code className="font-mono">.env.local</code> and run <code className="font-mono">npm run migrate</code>.</Banner>
        ) : (
          <AddBoardCard clients={clients} models={models} />
        )}
      </main>
    </div>
  );
}

/** Server time for the "last report … ago" labels (async so it runs once per request, not per render). */
async function readTime(): Promise<number> {
  return Date.now();
}
