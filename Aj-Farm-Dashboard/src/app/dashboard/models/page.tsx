import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/session";
import { listModels } from "@/lib/board-models";
import { ModelsAdmin } from "./ModelsAdmin";
import { PageHeader } from "../PageHeader";

export const metadata: Metadata = { title: "Board models · AJ Farm" };

/** /dashboard/models: super admin only. Board models (hardware versions) M1, M2... */
export default function ModelsPage() {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center p-12 text-mute">Loading board models…</div>}>
      <AuthedModels />
    </Suspense>
  );
}

async function AuthedModels() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/dashboard/models");
  if (session.role !== "master") redirect("/dashboard");

  let models;
  try {
    models = await listModels();
  } catch (e) {
    console.error("[models]", (e as Error).message);
    models = null;
  }
  return (
    <>
      <PageHeader session={session} title="Board models" />
      <ModelsAdmin models={models} />
    </>
  );
}
