import { boardRoute } from "@/lib/board-route";
import { activityQueryFromUrl, listActivity } from "@/lib/activity";

/**
 * GET /api/boards/<boardId>/activity?category=output&source=user&day=2026-12-05&q=pump&before=1234&limit=50
 * This board's activity log, newest first. Every filter is optional; before = "next" of the previous page.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/boards/[boardId]/activity">) {
  const r = await boardRoute(ctx.params);
  if ("error" in r) return r.error;
  try {
    return Response.json(await listActivity(activityQueryFromUrl(req.url, r.board.boardId)));
  } catch (e) {
    console.error("[activity]", (e as Error).message);
    return Response.json({ error: "Can't read the activity log. Run npm run migrate." }, { status: 503 });
  }
}
