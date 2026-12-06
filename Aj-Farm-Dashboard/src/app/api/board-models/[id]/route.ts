import { getMasterSession } from "@/lib/session";
import { deleteModel, updateModel, type ModelInput } from "@/lib/board-models";
import { userErrorResponse } from "@/lib/users";
import { logUser } from "@/lib/activity";

/**
 * Super admin only.
 * PATCH  /api/board-models/2 { "name", "description", "active" }   (the code can't change)
 * DELETE /api/board-models/2   (refused while a board uses it: retire it with active=false)
 */
export async function PATCH(req: Request, ctx: RouteContext<"/api/board-models/[id]">) {
  const session = await getMasterSession();
  if (!session) return Response.json({ error: "Only the super admin can manage board models." }, { status: 403 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "Board model not found." }, { status: 404 });
  const b = (await req.json().catch(() => null)) as ModelInput | null;
  if (!b) return Response.json({ error: "Invalid JSON" }, { status: 400 });
  try {
    const model = await updateModel(id, b);
    await logUser(session, null, "admin", "model-update", `Updated board model ${model.name} (${model.code})${b.active === false ? ", retired" : b.active === true ? ", active" : ""}`);
    return Response.json({ ok: true, model });
  } catch (e) {
    return userErrorResponse(e);
  }
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/board-models/[id]">) {
  const session = await getMasterSession();
  if (!session) return Response.json({ error: "Only the super admin can manage board models." }, { status: 403 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "Board model not found." }, { status: 404 });
  try {
    const model = await deleteModel(id);
    await logUser(session, null, "admin", "model-delete", `Deleted board model ${model.name} (${model.code})`, { level: "warn" });
    return Response.json({ ok: true });
  } catch (e) {
    return userErrorResponse(e);
  }
}
