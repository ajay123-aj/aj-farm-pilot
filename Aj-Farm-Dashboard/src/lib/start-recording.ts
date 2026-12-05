import { listBoardConns } from "./boards";
import { startAllHubs } from "./mqtt";

/** Opens the MQTT connection (and recorder) of every board. Retries while the database is not ready. */
export async function startRecording(attempt = 1): Promise<void> {
  try {
    const boards = await listBoardConns();
    startAllHubs(boards);
    if (boards.length) console.log(`[recorder] recording ${boards.length} board(s): ${boards.map((b) => b.boardId).join(", ")}`);
  } catch (e) {
    const wait = Math.min(300, 15 * attempt);
    console.warn(`[recorder] can't load boards (${(e as Error).message}); retrying in ${wait} s`);
    setTimeout(() => void startRecording(attempt + 1), wait * 1000).unref?.();
  }
}
