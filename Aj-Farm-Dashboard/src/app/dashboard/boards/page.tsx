import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/session";
import { listBoardConns, listClients } from "@/lib/boards";
import { isStaff } from "@/lib/users";
import { summarize } from "@/lib/mqtt";
import type { BoardSummary, BoardView } from "@/lib/types";
import { BoardsAdmin } from "./BoardsAdmin";

export const metadata: Metadata = { title: "Boards · AJ Farm" };

export default function ManageBoardsPage() {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center p-12 text-mute">Loading boards…</div>}>
      <AuthedBoards />
    </Suspense>
  );
}

async function AuthedBoards() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/dashboard/boards");
  const staff = isStaff(session.role);

  let boards: (BoardView & { live: BoardSummary })[] | null;
  let clients: { id: number; username: string; fullName: string }[] = [];
  try {
    const conns = await listBoardConns(session);   // client: only their own
    if (staff) clients = await listClients();
    const live = summarize(conns);
    boards = conns.map(({ mqttPassword: _secret, ...view }, i) => {
      void _secret;   // never sent to the browser
      return { ...view, live: live[i] };
    });
  } catch (e) {
    console.error("[boards]", (e as Error).message);
    boards = null;
  }
  return <BoardsAdmin boards={boards} staff={staff} clients={clients} />;
}
