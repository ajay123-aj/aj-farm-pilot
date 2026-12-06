import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getMasterSession } from "@/lib/session";
import { LEADS_RANGES, leadsReport } from "@/lib/leads";
import type { LeadsRange } from "@/lib/types";
import { Banner } from "../ui";
import { LeadsView } from "./LeadsView";
import { PageHeader } from "../PageHeader";

export const metadata: Metadata = { title: "Visitors & leads · AJ Farm" };

/** Super admin only: who visited the main page, where they came from, who signed up. */
export default function LeadsPage({ searchParams }: PageProps<"/dashboard/leads">) {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center p-12 text-mute">Loading visitors…</div>}>
      <Leads searchParams={searchParams} />
    </Suspense>
  );
}

async function Leads({ searchParams }: { searchParams: PageProps<"/dashboard/leads">["searchParams"] }) {
  await connection();
  const session = await getMasterSession();
  if (!session) redirect("/dashboard");
  const { range: r } = await searchParams;
  const range: LeadsRange = (LEADS_RANGES as string[]).includes(String(r)) ? (r as LeadsRange) : "30d";
  const report = await leadsReport(range).catch((e: Error) => {
    console.error("[leads]", e.message);
    return null;
  });
  return (
    <>
      <PageHeader session={session} title="Visitors & leads" />
      {report ? <LeadsView report={report} /> : (
        <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-8 sm:px-6">
          <Banner tone="bad">Can&apos;t read visitor data. Run <code className="font-mono">npm run migrate</code>.</Banner>
        </main>
      )}
    </>
  );
}
