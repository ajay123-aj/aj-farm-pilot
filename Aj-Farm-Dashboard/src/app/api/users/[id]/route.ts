import { getStaffSession } from "@/lib/session";
import { userErrorResponse, deleteUser, updateUser, type UserChanges } from "@/lib/users";
import { logUser } from "@/lib/activity";

/**
 * Super admin: sub-admins and clients. Sub-admin: clients only. The super admin comes from .env.local.
 * PATCH  /api/users/3 { "fullName"?, "mobile"?, "email"?, "password"?, "active"? }   empty password = keep
 * DELETE /api/users/3   (their boards stay, without an owner)
 */
export async function PATCH(req: Request, ctx: RouteContext<"/api/users/[id]">) {
  const session = await getStaffSession();
  if (!session) return Response.json({ error: "Only admins can manage users." }, { status: 403 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "User not found." }, { status: 404 });

  const b = (await req.json().catch(() => null)) as UserChanges | null;
  if (!b) return Response.json({ error: "Invalid JSON" }, { status: 400 });
  try {
    const user = await updateUser(session, id, {
      fullName: b.fullName === undefined ? undefined : String(b.fullName),
      mobile: b.mobile === undefined ? undefined : String(b.mobile),
      email: b.email === undefined ? undefined : String(b.email),
      password: b.password === undefined ? undefined : String(b.password),
      active: b.active,
    });
    const what = [
      b.fullName !== undefined || b.mobile !== undefined || b.email !== undefined ? "details" : "",
      b.password ? "password" : "",
      b.active === true ? "enabled" : b.active === false ? "disabled" : "",
    ].filter(Boolean);
    await logUser(session, null, "admin", "user-update", `Updated user "${user.username}"${what.length ? ` (${what.join(", ")})` : ""}`, { level: b.active === false ? "warn" : "info" });
    return Response.json({ ok: true, user });
  } catch (e) {
    return userErrorResponse(e);
  }
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/users/[id]">) {
  const session = await getStaffSession();
  if (!session) return Response.json({ error: "Only admins can manage users." }, { status: 403 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "User not found." }, { status: 404 });
  try {
    const name = await deleteUser(session, id);
    await logUser(session, null, "admin", "user-delete", `Deleted user "${name}"`, { level: "warn" });
    return Response.json({ ok: true });
  } catch (e) {
    return userErrorResponse(e);
  }
}
