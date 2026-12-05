"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, createToken } from "@/lib/token";
import { createUser, UserError } from "@/lib/users";
import { VISITOR_COOKIE, clientIp, firstVisit, linkVisitor } from "@/lib/leads";
import { logActivity } from "@/lib/activity";
import { allow } from "@/lib/rate-limit";

export type SignupState = {
  error: string | null;
  values: { fullName: string; username: string; email: string; mobile: string };
};

/** Public sign-up: creates a client account (active right away) and signs it in. */
export async function signup(_prev: SignupState, form: FormData): Promise<SignupState> {
  const values = {
    fullName: String(form.get("fullName") ?? "").trim(),
    username: String(form.get("username") ?? "").trim(),
    email: String(form.get("email") ?? "").trim(),
    mobile: String(form.get("mobile") ?? "").trim(),
  };
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");

  // Hidden field people never fill in; simple bots do
  if (String(form.get("website") ?? "")) return { error: "Sign-up failed. Please try again.", values };
  if (!values.fullName) return { error: "Enter your name.", values };
  if (password !== confirm) return { error: "The two passwords don't match.", values };

  const h = await headers();
  const ip = clientIp(h);
  if (!allow(`signup:${ip ?? "?"}`, 5, 3600_000)) {
    return { error: "Too many sign-ups from this network. Try again in an hour.", values };
  }

  const jar = await cookies();
  const visitor = jar.get(VISITOR_COOKIE)?.value ?? null;
  let user;
  try {
    const fv = await firstVisit(visitor);
    user = await createUser(
      { ...values, password },
      "client",
      null,
      { visitor, ip, referrer: fv?.referrer ?? null, source: fv?.source ?? "Direct" },
    );
    await linkVisitor(visitor, user.id);
  } catch (e) {
    if (e instanceof UserError) return { error: e.message, values };
    console.error("[signup]", (e as Error).message);
    return { error: "Can't create the account right now. Please try again later.", values };
  }

  await logActivity({ source: "user", category: "auth", type: "signup", level: "ok", user: { uid: user.id, user: user.username }, message: `New client signed up: ${user.fullName} (${user.email})` });

  const { token, maxAge } = createToken({ uid: user.id, user: user.username, role: user.role, sv: 1 });
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge });
  redirect("/dashboard");
}
