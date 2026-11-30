import { getSession } from "@/lib/session";
import { sendLedCommand } from "@/lib/mqtt";

export async function POST(req: Request) {
  if (!(await getSession())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { state?: string };
  const state = String(body.state ?? "").toUpperCase();
  if (state !== "ON" && state !== "OFF" && state !== "TOGGLE") {
    return Response.json({ error: "state must be ON, OFF or TOGGLE" }, { status: 400 });
  }

  try {
    await sendLedCommand(state);
    return Response.json({ ok: true, sent: state });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}
