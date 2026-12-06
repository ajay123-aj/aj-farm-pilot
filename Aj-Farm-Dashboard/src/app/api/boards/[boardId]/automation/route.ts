import { boardRoute } from "@/lib/board-route";
import { getHub, sendAutomation } from "@/lib/mqtt";
import { logUser } from "@/lib/activity";
import { validateAutomation } from "@/lib/channels";
import type { AutomationInput, AutomationSettings } from "@/lib/types";

/**
 * POST /api/boards/<boardId>/automation
 *   { "ps": true, "psLimit": 30, "psResume": 35, "tankEmpty": 150, "tankFull": 30, "tankL": 1000,
 *     "fillStart": 30, "fillStop": 95, "dryRun": 10, "fillMax": 60, "fillRest": 30, "bypass": false,
 *     "soilDryMv": 2600, "soilWetMv": 1200 }   (soil: firmware 2.3+)
 * Power saving, tank calibration and pump guards. The board saves them in flash.
 * bypass = pumps ignore the tank-level and battery guards and just follow schedule / manual.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/boards/[boardId]/automation">) {
  const r = await boardRoute(ctx.params);
  if ("error" in r) return r.error;

  const b = (await req.json().catch(() => null)) as Partial<AutomationInput> | null;
  if (!b) return Response.json({ error: "Invalid JSON" }, { status: 400 });

  const num = (v: unknown) => (typeof v === "number" ? v : Number(v));
  const input: AutomationInput = {
    ps: b.ps === true,
    psLimit: num(b.psLimit), psResume: num(b.psResume),
    tankEmpty: num(b.tankEmpty), tankFull: num(b.tankFull), tankL: num(b.tankL),
    fillStart: num(b.fillStart), fillStop: num(b.fillStop), dryRun: num(b.dryRun),
    fillMax: num(b.fillMax), fillRest: num(b.fillRest),
    bypass: b.bypass === true,
  };
  if (b.soilDryMv !== undefined || b.soilWetMv !== undefined) {
    input.soilDryMv = num(b.soilDryMv);
    input.soilWetMv = num(b.soilWetMv);
  }
  const err = validateAutomation(input);
  if (err) return Response.json({ error: err }, { status: 400 });

  try {
    const before = getHub(r.board).state.device.info?.automation;
    if (input.soilDryMv !== undefined && !before?.soil) {
      return Response.json({ error: "Flash firmware 2.3 or newer to use the soil moisture sensor." }, { status: 400 });
    }
    await sendAutomation(r.board, input);
    const changes = describeChanges(before, input);
    await logUser(r.session, r.board.boardId, "settings", "automation",
      changes.length ? `Settings changed: ${changes.join(", ")}` : "Water & power settings saved (no change)",
      { details: input, level: before && before.bypass !== input.bypass && input.bypass ? "warn" : "info" });
    return Response.json({ ok: true, settings: input });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}

/** "sensor bypass ON", "fill start 30% → 35%" ... compared with what the board reported last. */
function describeChanges(a: AutomationSettings | undefined, n: AutomationInput): string[] {
  if (!a) return [];
  const out: string[] = [];
  const on = (v: boolean) => (v ? "ON" : "OFF");
  const num = (label: string, was: number, now: number, unit: string) => {
    if (was !== now) out.push(`${label} ${was}${unit} → ${now}${unit}`);
  };
  if (!!a.bypass !== n.bypass) out.push(`sensor bypass ${on(n.bypass)}`);
  if (a.powerSaving.enabled !== n.ps) out.push(`power saving ${on(n.ps)}`);
  num("power saving at", a.powerSaving.limit, n.psLimit, "%");
  num("resume at", a.powerSaving.resume, n.psResume, "%");
  num("tank empty depth", a.tank.emptyCm, n.tankEmpty, " cm");
  num("tank full depth", a.tank.fullCm, n.tankFull, " cm");
  num("tank size", a.tank.litres, n.tankL, " L");
  if (a.soil && n.soilDryMv !== undefined && n.soilWetMv !== undefined) {
    num("soil dry reading", a.soil.dryMv, n.soilDryMv, " mV");
    num("soil wet reading", a.soil.wetMv, n.soilWetMv, " mV");
  }
  if (a.fill && a.drip) {   // firmware 2.1 and older: shared pump limits (2.2+ has them per pump)
    num("fill start", a.fill.start, n.fillStart, "%");
    num("fill stop", a.fill.stop, n.fillStop, "%");
    num("drip dry-run stop", a.drip.dryRun, n.dryRun, "%");
    num("fill max run", a.fill.maxMin, n.fillMax, " min");
    num("fill rest", a.fill.restMin, n.fillRest, " min");
  }
  return out;
}
