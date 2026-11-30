import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { env } from "./env";

export const SESSION_COOKIE = "ajf_session";

type Session = { user: string; exp: number };

function sign(data: string): string {
  return createHmac("sha256", env.sessionSecret).update(data).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function createToken(user: string): { token: string; maxAge: number } {
  const maxAge = Math.round(env.sessionHours * 3600);
  const payload: Session = { user, exp: Date.now() + maxAge * 1000 };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return { token: `${data}.${sign(data)}`, maxAge };
}

export function verifyToken(token: string | undefined): Session | null {
  if (!token) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig || !safeEqual(sig, sign(data))) return null;
  try {
    const s = JSON.parse(Buffer.from(data, "base64url").toString()) as Session;
    if (typeof s.user !== "string" || typeof s.exp !== "number" || s.exp < Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

/** Constant-time check against ADMIN_USERNAME / ADMIN_PASSWORD from env. */
export function checkCredentials(user: string, password: string): boolean {
  const okUser = safeEqual(user, env.adminUser);
  const okPass = safeEqual(password, env.adminPassword);
  return okUser && okPass;
}

/** For Server Components, Server Actions and Route Handlers. */
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return verifyToken(store.get(SESSION_COOKIE)?.value);
}
