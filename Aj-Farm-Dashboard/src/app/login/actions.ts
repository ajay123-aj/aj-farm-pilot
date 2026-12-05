"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, createToken } from "@/lib/token";
import { authenticate } from "@/lib/users";
import { getSession } from "@/lib/session";
import { logActivity } from "@/lib/activity";

export type LoginState = { error: string | null; username: string };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const username = String(form.get("username") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "");

  if (!username || !password) {
    return { error: "Enter your username (or mobile / email) and password.", username };
  }

  let result: Awaited<ReturnType<typeof authenticate>>;
  try {
    result = await authenticate(username, password);
  } catch (e) {
    console.error("[auth] login failed, user database unavailable:", (e as Error).message);
    return { error: "Can't reach the user database. Check the DB_* settings in .env.local and run npm run migrate.", username };
  }
  if (!result) {
    await logActivity({ source: "user", category: "auth", type: "login-failed", level: "warn", user: { uid: null, user: username }, message: `Failed sign-in as "${username.slice(0, 40)}"` });
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return { error: "Wrong username/mobile/email or password, or the account is disabled.", username };
  }

  const { user, sv } = result;
  const { token, maxAge } = createToken({ uid: user.id, user: user.username, role: user.role, sv });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
  await logActivity({ source: "user", category: "auth", type: "login", level: "ok", user: { uid: user.id, user: user.username }, message: `Signed in (${user.role === "master" ? "super admin" : user.role === "admin" ? "sub-admin" : "client"})` });

  // Only allow redirects back into this app
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function logout() {
  const session = await getSession().catch(() => null);
  if (session) await logActivity({ source: "user", category: "auth", type: "logout", user: session, message: "Signed out" });
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}
