import "server-only";
import { getSession, type Session } from "./session";
import { canAccessBoard, getBoardConn, type BoardConn } from "./boards";

/**
 * For /api/boards/[boardId]/... route handlers: the caller must be logged in and allowed to use the board
 * (staff: every board, a client: only their own; anything else answers 404).
 *   const r = await boardRoute(ctx.params); if ("error" in r) return r.error;
 */
export async function boardRoute(
  params: Promise<{ boardId: string }>,
): Promise<{ board: BoardConn; session: Session } | { error: Response }> {
  const session = await getSession();
  if (!session) return { error: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  const { boardId } = await params;
  try {
    const board = await getBoardConn(boardId);
    if (!board || !canAccessBoard(session, board)) return { error: Response.json({ error: `Board "${boardId}" not found.` }, { status: 404 }) };
    return { board, session };
  } catch (e) {
    console.error("[boards]", (e as Error).message);
    return { error: Response.json({ error: "Board database error. Check the DB_* settings and run npm run migrate." }, { status: 503 }) };
  }
}
