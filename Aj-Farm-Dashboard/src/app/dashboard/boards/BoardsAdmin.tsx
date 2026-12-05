"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BoardSummary, BoardView } from "@/lib/types";
import {
  BOARD_NAME_MAX, MQTT_PASSWORD_MAX, MQTT_USER_MAX, boardFieldsError, boardIdError, suggestBoardId, topicBase,
} from "@/lib/board-rules.mjs";
import { Banner, Card, CardHead, Dot, Pill, type Tone } from "../ui";

type Row = BoardView & { live: BoardSummary };
type Draft = { boardId: string; name: string; mqttHost: string; mqttPort: string; mqttUsername: string; mqttPassword: string; removePassword: boolean; ownerId: string };
type Client = { id: number; username: string; fullName: string };

const inputCls = "h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25";

const liveTone = (b: BoardSummary): Tone => (!b.brokerConnected ? "idle" : b.status === "online" ? "ok" : b.status === "offline" ? "bad" : "idle");
const liveLabel = (b: BoardSummary) => (!b.brokerConnected ? "Broker not reachable" : b.status === "online" ? "Online" : b.status === "offline" ? "Offline" : "Waiting for board");

function draftError(d: Draft, adding: boolean): string | null {
  return (adding ? boardIdError(d.boardId.trim()) : null) ?? boardFieldsError({
    name: d.name.trim(), host: d.mqttHost.trim(), port: Number(d.mqttPort), username: d.mqttUsername.trim(), password: d.mqttPassword,
  });
}

/** Calls a /api/boards endpoint; returns [error, json]. */
function useApi() {
  const router = useRouter();
  /** refresh: reload the page data after a change (off on /dashboard, which would jump to the new board). */
  return async <T,>(url: string, method: string, body?: object, refresh = true): Promise<[string | null, T | null]> => {
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401) { router.push("/login?next=/dashboard/boards"); return ["Signed out.", null]; }
      const json = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) return [json.error || `Request failed (${res.status})`, null];
      if (method !== "GET" && refresh) router.refresh();
      return [null, json];
    } catch (e) {
      return [(e as Error).message, null];
    }
  };
}

/** staff (super admin, sub-admin): every board, with its client. A client: only their own boards. */
export function BoardsAdmin({ boards, staff, clients }: { boards: Row[] | null; staff: boolean; clients: Client[] }) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-3 py-5 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/dashboard" className="rounded-lg px-2 py-1 text-sm font-medium text-mute transition hover:bg-surface-2 hover:text-ink">‹ Boards</Link>
        <h1 className="text-2xl font-semibold tracking-tight">{staff ? "Manage boards" : "My boards"}</h1>
      </div>

      {!boards ? (
        <Banner tone="bad">Can&apos;t reach the database. Check the <code className="font-mono">DB_*</code> settings and <code className="font-mono">ENCRYPTION_KEY</code> in <code className="font-mono">.env.local</code>, then run <code className="font-mono">npm run migrate</code>.</Banner>
      ) : (
        <>
          <AddBoardCard last={boards[boards.length - 1]} clients={staff ? clients : undefined} />

          <Card>
            <CardHead title="Boards" right={<span className="text-sm text-mute">{boards.length}</span>} />
            {boards.length === 0 ? (
              <p className="text-sm text-mute">No boards yet. Use <b>Add board</b> above.</p>
            ) : (
              <ul className="divide-y divide-line">
                {boards.map((b) => <BoardRow key={`${b.boardId}|${b.name}|${b.mqttHost}|${b.mqttPort}|${b.mqttUsername}|${b.hasPassword}|${b.ownerId}`} b={b} clients={staff ? clients : undefined} />)}
              </ul>
            )}
            <p className="mt-4 text-xs text-mute">
              Each board connects to its own MQTT broker with its own login. The dashboard opens one connection per board.
              {staff
                ? " A client sees only the boards given to them; the super admin and sub-admins see every board."
                : " Only you (and the farm's admins) can see your boards."}
            </p>
          </Card>
        </>
      )}
    </main>
  );
}

/* ---------------- add board ---------------- */

/**
 * "Add board" card: a button that opens the form in place, then the Config.h steps for the new board.
 * firstBoard: the version shown on /dashboard when no board exists yet (bigger intro, "Open board" at the end).
 */
export function AddBoardCard({
  last, firstBoard = false, clients,
}: {
  last?: Pick<BoardView, "mqttHost" | "mqttPort" | "mqttUsername">;
  firstBoard?: boolean;
  /** Staff: pick the client who owns it. */
  clients?: Client[];
}) {
  const api = useApi();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);   // board ID just added: show its Config.h

  const start = () => {
    setCreated(null);
    setError(null);
    setDraft({
      boardId: suggestBoardId(), name: "",
      mqttHost: last?.mqttHost ?? "", mqttPort: String(last?.mqttPort ?? 1883), mqttUsername: last?.mqttUsername ?? "",
      mqttPassword: "", removePassword: false, ownerId: "",
    });
  };

  async function add(d: Draft) {
    setBusy(true); setError(null);
    const [err] = await api("/api/boards", "POST", {
      boardId: d.boardId.trim(), name: d.name.trim(), mqttHost: d.mqttHost.trim(), mqttPort: Number(d.mqttPort),
      mqttUsername: d.mqttUsername.trim(), mqttPassword: d.mqttPassword,
      ...(clients ? { ownerId: d.ownerId ? Number(d.ownerId) : null } : {}),
    }, !firstBoard);
    setBusy(false);
    if (err) { setError(err); return; }
    setCreated(d.boardId.trim());
    setDraft(null);
  }

  if (created) {
    return (
      <Card>
        <CardHead title="Board added. Now flash it" />
        <InstallSteps boardId={created} />
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/dashboard/${encodeURIComponent(created)}`} className="h-10 rounded-xl bg-brand px-5 text-sm leading-10 font-medium text-brand-ink hover:brightness-110">Open board</Link>
          <button onClick={start} className="h-10 rounded-xl border border-line px-5 text-sm font-medium hover:bg-surface-2">Add another board</button>
        </div>
      </Card>
    );
  }

  return (
    <Card className={firstBoard ? "border-dashed" : ""}>
      <CardHead title={firstBoard ? "Add your first board" : "Add board"} icon={<BoardIcon />} />
      {!draft ? (
        <div className={firstBoard ? "py-2" : ""}>
          <p className="text-sm text-mute">
            {firstBoard
              ? "No ESP32 board is connected yet. Add a board here: you get a board ID and the Config.h lines to flash, then it shows up on this page."
              : "Give a new ESP32 its own board ID and MQTT login."}
          </p>
          <button onClick={start} className="mt-4 h-11 rounded-xl bg-brand px-6 font-medium text-brand-ink hover:brightness-110">+ Add board</button>
        </div>
      ) : (
        <BoardForm
          draft={draft}
          adding
          clients={clients}
          busy={busy}
          error={error}
          submitLabel="Add board"
          onChange={setDraft}
          onCancel={() => { setDraft(null); setError(null); }}
          onSubmit={add}
        />
      )}
    </Card>
  );
}

function BoardIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="6" y="6" width="12" height="12" rx="2" /><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </svg>
  );
}

/* ---------------- form ---------------- */

function Field({ label, hint, children, className = "" }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-xs text-mute ${className}`}>
      {label}
      {children}
      {hint && <span>{hint}</span>}
    </label>
  );
}

function BoardForm({
  draft: d, adding, clients, busy, error, submitLabel, hasPassword, onChange, onCancel, onSubmit,
}: {
  draft: Draft;
  adding?: boolean;
  clients?: Client[];
  busy: boolean;
  error: string | null;
  submitLabel: string;
  hasPassword?: boolean;
  onChange: (d: Draft) => void;
  onCancel: () => void;
  onSubmit: (d: Draft) => void;
}) {
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...d, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const invalid = draftError(d, !!adding);

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!invalid) onSubmit(d); }} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {adding && (
        <Field label="Board ID (put the same in Config.h as BOARD_ID)" hint={<>Topics: <code className="font-mono">{topicBase(d.boardId.trim() || "…")}/…</code></>}>
          <span className="flex gap-2">
            <input value={d.boardId} onChange={set("boardId")} maxLength={32} autoComplete="off" spellCheck={false} className={`${inputCls} font-mono`} />
            <button type="button" onClick={() => onChange({ ...d, boardId: suggestBoardId() })} className="h-11 shrink-0 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:bg-surface-2">New ID</button>
          </span>
        </Field>
      )}
      <Field label="Board name" className={adding ? "" : "sm:col-span-2"}>
        <input value={d.name} onChange={set("name")} maxLength={BOARD_NAME_MAX} placeholder="North field" className={inputCls} />
      </Field>
      <Field label="MQTT broker (IP or host name)">
        <input value={d.mqttHost} onChange={set("mqttHost")} placeholder="192.168.29.137" autoComplete="off" spellCheck={false} className={inputCls} />
      </Field>
      <Field label="MQTT port">
        <input value={d.mqttPort} onChange={set("mqttPort")} inputMode="numeric" className={inputCls} />
      </Field>
      <Field label="MQTT username (empty if the broker has no login)">
        <input value={d.mqttUsername} onChange={set("mqttUsername")} maxLength={MQTT_USER_MAX} autoComplete="off" className={inputCls} />
      </Field>
      <Field
        label={adding ? "MQTT password" : "New MQTT password"}
        hint={!adding && (hasPassword ? "Leave empty to keep the saved password." : "No password saved.")}
      >
        <input
          value={d.mqttPassword} onChange={set("mqttPassword")} type="password" maxLength={MQTT_PASSWORD_MAX}
          autoComplete="new-password" disabled={d.removePassword} className={inputCls}
        />
      </Field>
      {clients && (
        <Field label="Client (owner)" hint="The client sees and controls this board. Admins always see every board." className="sm:col-span-2">
          <select value={d.ownerId} onChange={set("ownerId")} className={inputCls}>
            <option value="">No client (admins only)</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.username}{c.fullName ? ` · ${c.fullName}` : ""}</option>)}
          </select>
        </Field>
      )}
      {!adding && hasPassword && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={d.removePassword} onChange={set("removePassword")} className="h-4 w-4 accent-[var(--brand)]" />
          Remove the saved MQTT password
        </label>
      )}
      <div className="sm:col-span-2">
        {invalid && (d.name || d.mqttHost) && <p className="mb-2 text-sm text-bad">{invalid}</p>}
        {error && <p role="alert" className="mb-2 text-sm text-bad">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={busy || !!invalid} className="h-11 rounded-xl bg-brand px-6 font-medium text-brand-ink hover:brightness-110 disabled:opacity-40">
            {busy ? "Saving…" : submitLabel}
          </button>
          <button type="button" onClick={onCancel} disabled={busy} className="h-11 rounded-xl border border-line px-5 font-medium hover:bg-surface-2 disabled:opacity-40">Cancel</button>
        </div>
      </div>
    </form>
  );
}

/* ---------------- Config.h ---------------- */

function InstallSteps({ boardId }: { boardId: string }) {
  return (
    <ol className="list-decimal space-y-3 pl-5 text-sm">
      <li>Open <code className="font-mono">AJ-Farm-Pilot/src/config/Config.h</code> and replace the <code className="font-mono">BOARD_ID</code> and <code className="font-mono">MQTT_*</code> lines with:
        <ConfigSnippet boardId={boardId} />
      </li>
      <li>Upload the firmware to this ESP32. When it connects, it shows as <b>Online</b> here.</li>
      <li>Each board needs its own <code className="font-mono">BOARD_ID</code>. Two boards with the same ID control each other&apos;s relays.</li>
    </ol>
  );
}

function ConfigSnippet({ boardId }: { boardId: string }) {
  const api = useApi();
  const [snippet, setSnippet] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function load() {
    const [err, json] = await api<{ snippet: string }>(`/api/boards/${encodeURIComponent(boardId)}/config-h`, "GET");
    if (err) setError(err);
    else setSnippet(json!.snippet);
  }

  if (!snippet) {
    return (
      <div className="mt-2">
        <button type="button" onClick={load} className="h-9 rounded-lg border border-line px-3 text-sm font-medium hover:bg-surface-2">Show Config.h lines (includes MQTT password)</button>
        {error && <p role="alert" className="mt-1 text-sm text-bad">{error}</p>}
      </div>
    );
  }
  return (
    <div className="mt-2">
      <pre className="overflow-x-auto rounded-xl bg-surface-2 p-3 font-mono text-xs leading-relaxed">{snippet}</pre>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={async () => { await navigator.clipboard.writeText(snippet); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
          className="h-9 rounded-lg bg-brand px-3 text-sm font-medium text-brand-ink hover:brightness-110"
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <button type="button" onClick={() => setSnippet(null)} className="h-9 rounded-lg border border-line px-3 text-sm font-medium hover:bg-surface-2">Hide</button>
      </div>
    </div>
  );
}

/* ---------------- one board ---------------- */

function BoardRow({ b, clients }: { b: Row; clients?: Client[] }) {
  const api = useApi();
  const [open, setOpen] = useState<"edit" | "config" | null>(null);
  const toDraft = (): Draft => ({
    boardId: b.boardId, name: b.name, mqttHost: b.mqttHost, mqttPort: String(b.mqttPort), mqttUsername: b.mqttUsername,
    mqttPassword: "", removePassword: false, ownerId: b.ownerId ? String(b.ownerId) : "",
  });
  const [d, setD] = useState<Draft>(toDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/boards/${encodeURIComponent(b.boardId)}`;

  async function save(x: Draft) {
    setBusy(true); setError(null);
    const [err] = await api(url, "PATCH", {
      name: x.name.trim(), mqttHost: x.mqttHost.trim(), mqttPort: Number(x.mqttPort), mqttUsername: x.mqttUsername.trim(),
      mqttPassword: x.removePassword ? null : x.mqttPassword,
      ...(clients ? { ownerId: x.ownerId ? Number(x.ownerId) : null } : {}),
    });
    setBusy(false);
    if (err) setError(err);
    else setOpen(null);
  }

  async function remove() {
    if (!confirm(`Delete board "${b.name}" (${b.boardId})? The ESP32 keeps running, but the dashboard stops showing it.`)) return;
    setBusy(true); setError(null);
    const [err] = await api(url, "DELETE");
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        <Dot tone={liveTone(b.live)} big />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{b.name} <span className="font-mono text-xs font-normal text-mute">{b.boardId}</span></p>
          <p className="truncate text-xs text-mute">
            {liveLabel(b.live)} · {b.mqttHost}:{b.mqttPort}{b.mqttUsername ? ` · user ${b.mqttUsername}` : " · no login"}
            {clients && <> · {b.ownerName ? <>client <b className="font-medium text-ink">{b.ownerName}</b></> : "no client"}</>}
          </p>
        </div>
        <Pill tone={liveTone(b.live)}>{liveLabel(b.live)}</Pill>
        <Link href={`/dashboard/${encodeURIComponent(b.boardId)}`} className="h-9 rounded-lg border border-line px-3 text-sm leading-9 font-medium hover:bg-surface-2">Open</Link>
        <button onClick={() => setOpen(open === "config" ? null : "config")} className="h-9 rounded-lg border border-line px-3 text-sm font-medium hover:bg-surface-2">Config.h</button>
        <button onClick={() => { setD(toDraft()); setError(null); setOpen(open === "edit" ? null : "edit"); }} className="h-9 rounded-lg border border-line px-3 text-sm font-medium hover:bg-surface-2">
          {open === "edit" ? "Close" : "Edit"}
        </button>
      </div>

      {open === "config" && (
        <div className="mt-3 rounded-2xl bg-surface-2/60 p-4">
          <InstallSteps boardId={b.boardId} />
        </div>
      )}

      {open === "edit" && (
        <div className="mt-3 rounded-2xl bg-surface-2/60 p-4">
          <BoardForm
            draft={d}
            clients={clients}
            busy={busy}
            error={error}
            hasPassword={b.hasPassword}
            submitLabel="Save changes"
            onChange={setD}
            onCancel={() => setOpen(null)}
            onSubmit={save}
          />
          <p className="mt-3 text-xs text-mute">The board ID can&apos;t change, it is flashed into the ESP32. If you change the MQTT settings here, change them in Config.h and re-flash too.</p>
          <button onClick={remove} disabled={busy} className="mt-3 h-10 rounded-xl border border-bad/40 px-4 text-sm font-medium text-bad hover:bg-bad/10 disabled:opacity-40">
            Delete board
          </button>
        </div>
      )}
      {open !== "edit" && error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
    </li>
  );
}
