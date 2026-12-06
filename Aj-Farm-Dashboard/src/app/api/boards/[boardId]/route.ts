import { getSession } from "@/lib/session";
import { deleteBoard, updateBoard, type BoardInput } from "@/lib/boards";
import { closeHub } from "@/lib/mqtt";
import { userErrorResponse } from "@/lib/users";
import { logUser } from "@/lib/activity";

/**
 * Staff, or the client who owns the board. The board ID can't change (it is flashed into the board).
 * PATCH  /api/boards/<boardId> { "name", "mqttHost", "mqttPort", "mqttUsername", "mqttPassword"?, "ownerId"?, "modelId"? }
 *        mqttPassword: omitted or "" = keep, null = remove. ownerId (staff only): client id, null = nobody
 * DELETE /api/boards/<boardId>
 */
export async function PATCH(req: Request, ctx: RouteContext<"/api/boards/[boardId]">) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { boardId } = await ctx.params;
  const b = (await req.json().catch(() => null)) as BoardInput | null;
  if (!b) return Response.json({ error: "Invalid JSON" }, { status: 400 });
  try {
    // The next request for this board reconnects with the new settings (getHub compares them)
    const board = await updateBoard(boardId, b, session);
    const owner = b.ownerId !== undefined ? `, owner: ${board.ownerName ?? "nobody"}` : "";
    const model = b.modelId !== undefined ? `, model ${board.modelName ?? "?"}` : "";
    await logUser(session, boardId, "admin", "board-update", `Changed board "${board.name}" settings${model}${owner}`);
    return Response.json({ ok: true, board });
  } catch (e) {
    return userErrorResponse(e);
  }
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/boards/[boardId]">) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { boardId } = await ctx.params;
  try {
    const board = await deleteBoard(boardId, session);
    closeHub(boardId);
    // The board's history is kept; it stays visible on the super admin's Activity page
    await logUser(session, boardId, "admin", "board-delete", `Deleted board "${board.name}" (${boardId})`, { level: "warn" });
    return Response.json({ ok: true });
  } catch (e) {
    return userErrorResponse(e);
  }
}
