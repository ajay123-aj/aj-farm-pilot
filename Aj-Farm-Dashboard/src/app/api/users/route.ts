import { getStaffSession } from "@/lib/session";
import { userErrorResponse, createUser, listUsers, type NewUser } from "@/lib/users";
import { logUser } from "@/lib/activity";

/**
 * Super admin and sub-admins.
 * GET  /api/users      super admin: everyone; sub-admin: clients
 * POST /api/users { "role": "admin" | "client", "username", "fullName", "mobile", "email", "password" }
 *      role "admin" (sub-admin) only by the super admin.
 */
export async function GET() {
  const session = await getStaffSession();
  if (!session) return Response.json({ error: "Only admins can manage users." }, { status: 403 });
  try {
    return Response.json({ users: await listUsers(session) });
  } catch (e) {
    return userErrorResponse(e);
  }
}

export async function POST(req: Request) {
  const session = await getStaffSession();
  if (!session) return Response.json({ error: "Only admins can manage users." }, { status: 403 });
  const b = (await req.json().catch(() => null)) as (Partial<NewUser> & { role?: string }) | null;
  if (!b) return Response.json({ error: "Invalid JSON" }, { status: 400 });
  const role = b.role === "admin" ? "admin" : "client";
  try {
    const user = await createUser({
      username: String(b.username ?? ""),
      fullName: String(b.fullName ?? ""),
      mobile: String(b.mobile ?? ""),
      email: String(b.email ?? ""),
      password: String(b.password ?? ""),
    }, role, session);
    await logUser(session, null, "admin", "user-create", `Added ${role === "admin" ? "sub-admin" : "client"} "${user.username}"${user.fullName ? ` (${user.fullName})` : ""}`);
    return Response.json({ ok: true, user }, { status: 201 });
  } catch (e) {
    return userErrorResponse(e);
  }
}
