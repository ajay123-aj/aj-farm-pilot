import { boardRoute } from "@/lib/board-route";
import { getHub, getSnapshot } from "@/lib/mqtt";

// Server-Sent Events: pushes a fresh snapshot of one board to the browser on every MQTT change.
// GET /api/boards/<boardId>/events
export async function GET(req: Request, ctx: RouteContext<"/api/boards/[boardId]/events">) {
  const r = await boardRoute(ctx.params);
  if ("error" in r) return r.error;

  const hub = getHub(r.board);
  const { events } = hub;
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = () => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(getSnapshot(hub))}\n\n`));
        } catch {
          cleanup();
        }
      };
      const ping = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          cleanup();
        }
      }, 15000);

      // Board deleted or its MQTT settings changed: end the stream, the browser reconnects to the new one
      const closed = () => {
        cleanup();
        try { controller.close(); } catch {}
      };
      cleanup = () => {
        clearInterval(ping);
        events.off("update", send);
        events.off("closed", closed);
      };

      events.on("update", send);
      events.on("closed", closed);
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
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
