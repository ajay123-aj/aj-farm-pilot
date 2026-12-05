import { boardRoute } from "@/lib/board-route";
import { sendWifiConnect, sendWifiForget, sendWifiScan } from "@/lib/mqtt";
import { logUser } from "@/lib/activity";

type Body =
  | { action: "scan" }
  | { action: "connect"; ssid: string; password?: string }
  | { action: "forget"; ssid: string };

const utf8Len = (s: string) => new TextEncoder().encode(s).length;

/**
 * POST /api/boards/<boardId>/wifi
 *   { "action": "scan" }                                          board scans, answer arrives over /api/events
 *   { "action": "connect", "ssid": "MyWiFi", "password": "..." }  board switches network (empty password = saved one)
 *   { "action": "forget", "ssid": "MyWiFi" }                      remove a network added from the dashboard
 */
export async function POST(req: Request, ctx: RouteContext<"/api/boards/[boardId]/wifi">) {
  const r = await boardRoute(ctx.params);
  if ("error" in r) return r.error;

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body) return Response.json({ error: "Invalid JSON" }, { status: 400 });

  try {
    if (body.action === "scan") {
      await sendWifiScan(r.board);
      return Response.json({ ok: true });
    }

    const ssid = String((body as { ssid?: unknown }).ssid ?? "");
    if (!ssid || utf8Len(ssid) > 32 || /[\r\n]/.test(ssid)) {
      return Response.json({ error: "Network name must be 1-32 characters" }, { status: 400 });
    }

    if (body.action === "connect") {
      const password = String(body.password ?? "");
      if (/[\r\n]/.test(password) || (password && (password.length < 8 || password.length > 63))) {
        return Response.json({ error: "Password must be 8-63 characters" }, { status: 400 });
      }
      await sendWifiConnect(r.board, ssid, password);
      await logUser(r.session, r.board.boardId, "network", "wifi-connect", `Asked the board to join WiFi "${ssid}"`);
      return Response.json({ ok: true });
    }

    if (body.action === "forget") {
      await sendWifiForget(r.board, ssid);
      await logUser(r.session, r.board.boardId, "network", "wifi-forget", `Asked the board to forget WiFi "${ssid}"`);
      return Response.json({ ok: true });
    }

    return Response.json({ error: "action must be scan, connect or forget" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}
