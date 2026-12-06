import { getMasterSession, getSession } from "@/lib/session";
import { createModel, listModels, type ModelInput } from "@/lib/board-models";
import { userErrorResponse } from "@/lib/users";
import { logUser } from "@/lib/activity";

/**
 * GET  /api/board-models   any signed-in user (the board form's model picker)
 * POST /api/board-models   super admin only: { "code": "m2", "name": "M2", "description": "...", "active": true }
 */
export async function GET() {
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json({ models: await listModels() });
  } catch (e) {
    return userErrorResponse(e);
  }
}

export async function POST(req: Request) {
  const session = await getMasterSession();
  if (!session) return Response.json({ error: "Only the super admin can manage board models." }, { status: 403 });
  const b = (await req.json().catch(() => null)) as ModelInput | null;
  if (!b) return Response.json({ error: "Invalid JSON" }, { status: 400 });
  try {
    const model = await createModel(b);
    await logUser(session, null, "admin", "model-create", `Added board model ${model.name} (${model.code})`);
    return Response.json({ ok: true, model }, { status: 201 });
  } catch (e) {
    return userErrorResponse(e);
  }
}
