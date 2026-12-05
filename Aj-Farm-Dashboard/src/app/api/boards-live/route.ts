import { getSession } from "@/lib/session";
import { listBoardConns } from "@/lib/boards";
import { getHub, summarize } from "@/lib/mqtt";

/**
 * GET /api/boards-live   (Server-Sent Events)
 * Live status of every board this user can see (client: own boards; staff: all), for the boards page.
 * Sends { boards: BoardSummary[], serverTime } at once, then at most twice a second while boards
 * report, and every 10 s anyway (so "last report" ages and stale boards stay right).
 */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const conns = await listBoardConns(session);
  const hubs = conns.map((b) => getHub(b));
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      let timer: ReturnType<typeof setTimeout> | null = null;
      let lastSent = 0;
      const send = () => {
        timer = null;
        lastSent = Date.now();
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ boards: summarize(conns), serverTime: Date.now() })}\n\n`));
        } catch {
          cleanup();
        }
      };
      // Many boards / fast-switching outputs: send at most every 500 ms
      const soon = () => {
        if (timer) return;
        timer = setTimeout(send, Math.max(0, 500 - (Date.now() - lastSent)));
      };
      const tick = setInterval(send, 10_000);
      // A board was deleted or its MQTT settings changed: end, the browser reconnects with the new list
      const closed = () => {
        cleanup();
        try { controller.close(); } catch {}
      };
      cleanup = () => {
        clearInterval(tick);
        if (timer) clearTimeout(timer);
        for (const h of hubs) { h.events.off("update", soon); h.events.off("closed", closed); }
      };
      for (const h of hubs) { h.events.on("update", soon); h.events.on("closed", closed); }
      send();
      req.signal.addEventListener("abort", () => {
        cleanup();
        try { controller.close(); } catch {}
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
