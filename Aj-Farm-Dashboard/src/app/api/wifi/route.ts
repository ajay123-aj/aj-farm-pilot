import { getSession } from "@/lib/session";
import { sendWifiConnect, sendWifiForget, sendWifiScan } from "@/lib/mqtt";

type Body =
  | { action: "scan" }
  | { action: "connect"; ssid: string; password?: string }
  | { action: "forget"; ssid: string };

const utf8Len = (s: string) => new TextEncoder().encode(s).length;

/**
 * POST /api/wifi
 *   { "action": "scan" }                                          board scans, answer arrives over /api/events
 *   { "action": "connect", "ssid": "MyWiFi", "password": "..." }  board switches network (empty password = saved one)
 *   { "action": "forget", "ssid": "MyWiFi" }                      remove a network added from the dashboard
 */
export async function POST(req: Request) {
  if (!(await getSession())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body) return Response.json({ error: "Invalid JSON" }, { status: 400 });

  try {
    if (body.action === "scan") {
      await sendWifiScan();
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
      await sendWifiConnect(ssid, password);
      return Response.json({ ok: true });
    }

    if (body.action === "forget") {
      await sendWifiForget(ssid);
      return Response.json({ ok: true });
    }

    return Response.json({ error: "action must be scan, connect or forget" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}
