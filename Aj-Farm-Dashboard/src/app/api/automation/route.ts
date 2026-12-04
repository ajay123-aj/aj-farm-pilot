import { getSession } from "@/lib/session";
import { sendAutomation } from "@/lib/mqtt";
import { validateAutomation } from "@/lib/channels";
import type { AutomationInput } from "@/lib/types";

/**
 * POST /api/automation
 *   { "ps": true, "psLimit": 30, "psResume": 35, "tankEmpty": 150, "tankFull": 30, "tankL": 1000,
 *     "fillStart": 30, "fillStop": 95, "dryRun": 10, "fillMax": 60, "fillRest": 30 }
 * Power saving, tank calibration and pump guards. The board saves them in flash.
 */
export async function POST(req: Request) {
  if (!(await getSession())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const b = (await req.json().catch(() => null)) as Partial<AutomationInput> | null;
  if (!b) return Response.json({ error: "Invalid JSON" }, { status: 400 });

  const num = (v: unknown) => (typeof v === "number" ? v : Number(v));
  const input: AutomationInput = {
    ps: b.ps === true,
    psLimit: num(b.psLimit), psResume: num(b.psResume),
    tankEmpty: num(b.tankEmpty), tankFull: num(b.tankFull), tankL: num(b.tankL),
    fillStart: num(b.fillStart), fillStop: num(b.fillStop), dryRun: num(b.dryRun),
    fillMax: num(b.fillMax), fillRest: num(b.fillRest),
  };
  const err = validateAutomation(input);
  if (err) return Response.json({ error: err }, { status: 400 });

  try {
    await sendAutomation(input);
    return Response.json({ ok: true, settings: input });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}
