import { boardRoute } from "@/lib/board-route";
import { sendRestart } from "@/lib/mqtt";
import { logUser } from "@/lib/activity";

/**
 * POST /api/boards/<boardId>/device
 *   { "action": "restart" }   board reboots; it shows offline, then online again with uptime reset
 */
export async function POST(req: Request, ctx: RouteContext<"/api/boards/[boardId]/device">) {
  const r = await boardRoute(ctx.params);
  if ("error" in r) return r.error;

  const body = (await req.json().catch(() => null)) as { action?: unknown } | null;
  if (!body) return Response.json({ error: "Invalid JSON" }, { status: 400 });

  if (body.action !== "restart") {
    return Response.json({ error: "action must be restart" }, { status: 400 });
  }

  try {
    await sendRestart(r.board);
    await logUser(r.session, r.board.boardId, "board", "restart", "Restarted the board from the dashboard", { level: "warn" });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}
