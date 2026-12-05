import { boardRoute } from "@/lib/board-route";
import { channelName, sendChannelCommand, sendChannelConfig } from "@/lib/mqtt";
import { logUser } from "@/lib/activity";
import { CHANNEL_COUNT, cleanName, normalizeRule, validateConfig } from "@/lib/channels";
import type { ChannelMode, ScheduleRule } from "@/lib/types";

type Body =
  | { action: "set"; state: string }
  | { action: "config"; mode: ChannelMode; name: string; rules: ScheduleRule[] };

/**
 * POST /api/boards/<boardId>/channels/2
 *   { "action": "set", "state": "ON" }                                     manual on/off
 *   { "action": "config", "mode": "schedule", "name": "Pump", "rules": [
 *       { "type": "daily", "on": "06:00", "off": "06:30", "days": 127, "from": "2026-12-01" },
 *       { "type": "once",  "start": "2026-12-05T14:00:00", "end": "2026-12-05T16:00:00" },
 *       { "type": "cycle", "start": "2026-12-01T06:00:00", "every": 7200, "for": 600 } ] }
 */
export async function POST(req: Request, ctx: RouteContext<"/api/boards/[boardId]/channels/[id]">) {
  const r = await boardRoute(ctx.params);
  if ("error" in r) return r.error;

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
      await sendChannelCommand(r.board, id, state);
      const verb = state === "TOGGLE" ? "toggled" : `switched ${state}`;
      await logUser(r.session, r.board.boardId, "output", "switch", `${channelName(r.board, id)} ${verb} from the dashboard`, { channelId: id, details: { state } });
      return Response.json({ ok: true });
    }

    if (body.action === "config") {
      if (!Array.isArray(body.rules)) return Response.json({ error: "rules must be a list" }, { status: 400 });
      const cfg = {
        mode: body.mode,
        name: cleanName(String(body.name ?? ""), id),
        rules: body.rules.map((r) => normalizeRule(r)),
      };
      const err = validateConfig(cfg, id);
      if (err) return Response.json({ error: err }, { status: 400 });
      await sendChannelConfig(r.board, id, cfg);
      const mode = cfg.mode === "manual" ? "manual" : cfg.mode === "level" ? "auto by tank level" : "schedule";
      const rules = cfg.mode === "schedule" ? `, ${cfg.rules.length} schedule rule${cfg.rules.length === 1 ? "" : "s"}` : "";
      await logUser(r.session, r.board.boardId, "settings", "channel-config", `${cfg.name}: mode set to ${mode}${rules}`, { channelId: id, details: cfg });
      return Response.json({ ok: true, config: cfg });
    }

    return Response.json({ error: "action must be set or config" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}
