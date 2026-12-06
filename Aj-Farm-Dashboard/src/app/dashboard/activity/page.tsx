import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/session";
import { listBoards } from "@/lib/boards";
import { AllActivity } from "./AllActivity";
import { PageHeader } from "../PageHeader";

export const metadata: Metadata = { title: "Activity · AJ Farm" };

/** Master admin: activity of every board, plus sign-ins and user / board management. */
export default function ActivityPage() {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center p-12 text-mute">Loading activity…</div>}>
      <AuthedActivity />
    </Suspense>
  );
}

async function AuthedActivity() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/dashboard/activity");
  if (session.role !== "master") redirect("/dashboard");

  let boards: { boardId: string; name: string }[] = [];
  try {
    boards = (await listBoards()).map((b) => ({ boardId: b.boardId, name: b.name }));
  } catch (e) {
    console.error("[activity]", (e as Error).message);
  }
  return (
    <>
      <PageHeader session={session} title="All activity" />
      <AllActivity boards={boards} />
    </>
  );
}
