import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifyToken, type Session } from "./token";
import { authState } from "./users";

export { SESSION_COOKIE, createToken, verifyToken, type Session } from "./token";

/**
 * For Server Components, Server Actions and Route Handlers.
 * Checks the cookie, then the database: a deleted or disabled user, or one whose password was
 * changed (session_version bumped), is logged out on their next request.
 */
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const s = verifyToken(store.get(SESSION_COOKIE)?.value);
  if (!s) return null;
  try {
    const u = await authState(s.uid);
    if (!u || !u.active || u.sv !== s.sv) return null;
    return { ...s, user: u.username, role: u.role };
  } catch (e) {
    console.error("[auth] user database unavailable:", (e as Error).message);
    return null;
  }
}

/** Session of the super admin (master, from .env.local), or null. */
export async function getMasterSession(): Promise<Session | null> {
  const s = await getSession();
  return s?.role === "master" ? s : null;
}

/** Session of the super admin or a sub-admin (they manage clients and every board), or null. */
export async function getStaffSession(): Promise<Session | null> {
  const s = await getSession();
  return s?.role === "master" || s?.role === "admin" ? s : null;
}
