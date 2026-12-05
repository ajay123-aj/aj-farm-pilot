"use server";

import { cookies, headers } from "next/headers";
import { checkContact, saveContact } from "@/lib/contacts";
import { VISITOR_COOKIE, clientIp, firstVisit } from "@/lib/leads";
import { allow } from "@/lib/rate-limit";

export type ContactValues = { fullName: string; mobile: string; email: string; message: string };
export type ContactState = { error: string | null; sent: boolean; values: ContactValues };

/** Main-page "Contact us" form. Saved for the super admin's Leads page. */
export async function sendContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  const values: ContactValues = {
    fullName: String(form.get("fullName") ?? ""),
    mobile: String(form.get("mobile") ?? ""),
    email: String(form.get("email") ?? ""),
    message: String(form.get("message") ?? ""),
  };
  // Hidden field people never fill in; simple bots do. Pretend it worked.
  if (String(form.get("website") ?? "")) return { error: null, sent: true, values };

  const checked = checkContact(values);
  if ("error" in checked) return { error: checked.error, sent: false, values };

  const h = await headers();
  const ip = clientIp(h);
  if (!allow(`contact:${ip ?? "?"}`, 5, 3600_000)) {
    return { error: "Too many messages from this network. Please try again in an hour.", sent: false, values };
  }

  const visitor = (await cookies()).get(VISITOR_COOKIE)?.value ?? null;
  try {
    const fv = await firstVisit(visitor);
    await saveContact(checked.value, { visitor, ip, source: fv?.source ?? "Direct", userAgent: h.get("user-agent") });
  } catch (e) {
    console.error("[contact]", (e as Error).message);
    return { error: "Can't send right now. Please try again later.", sent: false, values };
  }
  return { error: null, sent: true, values: { fullName: checked.value.fullName, mobile: "", email: "", message: "" } };
}
