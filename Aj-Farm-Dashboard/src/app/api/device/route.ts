import { getSession } from "@/lib/session";
import { sendRestart } from "@/lib/mqtt";

/**
 * POST /api/device
 *   { "action": "restart" }   board reboots; it shows offline, then online again with uptime reset
 */
export async function POST(req: Request) {
  if (!(await getSession())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { action?: unknown } | null;
  if (!body) return Response.json({ error: "Invalid JSON" }, { status: 400 });

  if (body.action !== "restart") {
    return Response.json({ error: "action must be restart" }, { status: 400 });
  }

  try {
    await sendRestart();
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}
