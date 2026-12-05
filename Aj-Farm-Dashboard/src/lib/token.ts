import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";
import type { Role } from "./types";

/**
 * Signed login cookie. No database here, so src/proxy.ts can use it for its quick check.
 * session.ts re-checks the user in the database on every request.
 */
export const SESSION_COOKIE = "ajf_session";

/** uid = users.id, sv = users.session_version when the cookie was made. */
export type Session = { uid: number; user: string; role: Role; sv: number; exp: number };

function sign(data: string): string {
  return createHmac("sha256", env.sessionSecret).update(data).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function createToken(s: Omit<Session, "exp">): { token: string; maxAge: number } {
  const maxAge = Math.round(env.sessionHours * 3600);
  const payload: Session = { ...s, exp: Date.now() + maxAge * 1000 };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return { token: `${data}.${sign(data)}`, maxAge };
}

/** Signature and expiry only. Cookies from before user accounts (no uid) are rejected. */
export function verifyToken(token: string | undefined): Session | null {
  if (!token) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig || !safeEqual(sig, sign(data))) return null;
  try {
    const s = JSON.parse(Buffer.from(data, "base64url").toString()) as Session;
    if (
      typeof s.uid !== "number" || typeof s.user !== "string" || typeof s.sv !== "number" ||
      (s.role !== "master" && s.role !== "admin" && s.role !== "client") || typeof s.exp !== "number" || s.exp < Date.now()
    ) return null;
    return s;
  } catch {
    return null;
  }
}
