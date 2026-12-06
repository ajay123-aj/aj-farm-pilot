import { getMasterSession } from "@/lib/session";
import { activityQueryFromUrl, listActivity, pageActivity } from "@/lib/activity";

/**
 * Master admin only.
 * GET /api/activity?board=farm-01&category=auth&source=user&day=2026-12-05&q=&before=&limit=
 * Activity of every board plus sign-ins and user / board management. board = one board only.
 * With ?page=&size= instead of before/limit: { items, total, page, size } (the All activity table).
 */
export async function GET(req: Request) {
  if (!(await getMasterSession())) return Response.json({ error: "Only the super admin can see all activity." }, { status: 403 });
  const params = new URL(req.url).searchParams;
  const query = activityQueryFromUrl(req.url, params.get("board") || "*");
  try {
    if (params.has("page")) return Response.json(await pageActivity(query, Number(params.get("page")), Number(params.get("size"))));
    return Response.json(await listActivity(query));
  } catch (e) {
    console.error("[activity]", (e as Error).message);
    return Response.json({ error: "Can't read the activity log. Run npm run migrate." }, { status: 503 });
  }
}
