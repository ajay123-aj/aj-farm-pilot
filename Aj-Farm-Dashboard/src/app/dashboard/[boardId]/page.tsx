import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/session";
import { listBoardConns } from "@/lib/boards";
import { getHub, getSnapshot } from "@/lib/mqtt";
import { Dashboard } from "../Dashboard";

export const metadata: Metadata = { title: "Dashboard · AJ Farm" };

export default function BoardDashboardPage({ params }: PageProps<"/dashboard/[boardId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <AuthedDashboard params={params} />
    </Suspense>
  );
}

async function AuthedDashboard({ params }: { params: Promise<{ boardId: string }> }) {
  // Session expiry and live MQTT state depend on the current time,
  // so this part must render per request, never at prerender/prefetch time.
  await connection();
  const { boardId } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=/dashboard/${encodeURIComponent(boardId)}`);

  // Staff: every board. Client: only their own. A board that is missing or not theirs
  // (old bookmark, browser history after switching account) goes back to their board list.
  const boards = await listBoardConns(session);
  const board = boards.find((b) => b.boardId === boardId);
  if (!board) redirect(`/dashboard?missing=${encodeURIComponent(boardId)}`);

  // Starts this board's MQTT connection on first visit and gives the page its first frame
  const initial = getSnapshot(getHub(board));
  return (
    <Dashboard
      key={board.boardId}   // fresh state when switching boards
      user={session.user}
      role={session.role}
      board={{ boardId: board.boardId, name: board.name, modelCode: board.modelCode, modelName: board.modelName }}
      initial={initial}
    />
  );
}

function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center p-12 text-mute">Loading dashboard…</div>
  );
}
