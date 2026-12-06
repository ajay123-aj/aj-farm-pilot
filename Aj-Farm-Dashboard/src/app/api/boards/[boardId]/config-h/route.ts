import { boardRoute } from "@/lib/board-route";
import { boardFolder, configHSnippet } from "@/lib/boards";

/**
 * GET /api/boards/<boardId>/config-h   staff, or the client who owns the board
 * { snippet, folder }: the firmware folder for the board's model and the BOARD_ID and MQTT lines (including the MQTT password) to paste into the firmware's Config.h.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/boards/[boardId]/config-h">) {
  const r = await boardRoute(ctx.params);
  if ("error" in r) return r.error;
  return Response.json({ snippet: configHSnippet(r.board), folder: boardFolder(r.board) }, { headers: { "Cache-Control": "no-store" } });
}
