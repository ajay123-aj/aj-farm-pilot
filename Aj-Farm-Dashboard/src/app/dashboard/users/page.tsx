import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/session";
import { isStaff, listUsers } from "@/lib/users";
import { UsersAdmin } from "./UsersAdmin";
import { PageHeader } from "../PageHeader";

export const metadata: Metadata = { title: "Users & clients · AJ Farm" };

export default function UsersPage() {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center p-12 text-mute">Loading users…</div>}>
      <AuthedUsers />
    </Suspense>
  );
}

async function AuthedUsers() {
  await connection();   // per request: depends on the session and the database
  const session = await getSession();
  if (!session) redirect("/login?next=/dashboard/users");
  if (!isStaff(session.role)) redirect("/dashboard");

  let users;
  try {
    users = await listUsers(session);   // super admin: everyone; sub-admin: clients
  } catch (e) {
    console.error("[users]", (e as Error).message);
    users = null;
  }
  return (
    <>
      <PageHeader session={session} title={session.role === "master" ? "Users & clients" : "Clients"} />
      <UsersAdmin me={session.uid} role={session.role} users={users} />
    </>
  );
}
