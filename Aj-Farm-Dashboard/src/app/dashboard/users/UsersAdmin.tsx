"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Role, UserView } from "@/lib/types";
import {
  EMAIL_MAX, FULL_NAME_MAX, PASSWORD_MAX, USERNAME_MAX,
  emailError, fullNameError, mobileError, normalizeEmail, normalizeMobile, passwordError, usernameError,
} from "@/lib/user-rules.mjs";
import { Banner, Card, CardHead, Pill, Switch } from "../ui";
import { Stamp } from "../../clock";

const inputCls = "h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25";

/** Calls a /api/users endpoint; returns an error message or null. Sends to /login when the session is gone. */
function useApi() {
  const router = useRouter();
  return async (url: string, method: string, body?: object): Promise<string | null> => {
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401) { router.push("/login?next=/dashboard/users"); return "Signed out."; }
      if (!res.ok) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        return error || `Request failed (${res.status})`;
      }
      router.refresh();   // reload the list from the server
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };
}

/**
 * Super admin: their own card, sub-admins and clients; can add both.
 * Sub-admin: clients only.
 */
export function UsersAdmin({ me, role, users }: { me: number; role: Role; users: UserView[] | null }) {
  const isMaster = role === "master";
  const master = users?.find((u) => u.role === "master");
  const admins = users?.filter((u) => u.role === "admin") ?? [];
  const clients = users?.filter((u) => u.role === "client") ?? [];
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? clients.filter((u) => [u.username, u.fullName, u.email ?? "", u.mobile].some((v) => v.toLowerCase().includes(needle)))
    : clients;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-5 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{isMaster ? "Users & clients" : "Clients"}</h1>
        {users && (
          <span className="text-sm text-mute">
            {clients.length} client{clients.length === 1 ? "" : "s"}{isMaster ? ` · ${admins.length} sub-admin${admins.length === 1 ? "" : "s"}` : ""}
          </span>
        )}
      </div>

      {!users ? (
        <Banner tone="bad">Can&apos;t reach the user database. Check the <code className="font-mono">DB_*</code> settings in <code className="font-mono">.env.local</code> and run <code className="font-mono">npm run migrate</code>.</Banner>
      ) : (
        <>
          {isMaster && master && (
            <Card>
              <CardHead title="Super admin" right={<Pill tone="ok">{master.id === me ? "You" : "Super admin"}</Pill>} />
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                <Fact label="Username" value={master.username} />
                <Fact label="Email" value={master.email ?? "—"} />
                <Fact label="Mobile" value={master.mobile} />
                <Fact label="Last login" value={<Stamp value={master.lastLoginAt} fallback="Never" />} />
              </dl>
              <p className="mt-3 text-xs text-mute">
                Set in <code className="font-mono">.env.local</code> (<code className="font-mono">MASTER_ADMIN_USERNAME</code>, <code className="font-mono">_PASSWORD</code>, <code className="font-mono">_MOBILE</code>, <code className="font-mono">_EMAIL</code>).
                After changing them run <code className="font-mono">npm run migrate</code>.
              </p>
            </Card>
          )}

          <AddUserCard isMaster={isMaster} />

          {isMaster && (
            <Card>
              <CardHead title="Sub-admins" right={<span className="text-sm text-mute">{admins.length}</span>} />
              {admins.length === 0 ? (
                <p className="text-sm text-mute">No sub-admins yet. Add one above (choose <b>Sub-admin</b>).</p>
              ) : (
                <ul className="divide-y divide-line">
                  {admins.map((u) => <UserRow key={`${u.id}|${u.fullName}|${u.mobile}|${u.email}|${u.active}`} u={u} />)}
                </ul>
              )}
              <p className="mt-4 text-xs text-mute">Sub-admins see every board and manage clients. Only you can add or remove sub-admins, and only you see visitor leads.</p>
            </Card>
          )}

          <Card>
            <CardHead
              title="Clients"
              right={
                <input
                  type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, mobile…"
                  aria-label="Search clients" className="h-9 w-56 max-w-full rounded-lg border border-line bg-surface px-3 text-sm"
                />
              }
            />
            {clients.length === 0 ? (
              <p className="text-sm text-mute">No clients yet. They appear here when they sign up on the main page, or when you add one above.</p>
            ) : shown.length === 0 ? (
              <p className="text-sm text-mute">No client matches “{q}”.</p>
            ) : (
              <ul className="divide-y divide-line">
                {shown.map((u) => <UserRow key={`${u.id}|${u.fullName}|${u.mobile}|${u.email}|${u.active}`} u={u} />)}
              </ul>
            )}
            <p className="mt-4 text-xs text-mute">A client sees and controls only their own boards. Open <b>Details</b> for their boards, activity and where they came from.</p>
          </Card>
        </>
      )}
    </main>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-mute">{label}</dt>
      <dd className="truncate font-medium">{value}</dd>
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs text-mute">
      {label}
      {children}
      {hint && <span>{hint}</span>}
    </label>
  );
}

/* ---------------- add ---------------- */

const EMPTY = { username: "", fullName: "", mobile: "", email: "", password: "" };

function AddUserCard({ isMaster }: { isMaster: boolean }) {
  const api = useApi();
  const [f, setF] = useState(EMPTY);
  const [role, setRole] = useState<"client" | "admin">("client");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const invalid = usernameError(f.username.trim()) ?? fullNameError(f.fullName.trim()) ?? mobileError(normalizeMobile(f.mobile))
    ?? emailError(normalizeEmail(f.email)) ?? passwordError(f.password);
  const touched = Object.values(f).some(Boolean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setDone(null);
    const err = await api("/api/users", "POST", { ...f, role: isMaster ? role : "client" });
    setBusy(false);
    if (err) setError(err);
    else { setDone(`Added ${role === "admin" && isMaster ? "sub-admin" : "client"} ${f.username.trim()}.`); setF(EMPTY); }
  }

  return (
    <Card>
      <CardHead
        title={isMaster ? "Add user" : "Add client"}
        right={isMaster ? (
          <div role="radiogroup" aria-label="Role" className="inline-flex rounded-xl border border-line bg-surface p-1">
            {([["client", "Client"], ["admin", "Sub-admin"]] as const).map(([k, l]) => (
              <button
                key={k} type="button" role="radio" aria-checked={role === k} onClick={() => setRole(k)}
                className={`h-8 rounded-lg px-3 text-sm font-medium transition ${role === k ? "bg-brand text-brand-ink" : "text-mute hover:bg-surface-2"}`}
              >
                {l}
              </button>
            ))}
          </div>
        ) : null}
      />
      <p className="-mt-2 mb-4 text-sm text-mute">
        {isMaster && role === "admin"
          ? "A sub-admin sees every board and can manage clients."
          : "A client sees only their own boards. Clients can also sign up themselves on the main page."}
      </p>
      <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Username (used to sign in)">
          <input value={f.username} onChange={set("username")} maxLength={USERNAME_MAX} autoComplete="off" className={inputCls} />
        </Field>
        <Field label="Full name">
          <input value={f.fullName} onChange={set("fullName")} maxLength={FULL_NAME_MAX} className={inputCls} />
        </Field>
        <Field label="Email (can also sign in with it)">
          <input value={f.email} onChange={set("email")} type="email" maxLength={EMAIL_MAX} autoComplete="off" className={inputCls} />
        </Field>
        <Field label="Mobile number (can also sign in with it)">
          <input value={f.mobile} onChange={set("mobile")} type="tel" inputMode="tel" placeholder="9876543210" className={inputCls} />
        </Field>
        <Field label="Password (min 8 characters)">
          <input value={f.password} onChange={set("password")} type="password" maxLength={PASSWORD_MAX} autoComplete="new-password" className={inputCls} />
        </Field>
        <div className="sm:col-span-2">
          {touched && invalid && <p className="mb-2 text-sm text-bad">{invalid}</p>}
          {error && <p role="alert" className="mb-2 text-sm text-bad">{error}</p>}
          {done && <p className="mb-2 text-sm text-ok">{done}</p>}
          <button
            type="submit"
            disabled={busy || !!invalid}
            className="h-11 rounded-xl bg-brand px-6 font-medium text-brand-ink hover:brightness-110 disabled:opacity-40"
          >
            {busy ? "Adding…" : isMaster && role === "admin" ? "Add sub-admin" : "Add client"}
          </button>
        </div>
      </form>
    </Card>
  );
}

/* ---------------- edit / disable / delete ---------------- */

function UserRow({ u }: { u: UserView }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState(u.fullName);
  const [mobile, setMobile] = useState(u.mobile);
  const [email, setEmail] = useState(u.email ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailChanged = normalizeEmail(email) !== (u.email ?? "");
  const dirty = fullName.trim() !== u.fullName || normalizeMobile(mobile) !== u.mobile || emailChanged || password !== "";
  const invalid = fullNameError(fullName.trim()) ?? mobileError(normalizeMobile(mobile))
    ?? (emailChanged ? emailError(normalizeEmail(email)) : null) ?? (password ? passwordError(password) : null);

  async function run(method: string, body?: object) {
    setBusy(true); setError(null);
    const err = await api(`/api/users/${u.id}`, method, body);
    setBusy(false);
    if (err) setError(err);
    return !err;
  }

  return (
    <li className="py-3">
      {/* Phone: details on top, controls on a second line under them. sm and up: one line */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full font-semibold uppercase ${u.active ? "bg-leaf/20 text-brand" : "bg-surface-2 text-mute"}`}>{u.username.slice(0, 1)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{u.username}</p>
            {u.fullName && <p className="truncate text-sm text-mute">{u.fullName}</p>}
            <p className="mt-0.5 truncate text-xs text-mute">
              {u.email ?? "no email"} · {u.mobile}
              {u.role === "client" && <> · {u.boards} board{u.boards === 1 ? "" : "s"}</>}
            </p>
            <p className="truncate text-xs text-mute">
              {u.createdBy ? `added by ${u.createdBy}` : u.role === "client" ? `signed up${u.signupSource ? ` via ${u.signupSource}` : ""}` : "added"} {u.createdAt.slice(0, 10)}
              {" · "}last login <Stamp value={u.lastLoginAt} fallback="never" />
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 pl-13 sm:shrink-0 sm:pl-0">
          <Switch
            checked={u.active}
            disabled={busy}
            label={u.active ? `Disable ${u.username}` : `Enable ${u.username}`}
            onChange={(v) => run("PATCH", { active: v })}
          />
          <span className={`w-16 text-sm font-medium ${u.active ? "text-ok" : "text-mute"}`}>{u.active ? "Active" : "Disabled"}</span>
          <div className="ml-auto flex gap-2 sm:ml-2">
            <Link href={`/dashboard/users/${u.id}`} className="h-9 rounded-lg border border-line px-3 text-sm leading-9 font-medium hover:bg-surface-2">Details</Link>
            <button
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className={`h-9 rounded-lg border px-3 text-sm font-medium transition ${open ? "border-brand/40 bg-brand/8 text-brand" : "border-line hover:bg-surface-2"}`}
            >
              {open ? "Close" : "Edit"}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div className="mt-3 grid grid-cols-1 gap-3 rounded-2xl bg-surface-2 p-4 sm:grid-cols-2">
          <Field label="Full name">
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={FULL_NAME_MAX} className={inputCls} />
          </Field>
          <Field label="Email">
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" maxLength={EMAIL_MAX} className={inputCls} />
          </Field>
          <Field label="Mobile number">
            <input value={mobile} onChange={(e) => setMobile(e.target.value)} type="tel" inputMode="tel" className={inputCls} />
          </Field>
          <Field label="New password" hint="Leave empty to keep. Changing it signs the user out.">
            <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" maxLength={PASSWORD_MAX} autoComplete="new-password" className={inputCls} />
          </Field>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button
              onClick={async () => {
                if (await run("PATCH", { fullName, mobile, password, ...(emailChanged ? { email } : {}) })) setPassword("");
              }}
              disabled={busy || !dirty || !!invalid}
              className="h-10 rounded-xl bg-brand px-5 text-sm font-medium text-brand-ink hover:brightness-110 disabled:opacity-40"
            >
              {busy ? "Saving…" : "Save changes"}
            </button>
            <button
              onClick={() => { if (confirm(`Delete user ${u.username}? This cannot be undone.${u.boards ? " Their boards stay, without a client." : ""}`)) run("DELETE"); }}
              disabled={busy}
              className="ml-auto h-10 rounded-xl border border-bad/40 px-4 text-sm font-medium text-bad hover:bg-bad/10 disabled:opacity-40"
            >
              Delete user
            </button>
          </div>
          {dirty && invalid && <p className="text-sm text-bad sm:col-span-2">{invalid}</p>}
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
    </li>
  );
}
