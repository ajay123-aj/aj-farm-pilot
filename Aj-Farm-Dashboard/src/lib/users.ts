import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db } from "./db";
import { farmStamp } from "./farm-time";
import { dummyHash, hashPassword, verifyPassword } from "./password.mjs";
import {
  emailError, fullNameError, mobileError, normalizeEmail, normalizeMobile, passwordError, usernameError,
} from "./user-rules.mjs";
import type { Role, UserDetail, UserView } from "./types";

type Row = RowDataPacket & {
  id: number;
  username: string;
  full_name: string;
  mobile: string;
  email: string | null;
  password_hash: string;
  role: Role;
  is_active: number;
  session_version: number;
  created_by: number | null;
  signup_visitor: string | null;
  signup_ip: string | null;
  signup_referrer: string | null;
  signup_source: string | null;
  last_login_at: string | null;
  created_at: string;
  creator?: string | null;
  boards?: number;
};

/** A user-facing error with the HTTP status the API should answer with. */
export class UserError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** API answer for an error from this module: UserError -> its status, anything else -> 503. */
export function userErrorResponse(e: unknown): Response {
  if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
  console.error("[db]", (e as Error).message);
  return Response.json({ error: "Database error. Check the DB_* settings and run npm run migrate." }, { status: 503 });
}

const MASTER_LOCKED = "The super admin is set in .env.local (MASTER_ADMIN_*) and applied with npm run migrate.";

/** Who is doing it (from the session). */
export type Actor = { uid: number; role: Role };

export const isStaff = (role: Role | undefined) => role === "master" || role === "admin";

/** master manages sub-admins and clients; a sub-admin manages clients only. */
export function canManage(actor: Actor, target: Role): boolean {
  if (actor.role === "master") return target !== "master";
  if (actor.role === "admin") return target === "client";
  return false;
}

const toView = (r: Row): UserView => ({
  id: r.id,
  username: r.username,
  fullName: r.full_name,
  mobile: r.mobile,
  email: r.email,
  role: r.role,
  active: !!r.is_active,
  lastLoginAt: r.last_login_at,
  createdAt: r.created_at,
  createdBy: r.creator ?? null,
  boards: Number(r.boards ?? 0),
  signupSource: r.signup_source,
});

function duplicate(e: unknown): never {
  if ((e as { code?: string }).code === "ER_DUP_ENTRY") {
    const m = String((e as Error).message);
    throw new UserError(
      m.includes("mobile") ? "That mobile number is already used." :
      m.includes("email") ? "That email is already used." :
      "That username is already taken.",
      409,
    );
  }
  throw e;
}

const SELECT = `
  SELECT u.*, c.username AS creator, (SELECT COUNT(*) FROM boards b WHERE b.owner_id = u.id) AS boards
    FROM users u LEFT JOIN users c ON c.id = u.created_by`;

async function byId(id: number): Promise<Row | null> {
  const [rows] = await db().query<Row[]>(`${SELECT} WHERE u.id = ?`, [id]);
  return rows[0] ?? null;
}

/** Everyone this actor may see: master -> all, sub-admin -> clients (and themselves). */
export async function listUsers(actor: Actor): Promise<UserView[]> {
  const where = actor.role === "master" ? "" : "WHERE u.role = 'client' OR u.id = ?";
  const [rows] = await db().query<Row[]>(
    `${SELECT} ${where} ORDER BY FIELD(u.role, 'master', 'admin', 'client'), u.created_at DESC`,
    actor.role === "master" ? [] : [actor.uid],
  );
  return rows.map(toView);
}

/** What a session needs re-checked on every request. */
export async function authState(id: number): Promise<{ username: string; role: Role; active: boolean; sv: number } | null> {
  const [rows] = await db().query<Row[]>("SELECT username, role, is_active, session_version FROM users WHERE id = ?", [id]);
  const r = rows[0];
  return r ? { username: r.username, role: r.role, active: !!r.is_active, sv: r.session_version } : null;
}

/** Login with username, mobile number or email. Null when wrong or disabled (same answer, same time). */
export async function authenticate(login: string, password: string): Promise<{ user: UserView; sv: number } | null> {
  const [rows] = await db().query<Row[]>(
    `${SELECT} WHERE u.username = ? OR u.mobile = ? OR u.email = ? LIMIT 1`,
    [login, normalizeMobile(login), normalizeEmail(login)],
  );
  const r = rows[0];
  const ok = await verifyPassword(password, r?.password_hash ?? (await dummyHash()));
  if (!r || !ok || !r.is_active) return null;
  await db().query("UPDATE users SET last_login_at = NOW() WHERE id = ?", [r.id]);
  return { user: toView(r), sv: r.session_version };
}

export type NewUser = { username: string; fullName: string; mobile: string; email: string; password: string };
export type SignupInfo = { visitor: string | null; ip: string | null; referrer: string | null; source: string | null };

/**
 * Adds a user. role: "admin" (super admin only) or "client".
 * by = the admin who added it; null for a public sign-up (then signup = where they came from).
 */
export async function createUser(
  input: NewUser,
  role: "admin" | "client",
  by: Actor | null,
  signup?: SignupInfo,
): Promise<UserView> {
  if (by && !canManage(by, role)) throw new UserError(role === "admin" ? "Only the super admin can add sub-admins." : "Not allowed.", 403);
  const username = String(input.username ?? "").trim();
  const fullName = String(input.fullName ?? "").trim();
  const mobile = normalizeMobile(input.mobile);
  const email = normalizeEmail(input.email);
  const err = usernameError(username) ?? fullNameError(fullName) ?? mobileError(mobile) ?? emailError(email) ?? passwordError(input.password);
  if (err) throw new UserError(err);

  try {
    const [res] = await db().query<ResultSetHeader>(
      `INSERT INTO users (username, full_name, mobile, email, password_hash, role, created_by,
                          signup_visitor, signup_ip, signup_referrer, signup_source, created_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        username, fullName, mobile, email, await hashPassword(input.password), role, by?.uid ?? null,
        signup?.visitor ?? null, signup?.ip?.slice(0, 45) ?? null, signup?.referrer?.slice(0, 255) ?? null, signup?.source?.slice(0, 100) ?? null,
        farmStamp(),   // farm time, same clock as the visits it is compared with
        signup ? farmStamp() : null,   // a public sign-up is signed in right away
      ],
    );
    return toView((await byId(res.insertId))!);
  } catch (e) {
    duplicate(e);
  }
}

export type UserChanges = { fullName?: string; mobile?: string; email?: string; password?: string; active?: boolean };

/** The target user, if this actor may manage them (else a 403 / 404 UserError). */
async function managed(actor: Actor, id: number): Promise<Row> {
  const r = await byId(id);
  // A sub-admin can't tell other staff apart from missing users
  if (!r || (actor.role !== "master" && r.role !== "client")) throw new UserError("User not found.", 404);
  if (r.role === "master") throw new UserError(MASTER_LOCKED, 403);
  if (!canManage(actor, r.role)) throw new UserError("Not allowed.", 403);
  return r;
}

export async function updateUser(actor: Actor, id: number, changes: UserChanges): Promise<UserView> {
  const r = await managed(actor, id);

  const sets: string[] = [];
  const args: unknown[] = [];
  let logout = false;

  if (changes.fullName !== undefined) {
    const fullName = String(changes.fullName).trim();
    const err = fullNameError(fullName);
    if (err) throw new UserError(err);
    sets.push("full_name = ?"); args.push(fullName);
  }
  if (changes.mobile !== undefined) {
    const mobile = normalizeMobile(changes.mobile);
    const err = mobileError(mobile);
    if (err) throw new UserError(err);
    sets.push("mobile = ?"); args.push(mobile);
  }
  if (changes.email !== undefined) {
    const email = normalizeEmail(changes.email);
    const err = emailError(email);
    if (err) throw new UserError(err);
    sets.push("email = ?"); args.push(email);
  }
  if (changes.password !== undefined && changes.password !== "") {
    const err = passwordError(changes.password);
    if (err) throw new UserError(err);
    sets.push("password_hash = ?"); args.push(await hashPassword(changes.password));
    logout = true;
  }
  if (changes.active !== undefined) {
    if (typeof changes.active !== "boolean") throw new UserError("active must be true or false.");
    sets.push("is_active = ?"); args.push(changes.active ? 1 : 0);
    if (!changes.active) logout = true;
  }
  if (!sets.length) return toView(r);
  if (logout) sets.push("session_version = session_version + 1");   // signs the user out everywhere

  try {
    await db().query(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`, [...args, id]);
  } catch (e) {
    duplicate(e);
  }
  return toView((await byId(id))!);
}

/** Deletes a user; their boards stay, without an owner. Returns the deleted username. */
export async function deleteUser(actor: Actor, id: number): Promise<string> {
  const r = await managed(actor, id);
  await db().query("DELETE FROM users WHERE id = ?", [id]);
  return r.username;
}

/** Full details of one user, for the detail page (null = not found or not allowed). */
export async function getUserDetail(actor: Actor, id: number): Promise<UserDetail | null> {
  const r = await byId(id);
  if (!r) return null;
  if (actor.role !== "master" && r.role !== "client" && r.id !== actor.uid) return null;
  if (actor.role === "client") return null;

  type V = RowDataPacket & UserDetail["visits"][number];
  const [visits] = await db().query<V[]>(
    `SELECT at, path, source, device, browser, os, ip FROM site_visits
      WHERE user_id = ? ${r.signup_visitor ? "OR visitor_id = ?" : ""}
      ORDER BY id DESC LIMIT 30`,
    r.signup_visitor ? [id, r.signup_visitor] : [id],
  );
  const [[agg]] = await db().query<(RowDataPacket & { n: number; first: string | null })[]>(
    `SELECT COUNT(*) AS n, MIN(at) AS first FROM site_visits WHERE user_id = ? ${r.signup_visitor ? "OR visitor_id = ?" : ""}`,
    r.signup_visitor ? [id, r.signup_visitor] : [id],
  );
  return {
    ...toView(r),
    signupIp: r.signup_ip,
    signupReferrer: r.signup_referrer,
    visits: visits.map((v) => ({ at: v.at, path: v.path, source: v.source, device: v.device, browser: v.browser, os: v.os, ip: v.ip })),
    visitCount: Number(agg?.n ?? 0),
    firstVisitAt: agg?.first ?? null,
  };
}
