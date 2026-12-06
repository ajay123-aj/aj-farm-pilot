import { getSession } from "@/lib/session";
import { createBoard, getBoardConn, listBoardConns, type BoardInput } from "@/lib/boards";
import { getHub, summarize } from "@/lib/mqtt";
import { isStaff, userErrorResponse } from "@/lib/users";
import { logUser } from "@/lib/activity";

/**
 * GET  /api/boards     boards this user can see (staff: all, client: own), with live status
 * POST /api/boards     add a board. A client owns what they add; staff may set "ownerId" (a client's id).
 *   { "boardId": "farm-7k2q", "name": "North field", "mqttHost": "192.168.29.137", "mqttPort": 1883,
 *     "mqttUsername": "", "mqttPassword": "", "modelId": 1, "ownerId": 12 }
 *   modelId (required): a board model from /api/board-models
 */
export async function GET() {
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json({ boards: summarize(await listBoardConns(session)) });
  } catch (e) {
    return userErrorResponse(e);
  }
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const b = (await req.json().catch(() => null)) as BoardInput | null;
  if (!b) return Response.json({ error: "Invalid JSON" }, { status: 400 });
  try {
    const board = await createBoard(b, session);
    const owner = board.ownerName && isStaff(session.role) ? ` for ${board.ownerName}` : "";
    await logUser(session, board.boardId, "admin", "board-create", `Added board "${board.name}" (${board.boardId}, model ${board.modelName ?? "?"})${owner}`);
    // Connect now, so its history starts recording before anyone opens it
    const conn = await getBoardConn(board.boardId);
    if (conn) getHub(conn);
    return Response.json({ ok: true, board }, { status: 201 });
  } catch (e) {
    return userErrorResponse(e);
  }
}
