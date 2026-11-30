import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/session";
import { getSnapshot } from "@/lib/mqtt";
import { Dashboard } from "./Dashboard";

export const metadata: Metadata = { title: "Dashboard · AJ Farm" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AuthedDashboard />
    </Suspense>
  );
}

async function AuthedDashboard() {
  // Session expiry and live MQTT state depend on the current time,
  // so this part must render per request, never at prerender/prefetch time.
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/dashboard");

  // Starts the server's MQTT connection on first visit and gives the page its first frame
  const initial = getSnapshot();
  return <Dashboard user={session.user} initial={initial} />;
}

function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center p-12 text-mute">Loading dashboard…</div>
  );
}
