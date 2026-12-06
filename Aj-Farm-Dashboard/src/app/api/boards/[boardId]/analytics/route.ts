import { boardRoute } from "@/lib/board-route";
import { boardAnalytics, RANGES } from "@/lib/analytics";
import { getHub } from "@/lib/mqtt";
import type { ReportRange } from "@/lib/types";

/**
 * GET /api/boards/<boardId>/analytics?range=24h|7d|30d
 * Run time of each light / pump, tank, soil moisture and battery over time, power cuts, board uptime.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/boards/[boardId]/analytics">) {
  const r = await boardRoute(ctx.params);
  if ("error" in r) return r.error;
  const q = new URL(req.url).searchParams.get("range") ?? "7d";
  const range: ReportRange = (RANGES as string[]).includes(q) ? (q as ReportRange) : "7d";
  try {
    const channels = getHub(r.board).state.device.info?.channels;
    return Response.json(await boardAnalytics(r.board.boardId, range, channels));
  } catch (e) {
    console.error("[analytics]", (e as Error).message);
    return Response.json({ error: "Can't read the history. Run npm run migrate." }, { status: 503 });
  }
}
