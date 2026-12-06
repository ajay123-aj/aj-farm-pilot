"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BoardModel, BoardView } from "@/lib/types";
import {
  BOARD_NAME_MAX, MQTT_PASSWORD_MAX, MQTT_USER_MAX, boardFieldsError, boardIdError, suggestBoardId, topicBase,
} from "@/lib/board-rules.mjs";
import { firmwareFolder } from "@/lib/model-rules.mjs";
import { Card, CardHead } from "./ui";
import { AlertButton, AlertDialog } from "./Alert";

/*
 * Add / edit / delete boards and their Config.h lines. Used on /dashboard: the "Add board" tile,
 * the ⋮ menu on each board card, and the first-board card when the account has no board yet.
 */

type Draft = { boardId: string; name: string; modelId: string; mqttHost: string; mqttPort: string; mqttUsername: string; mqttPassword: string; removePassword: boolean; ownerId: string };
export type Client = { id: number; username: string; fullName: string };
/** A board model as the picker needs it. */
export type ModelOption = Pick<BoardModel, "id" | "code" | "name" | "description" | "active">;
/** A board as the edit form needs it (never the MQTT password). */
export type ManagedBoard = Omit<BoardView, "createdAt" | "id">;

const inputCls = "h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25";

function draftError(d: Draft, adding: boolean): string | null {
  return (adding ? boardIdError(d.boardId.trim()) : null) ?? (d.modelId ? null : "Pick the board model.") ?? boardFieldsError({
    name: d.name.trim(), host: d.mqttHost.trim(), port: Number(d.mqttPort), username: d.mqttUsername.trim(), password: d.mqttPassword,
  });
}

/** Model code -> firmware folder, for the Config.h steps. */
const folderOf = (models: ModelOption[], id: string | number | null | undefined) =>
  firmwareFolder(models.find((m) => String(m.id) === String(id))?.code ?? "m1");

const newDraft = (models: ModelOption[], last?: Pick<BoardView, "mqttHost" | "mqttPort" | "mqttUsername">): Draft => ({
  boardId: suggestBoardId(), name: "",
  // One active model: pick it. Several: make the user choose.
  modelId: (() => { const a = models.filter((m) => m.active); return a.length === 1 ? String(a[0].id) : ""; })(),
  mqttHost: last?.mqttHost ?? "", mqttPort: String(last?.mqttPort ?? 1883), mqttUsername: last?.mqttUsername ?? "",
  mqttPassword: "", removePassword: false, ownerId: "",
});

/** Calls a /api/boards endpoint; returns [error, json]. */
function useApi() {
  const router = useRouter();
  /** refresh: reload the page data after a change (off for the first board, which would swap the card away). */
  return async <T,>(url: string, method: string, body?: object, refresh = true): Promise<[string | null, T | null]> => {
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401) { router.push("/login?next=/dashboard"); return ["Signed out.", null]; }
      const json = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) return [json.error || `Request failed (${res.status})`, null];
      if (method !== "GET" && refresh) router.refresh();
      return [null, json];
    } catch (e) {
      return [(e as Error).message, null];
    }
  };
}

/* ---------------- popup ---------------- */

/** Popup with a title bar and close button. Mount it to open; Esc or a click outside closes it. */
function Modal({ title, onClose, children, locked = false }: { title: string; onClose: () => void; children: ReactNode; locked?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); if (!locked) onClose(); }}
      onClick={(e) => { if (e.target === ref.current && !locked) onClose(); }}
      className="alert-pop m-auto max-h-[calc(100dvh-2rem)] w-[min(42rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/45 backdrop:backdrop-blur-[2px]"
    >
      <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
        <span className="grid size-9 place-items-center rounded-xl bg-brand/12 text-brand"><BoardIcon /></span>
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</h2>
        <button type="button" onClick={onClose} disabled={locked} aria-label="Close" className="grid size-9 place-items-center rounded-lg text-mute hover:bg-surface-2 hover:text-ink disabled:opacity-40">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </dialog>
  );
}

/* ---------------- add ---------------- */

/** The add form, then the Config.h steps for the new board. Mount it when the user asks to add one. */
function AddBoardFlow({
  last, clients, models, refresh, onCancel, onAdded, footer,
}: {
  last?: Pick<BoardView, "mqttHost" | "mqttPort" | "mqttUsername">;
  clients?: Client[];
  models: ModelOption[];
  refresh: boolean;
  onCancel: () => void;
  onAdded?: (added: boolean) => void;
  /** Buttons under the Config.h steps once the board is added. */
  footer: (boardId: string, again: () => void) => ReactNode;
}) {
  const api = useApi();
  const [draft, setDraft] = useState<Draft>(() => newDraft(models, last));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ boardId: string; folder: string } | null>(null);

  async function add(d: Draft) {
    setBusy(true); setError(null);
    const [err] = await api("/api/boards", "POST", {
      boardId: d.boardId.trim(), name: d.name.trim(), modelId: Number(d.modelId), mqttHost: d.mqttHost.trim(), mqttPort: Number(d.mqttPort),
      mqttUsername: d.mqttUsername.trim(), mqttPassword: d.mqttPassword,
      ...(clients ? { ownerId: d.ownerId ? Number(d.ownerId) : null } : {}),
    }, refresh);
    setBusy(false);
    if (err) { setError(err); return; }
    setCreated({ boardId: d.boardId.trim(), folder: folderOf(models, d.modelId) });
    onAdded?.(true);
  }

  const again = () => { setCreated(null); setError(null); setDraft(newDraft(models, last)); onAdded?.(false); };

  if (created) {
    return (
      <>
        <p className="mb-3 font-medium text-ok">Board added. Now flash it:</p>
        <InstallSteps boardId={created.boardId} folder={created.folder} />
        <div className="mt-5 flex flex-wrap gap-2">{footer(created.boardId, again)}</div>
      </>
    );
  }
  return (
    <BoardForm
      draft={draft} adding clients={clients} models={models} busy={busy} error={error} submitLabel="Add board"
      onChange={setDraft} onCancel={onCancel} onSubmit={add}
    />
  );
}

const openBoardLink = (id: string) => (
  <Link href={`/dashboard/${encodeURIComponent(id)}`} className="h-10 rounded-xl bg-brand px-5 text-sm leading-10 font-medium text-brand-ink hover:brightness-110">Open board</Link>
);
const anotherButton = (again: () => void) => (
  <button type="button" onClick={again} className="h-10 rounded-xl border border-line px-5 text-sm font-medium hover:bg-surface-2">Add another board</button>
);

/** "Add board" popup, opened from the + tile on /dashboard. */
export function AddBoardDialog({ last, clients, models, onClose }: {
  last?: Pick<BoardView, "mqttHost" | "mqttPort" | "mqttUsername">; clients?: Client[]; models: ModelOption[]; onClose: () => void;
}) {
  const [added, setAdded] = useState(false);
  return (
    <Modal title={added ? "Board added" : "Add board"} onClose={onClose}>
      {!added && <p className="mb-4 text-sm text-mute">Give a new ESP32 its own board ID and MQTT login.</p>}
      <AddBoardFlow
        last={last} clients={clients} models={models} refresh onCancel={onClose} onAdded={setAdded}
        footer={(id, again) => (
          <>
            {openBoardLink(id)}
            {anotherButton(again)}
            <button type="button" onClick={onClose} className="h-10 rounded-xl px-5 text-sm font-medium text-mute hover:bg-surface-2">Done</button>
          </>
        )}
      />
    </Modal>
  );
}

/** Card shown on /dashboard when the account has no board yet: a button that opens the form in place. */
export function AddBoardCard({ clients, models }: { clients?: Client[]; models: ModelOption[] }) {
  const [started, setStarted] = useState(false);
  return (
    <Card className="border-dashed">
      <CardHead title="Add your first board" icon={<BoardIcon />} />
      {!started ? (
        <div className="py-2">
          <p className="text-sm text-mute">
            No ESP32 board is connected yet. Add a board here: you get a board ID and the Config.h lines to flash, then it shows up on this page.
          </p>
          <button onClick={() => setStarted(true)} className="mt-4 h-11 rounded-xl bg-brand px-6 font-medium text-brand-ink hover:brightness-110">+ Add board</button>
        </div>
      ) : (
        // No refresh: the page would swap this card for the board list before the Config.h steps are read
        <AddBoardFlow
          clients={clients} models={models} refresh={false} onCancel={() => setStarted(false)}
          footer={(id, again) => <>{openBoardLink(id)}{anotherButton(again)}</>}
        />
      )}
    </Card>
  );
}

/* ---------------- edit / Config.h / delete ---------------- */

/** "Edit board" popup from the ⋮ menu. */
export function EditBoardDialog({ b, clients, models, onClose }: { b: ManagedBoard; clients?: Client[]; models: ModelOption[]; onClose: () => void }) {
  const api = useApi();
  const [d, setD] = useState<Draft>({
    boardId: b.boardId, name: b.name, modelId: b.modelId ? String(b.modelId) : "", mqttHost: b.mqttHost, mqttPort: String(b.mqttPort), mqttUsername: b.mqttUsername,
    mqttPassword: "", removePassword: false, ownerId: b.ownerId ? String(b.ownerId) : "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(x: Draft) {
    setBusy(true); setError(null);
    const [err] = await api(`/api/boards/${encodeURIComponent(b.boardId)}`, "PATCH", {
      name: x.name.trim(), modelId: Number(x.modelId), mqttHost: x.mqttHost.trim(), mqttPort: Number(x.mqttPort), mqttUsername: x.mqttUsername.trim(),
      mqttPassword: x.removePassword ? null : x.mqttPassword,
      ...(clients ? { ownerId: x.ownerId ? Number(x.ownerId) : null } : {}),
    });
    setBusy(false);
    if (err) setError(err);
    else onClose();
  }

  return (
    <Modal title={`Edit ${b.name}`} onClose={onClose} locked={busy}>
      <p className="mb-4 text-xs text-mute">
        Board ID <code className="font-mono text-ink">{b.boardId}</code> can&apos;t change, it is flashed into the ESP32.
        If you change the MQTT settings or the model here, change Config.h and re-flash too (each model has its own firmware folder).
      </p>
      <BoardForm
        draft={d} clients={clients} models={models} currentModelId={b.modelId} busy={busy} error={error} hasPassword={b.hasPassword} submitLabel="Save changes"
        onChange={setD} onCancel={onClose} onSubmit={save}
      />
    </Modal>
  );
}

/** "Config.h" popup from the ⋮ menu. */
export function ConfigDialog({ boardId, name, modelCode, onClose }: { boardId: string; name: string; modelCode: string | null; onClose: () => void }) {
  return (
    <Modal title={`Config.h · ${name}`} onClose={onClose}>
      <InstallSteps boardId={boardId} folder={firmwareFolder(modelCode ?? "m1")} />
    </Modal>
  );
}

/** "Delete board" confirm popup from the ⋮ menu. */
export function DeleteBoardDialog({ boardId, name, onClose }: { boardId: string; name: string; onClose: () => void }) {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true); setError(null);
    const [err] = await api(`/api/boards/${encodeURIComponent(boardId)}`, "DELETE");
    setBusy(false);
    if (err) setError(err);
    else onClose();
  }

  return (
    <AlertDialog
      open
      icon={busy ? "loading" : error ? "error" : "warning"}
      title={busy ? "Deleting…" : error ? "Delete failed" : "Delete this board?"}
      onDismiss={onClose}
      dismissable={!busy}
      actions={busy ? null : (
        <>
          <AlertButton onClick={onClose} autoFocus>Cancel</AlertButton>
          <AlertButton tone="danger" onClick={remove}>{error ? "Try again" : "Yes, delete"}</AlertButton>
        </>
      )}
    >
      {error ?? <><b className="text-ink">{name}</b> (<code className="font-mono">{boardId}</code>) is removed from the dashboard. The ESP32 keeps running, but nobody sees or controls it here any more.</>}
    </AlertDialog>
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
  draft: d, adding, clients, models, currentModelId, busy, error, submitLabel, hasPassword, onChange, onCancel, onSubmit,
}: {
  draft: Draft;
  adding?: boolean;
  clients?: Client[];
  models: ModelOption[];
  /** Edit: the board's model now (still offered if it was retired since). */
  currentModelId?: number | null;
  busy: boolean;
  error: string | null;
  submitLabel: string;
  hasPassword?: boolean;
  onChange: (d: Draft) => void;
  onCancel: () => void;
  onSubmit: (d: Draft) => void;
}) {
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...d, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
  const invalid = draftError(d, !!adding);
  const offered = models.filter((m) => m.active || m.id === currentModelId);
  const picked = models.find((m) => String(m.id) === d.modelId);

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
      <Field label="Board name">
        <input value={d.name} onChange={set("name")} maxLength={BOARD_NAME_MAX} placeholder="North field" className={inputCls} />
      </Field>
      <Field
        label="Board model (version)"
        className={adding ? "sm:col-span-2" : ""}
        hint={picked
          ? <>{picked.description ? `${picked.description} · ` : ""}firmware <code className="font-mono">{firmwareFolder(picked.code)}</code>{!picked.active && " · retired model"}</>
          : offered.length ? "Same as BOARD_MODEL in the firmware's Config.h." : "No board models yet. Ask the super admin to add one."}
      >
        <select value={d.modelId} onChange={set("modelId")} required className={inputCls}>
          <option value="" disabled>Pick a model…</option>
          {offered.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.code}){m.active ? "" : " · retired"}</option>)}
        </select>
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

function InstallSteps({ boardId, folder }: { boardId: string; folder: string }) {
  return (
    <ol className="list-decimal space-y-3 pl-5 text-sm">
      <li>Open <code className="font-mono">{folder}/src/config/Config.h</code> (the firmware for this board&apos;s model) and replace the <code className="font-mono">BOARD_ID</code> and <code className="font-mono">MQTT_*</code> lines with:
        <ConfigSnippet boardId={boardId} />
      </li>
      <li>Upload the firmware to this ESP32. When it connects, it shows as <b>Online</b> on the boards page.</li>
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
