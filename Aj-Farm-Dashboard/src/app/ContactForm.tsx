"use client";

import { useActionState } from "react";
import { sendContact, type ContactState } from "./contact-action";
import { CONTACT_MESSAGE_MAX, EMAIL_MAX, FULL_NAME_MAX } from "@/lib/user-rules.mjs";

const initial: ContactState = { error: null, sent: false, values: { fullName: "", mobile: "", email: "", message: "" } };
const inputCls = "h-12 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25";

function Label({ htmlFor, children, optional }: { htmlFor: string; children: string; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">
      {children} {optional ? <span className="font-normal text-mute">(optional)</span> : <span className="text-bad" aria-hidden>*</span>}
    </label>
  );
}

export function ContactForm() {
  const [state, action, pending] = useActionState(sendContact, initial);
  const v = state.values;

  if (state.sent) {
    return (
      <div role="status" className="flex flex-col items-center rounded-2xl border border-ok/30 bg-ok/10 px-6 py-10 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-ok text-2xl font-bold text-white">✓</span>
        <p className="mt-4 text-lg font-semibold">Thank you{v.fullName ? `, ${v.fullName}` : ""}!</p>
        <p className="mt-1 max-w-sm text-sm text-mute">We got your message and will call or email you soon.</p>
      </div>
    );
  }

  return (
    // key: refill the fields from the server answer after an error
    <form key={JSON.stringify(v) + (state.error ?? "")} action={action} className="space-y-4">
      <div>
        <Label htmlFor="c-name">Your name</Label>
        <input id="c-name" name="fullName" defaultValue={v.fullName} required maxLength={FULL_NAME_MAX} autoComplete="name" className={inputCls} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="c-mobile">Mobile</Label>
          <input id="c-mobile" name="mobile" type="tel" inputMode="tel" defaultValue={v.mobile} required placeholder="9876543210" autoComplete="tel" className={inputCls} />
        </div>
        <div>
          <Label htmlFor="c-email">Email</Label>
          <input id="c-email" name="email" type="email" defaultValue={v.email} required maxLength={EMAIL_MAX} placeholder="name@example.com" autoComplete="email" className={inputCls} />
        </div>
      </div>
      <div>
        <Label htmlFor="c-message" optional>Message</Label>
        <textarea id="c-message" name="message" defaultValue={v.message} rows={4} maxLength={CONTACT_MESSAGE_MAX}
          placeholder="Tell us about your farm: how many lights and pumps, tank size, village…"
          className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25" />
      </div>
      {/* Spam trap: hidden from people */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />

      {state.error && (
        <p role="alert" className="rounded-xl border border-bad/30 bg-bad/10 px-3.5 py-2.5 text-sm text-bad">{state.error}</p>
      )}

      <button type="submit" disabled={pending} className="h-12 w-full rounded-xl bg-brand font-semibold text-brand-ink shadow-sm transition hover:brightness-110 active:brightness-95 disabled:opacity-60">
        {pending ? "Sending…" : "Send message"}
      </button>
      <p className="text-center text-xs text-mute">We only use your details to reply to you.</p>
    </form>
  );
}
