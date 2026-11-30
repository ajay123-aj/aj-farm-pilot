import { getSession } from "@/lib/session";
import { sendChannelCommand, sendChannelConfig } from "@/lib/mqtt";
import { CHANNEL_COUNT, cleanName, validateConfig } from "@/lib/channels";
import type { ChannelMode, ScheduleWindow } from "@/lib/types";

type Body =
  | { action: "set"; state: string }
  | { action: "config"; mode: ChannelMode; name: string; windows: ScheduleWindow[] };

/**
 * POST /api/channels/2
 *   { "action": "set", "state": "ON" }                                   manual on/off
 *   { "action": "config", "mode": "schedule", "name": "Pump",
 *     "windows": [{ "on": "06:00", "off": "06:30", "days": 127 }] }      mode + schedule
 */
export async function POST(req: Request, ctx: RouteContext<"/api/channels/[id]">) {
  if (!(await getSession())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id < 1 || id > CHANNEL_COUNT) {
    return Response.json({ error: `Slot must be 1-${CHANNEL_COUNT}` }, { status: 404 });
  }

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body) return Response.json({ error: "Invalid JSON" }, { status: 400 });

  try {
    if (body.action === "set") {
      const state = String(body.state).toUpperCase();
      if (state !== "ON" && state !== "OFF" && state !== "TOGGLE") {
        return Response.json({ error: "state must be ON, OFF or TOGGLE" }, { status: 400 });
      }
      await sendChannelCommand(id, state);
      return Response.json({ ok: true });
    }

    if (body.action === "config") {
      const cfg = {
        mode: body.mode,
        name: cleanName(String(body.name ?? ""), id),
        windows: (body.windows ?? []).map((w) => ({ on: String(w.on), off: String(w.off), days: Number(w.days) })),
      };
      const err = validateConfig(cfg);
      if (err) return Response.json({ error: err }, { status: 400 });
      await sendChannelConfig(id, cfg);
      return Response.json({ ok: true, config: cfg });
    }

    return Response.json({ error: "action must be set or config" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}
