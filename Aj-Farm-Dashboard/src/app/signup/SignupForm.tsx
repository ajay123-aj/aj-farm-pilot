"use client";

import { useActionState, useState, type ReactNode } from "react";
import { signup, type SignupState } from "./actions";
import { EMAIL_MAX, FULL_NAME_MAX, PASSWORD_MAX, USERNAME_MAX } from "@/lib/user-rules.mjs";

const initial: SignupState = { error: null, values: { fullName: "", username: "", email: "", mobile: "" } };
const inputCls = "h-12 w-full rounded-lg border border-line bg-surface px-3.5 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25";

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-mute">{hint}</p>}
    </div>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signup, initial);
  const [show, setShow] = useState(false);
  const v = state.values;

  return (
    // key: refill the fields from the server answer after an error
    <form key={JSON.stringify(v) + (state.error ?? "")} action={action} className="space-y-4">
      <Field id="fullName" label="Your name">
        <input id="fullName" name="fullName" defaultValue={v.fullName} required maxLength={FULL_NAME_MAX} autoComplete="name" autoFocus className={inputCls} />
      </Field>
      <Field id="email" label="Email">
        <input id="email" name="email" type="email" defaultValue={v.email} required maxLength={EMAIL_MAX} autoComplete="email" className={inputCls} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id="mobile" label="Mobile">
          <input id="mobile" name="mobile" type="tel" inputMode="tel" defaultValue={v.mobile} required placeholder="9876543210" autoComplete="tel" className={inputCls} />
        </Field>
        <Field id="username" label="Username" hint="3-50 letters or digits">
          <input id="username" name="username" defaultValue={v.username} required maxLength={USERNAME_MAX} autoComplete="username" spellCheck={false} className={inputCls} />
        </Field>
      </div>
      <Field id="password" label="Password" hint="At least 8 characters">
        <div className="relative">
          <input id="password" name="password" type={show ? "text" : "password"} required minLength={8} maxLength={PASSWORD_MAX} autoComplete="new-password" className={`${inputCls} pr-16`} />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-1 my-1 rounded-md px-3 text-sm text-mute hover:bg-surface-2 hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </Field>
      <Field id="confirm" label="Confirm password">
        <input id="confirm" name="confirm" type={show ? "text" : "password"} required maxLength={PASSWORD_MAX} autoComplete="new-password" className={inputCls} />
      </Field>
      {/* Spam trap: hidden from people */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />

      {state.error && (
        <p role="alert" className="rounded-lg border border-bad/30 bg-bad/10 px-3.5 py-2.5 text-sm text-bad">{state.error}</p>
      )}

      <button type="submit" disabled={pending} className="h-12 w-full rounded-lg bg-brand font-medium text-brand-ink transition hover:brightness-110 active:brightness-95 disabled:opacity-60">
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
