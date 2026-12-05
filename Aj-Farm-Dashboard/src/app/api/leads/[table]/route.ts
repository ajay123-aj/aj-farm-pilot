import { getMasterSession } from "@/lib/session";
import { listSignups, listVisits, pageArgs } from "@/lib/leads";
import { listContacts } from "@/lib/contacts";
import type { ContactStatus } from "@/lib/types";

/**
 * GET /api/leads/visits?page=2&size=20
 * GET /api/leads/signups?page=1&size=50
 * GET /api/leads/contacts?page=1&size=20&status=new     (status: new | contacted | closed, optional)
 * One page of a Leads table. Super admin only.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/leads/[table]">) {
  if (!(await getMasterSession())) return Response.json({ error: "Only the super admin can see this." }, { status: 403 });
  const q = new URL(req.url).searchParams;
  const { page, size } = pageArgs(q.get("page"), q.get("size"));
  try {
    switch ((await ctx.params).table) {
      case "visits": return Response.json(await listVisits(page, size));
      case "signups": return Response.json(await listSignups(page, size));
      case "contacts": return Response.json(await listContacts(page, size, q.get("status") as ContactStatus | null));
      default: return Response.json({ error: "Unknown table." }, { status: 404 });
    }
  } catch (e) {
    console.error("[leads]", (e as Error).message);
    return Response.json({ error: "Database error. Run npm run migrate." }, { status: 503 });
  }
}
