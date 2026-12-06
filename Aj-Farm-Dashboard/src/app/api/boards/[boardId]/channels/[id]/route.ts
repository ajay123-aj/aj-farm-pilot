import { boardRoute } from "@/lib/board-route";
import { channelInfo, channelName, sendChannelCommand, sendChannelConfig } from "@/lib/mqtt";
import { logUser } from "@/lib/activity";
import { CHANNEL_COUNT, cleanName, kindOf, normalizeRule, pumpWater, sameWater, validateConfig } from "@/lib/channels";
import type { ChannelMode, PumpWater, ScheduleRule } from "@/lib/types";

type Body =
  | { action: "set"; state: string }
  | { action: "config"; mode: ChannelMode; name: string; rules: ScheduleRule[]; water?: PumpWater };

/**
 * POST /api/boards/<boardId>/channels/2
 *   { "action": "set", "state": "ON" }                                     manual on/off
 *   { "action": "config", "mode": "schedule", "name": "Pump", "rules": [
 *       { "type": "daily", "on": "06:00", "off": "06:30", "days": 127, "from": "2026-12-01" },
 *       { "type": "once",  "start": "2026-12-05T14:00:00", "end": "2026-12-05T16:00:00" },
 *       { "type": "cycle", "start": "2026-12-01T06:00:00", "every": 7200, "for": 600 } ] }
 *   Pumps (firmware 2.2+) can add their own water-sensor settings:
 *     "water": { "sensor": "tank", "low": 10, "high": 95, "start": 30, "maxRun": 60, "rest": 30,
 *                "soil": true, "dry": 35, "wet": 60 }     (soil / dry / wet: firmware 2.3+)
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
      const ch = channelInfo(r.board, id);
      const before = ch ? pumpWater(ch) : null;
      let water: PumpWater | undefined;
      if (body.water) {
        if (!before) return Response.json({ error: "Flash firmware 2.2 or newer to set a water sensor per pump." }, { status: 400 });
        const w = body.water;
        const n = (v: unknown) => (typeof v === "number" ? v : Number(v));
        water = { sensor: w.sensor, low: n(w.low), high: n(w.high), start: n(w.start), maxRun: n(w.maxRun), rest: n(w.rest) };
        if (w.soil !== undefined) {
          if (before.soil === undefined) return Response.json({ error: "Flash firmware 2.3 or newer to use the soil moisture sensor." }, { status: 400 });
          Object.assign(water, { soil: w.soil === true, dry: n(w.dry), wet: n(w.wet) });
        }
      }
      const cfg = {
        mode: body.mode,
        name: cleanName(String(body.name ?? ""), id),
        rules: body.rules.map((r) => normalizeRule(r)),
        ...(water ? { water } : {}),
      };
      const err = validateConfig(cfg, ch?.kind ?? kindOf(id));
      if (err) return Response.json({ error: err }, { status: 400 });
      await sendChannelConfig(r.board, id, cfg);
      const mode = cfg.mode === "manual" ? "manual" : cfg.mode === "level" ? "auto by tank level" : cfg.mode === "moisture" ? "auto by soil moisture" : "schedule";
      const rules = cfg.mode === "schedule" ? `, ${cfg.rules.length} schedule rule${cfg.rules.length === 1 ? "" : "s"}` : "";
      const sensor = water && before && !sameWater(water, before)
        ? water.sensor === "tank"
          ? `water sensor on (won't run below ${water.low}%, stops at ${water.high}%${water.maxRun ? `, max run ${water.maxRun} min` : ""}), `
          : `water sensor off${water.maxRun ? ` (max run ${water.maxRun} min)` : ""}, `
        : "";
      const soil = water?.soil !== undefined && before && (before.soil !== water.soil || before.dry !== water.dry || before.wet !== water.wet)
        ? water.soil ? `soil sensor on (water at ${water.dry}% or drier, wet at ${water.wet}%), ` : "soil sensor off, "
        : "";
      await logUser(r.session, r.board.boardId, "settings", "channel-config", `${cfg.name}: ${sensor}${soil}mode set to ${mode}${rules}`, { channelId: id, details: cfg });
      return Response.json({ ok: true, config: cfg });
    }

    return Response.json({ error: "action must be set or config" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}
