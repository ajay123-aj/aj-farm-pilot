"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActivityLog } from "../ActivityLog";

export function AllActivity({ boards }: { boards: { boardId: string; name: string }[] }) {
  const router = useRouter();
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-3 py-5 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/dashboard" className="rounded-lg px-2 py-1 text-sm font-medium text-mute transition hover:bg-surface-2 hover:text-ink">‹ Dashboard</Link>
        <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
        <span className="text-sm text-mute">every board, sign-ins, user and board changes</span>
      </div>
      <ActivityLog url="/api/activity" boards={boards} onUnauthorized={() => router.push("/login?next=/dashboard/activity")} />
    </main>
  );
}
