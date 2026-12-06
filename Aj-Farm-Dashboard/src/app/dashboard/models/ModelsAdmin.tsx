"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { BoardModel } from "@/lib/types";
import { MODEL_DESC_MAX, MODEL_NAME_MAX, firmwareFolder, modelCodeError, modelFieldsError } from "@/lib/model-rules.mjs";
import { Banner, Card, CardHead, IconChip, Pill, Switch } from "../ui";
import { AlertButton, AlertDialog } from "../Alert";

const inputCls = "h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25";

type Draft = { code: string; name: string; description: string };

/** Calls a /api/board-models endpoint; returns an error message or null, and reloads the list. */
function useApi() {
  const router = useRouter();
  return async (url: string, method: string, body?: object): Promise<string | null> => {
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401) { router.push("/login?next=/dashboard/models"); return "Signed out."; }
      if (!res.ok) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        return error || `Request failed (${res.status})`;
      }
      router.refresh();
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };
}

/** Super admin: add, rename, retire and delete board models. Everyone else only picks one on the board form. */
export function ModelsAdmin({ models }: { models: BoardModel[] | null }) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [deleting, setDeleting] = useState<BoardModel | null>(null);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-3 py-5 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">Board models</h1>
          <p className="text-sm text-mute">
            Hardware versions of the board. Whoever adds or edits a board picks one. The code must match
            {" "}<code className="font-mono">BOARD_MODEL</code> in the firmware&apos;s Config.h.
          </p>
        </div>
        {models && editing !== "new" && (
          <button onClick={() => setEditing("new")} className="h-11 rounded-xl bg-brand px-5 font-medium text-brand-ink hover:brightness-110">+ Add model</button>
        )}
      </div>

      {!models && <Banner tone="bad">Can&apos;t reach the database. Run <code className="font-mono">npm run migrate</code> and check the <code className="font-mono">DB_*</code> settings.</Banner>}

      {editing === "new" && (
        <Card>
          <CardHead title="New board model" icon={<IconChip />} />
          <ModelForm adding onDone={() => setEditing(null)} />
        </Card>
      )}

      {models && (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {models.map((m) => (
            <li key={m.id}>
              <Card className="h-full">
                {editing === m.id ? (
                  <>
                    <CardHead title={`Edit ${m.name}`} icon={<IconChip />} />
                    <ModelForm model={m} onDone={() => setEditing(null)} />
                  </>
                ) : (
                  <ModelCard m={m} onEdit={() => setEditing(m.id)} onDelete={() => setDeleting(m)} />
                )}
              </Card>
            </li>
          ))}
          {!models.length && <li className="text-sm text-mute">No board models yet. Add M1 first.</li>}
        </ul>
      )}

      {deleting && <DeleteModelDialog m={deleting} onClose={() => setDeleting(null)} />}
    </main>
  );
}

function ModelCard({ m, onEdit, onDelete }: { m: BoardModel; onEdit: () => void; onDelete: () => void }) {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function setActive(active: boolean) {
    setBusy(true); setError(null);
    const err = await api(`/api/board-models/${m.id}`, "PATCH", { name: m.name, description: m.description, active });
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand/12 text-lg font-bold text-brand">{m.name.slice(0, 3)}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {m.name}
            <Pill tone={m.active ? "ok" : "idle"}>{m.active ? "Active" : "Retired"}</Pill>
          </p>
          <p className="text-xs text-mute">
            code <code className="font-mono text-ink">{m.code}</code> · firmware <code className="font-mono text-ink">{firmwareFolder(m.code)}</code>
          </p>
        </div>
        <Switch checked={m.active} disabled={busy} label={m.active ? `Retire ${m.name}` : `Make ${m.name} active`} onChange={setActive} />
      </div>
      {m.description && <p className="mt-3 text-sm">{m.description}</p>}
      <p className="mt-3 text-sm text-mute">
        {m.boards ? `${m.boards} board${m.boards === 1 ? "" : "s"} use${m.boards === 1 ? "s" : ""} it` : "No board uses it yet"}
        {!m.active && " · not offered for new boards"}
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      <div className="mt-auto flex gap-2 pt-4">
        <button onClick={onEdit} className="h-9 rounded-lg border border-line px-4 text-sm font-medium hover:bg-surface-2">Edit</button>
        <button
          onClick={onDelete}
          disabled={m.boards > 0}
          title={m.boards ? "In use: move its boards to another model first, or retire it" : undefined}
          className="h-9 rounded-lg px-4 text-sm font-medium text-bad hover:bg-bad/10 disabled:opacity-40 disabled:hover:bg-transparent"
        >
          Delete
        </button>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs text-mute">
      {label}
      {children}
      {hint && <span>{hint}</span>}
    </label>
  );
}

function ModelForm({ model, adding, onDone }: { model?: BoardModel; adding?: boolean; onDone: () => void }) {
  const api = useApi();
  const [d, setD] = useState<Draft>({ code: model?.code ?? "", name: model?.name ?? "", description: model?.description ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const code = d.code.trim().toLowerCase();
  const invalid = (adding ? modelCodeError(code) : null) ?? modelFieldsError({ name: d.name.trim(), description: d.description.trim() });
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const v = e.target.value;
    // Typing the code fills the name ("m2" -> "M2") until the name is changed by hand
    setD((p) => k === "code" && (!p.name || p.name === p.code.trim().toUpperCase()) ? { ...p, code: v, name: v.trim().toUpperCase() } : { ...p, [k]: v });
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (invalid) return;
    setBusy(true); setError(null);
    const body = { name: d.name.trim(), description: d.description.trim() };
    const err = adding
      ? await api("/api/board-models", "POST", { ...body, code })
      : await api(`/api/board-models/${model!.id}`, "PATCH", { ...body, active: model!.active });
    setBusy(false);
    if (err) setError(err);
    else onDone();
  }

  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {adding ? (
        <Field label="Code (BOARD_MODEL in Config.h)" hint={<>Firmware folder: <code className="font-mono">{firmwareFolder(code || "…")}</code>. Can&apos;t change later.</>}>
          <input value={d.code} onChange={set("code")} maxLength={16} placeholder="m2" autoComplete="off" spellCheck={false} className={`${inputCls} font-mono`} />
        </Field>
      ) : (
        <Field label="Code" hint="Can't change: boards report it and the firmware folder is named after it.">
          <input value={model!.code} disabled className={`${inputCls} font-mono opacity-60`} />
        </Field>
      )}
      <Field label="Name">
        <input value={d.name} onChange={set("name")} maxLength={MODEL_NAME_MAX} placeholder="M2" className={inputCls} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Description (optional)" hint="What is different about this model: outputs, sensors, chip…">
          <textarea
            value={d.description} onChange={set("description")} maxLength={MODEL_DESC_MAX} rows={2}
            placeholder="ESP32-S3 · 8 relays · flow meter"
            className="w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25"
          />
        </Field>
      </div>
      <div className="sm:col-span-2">
        {invalid && (d.code || d.name) && <p className="mb-2 text-sm text-bad">{invalid}</p>}
        {error && <p role="alert" className="mb-2 text-sm text-bad">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={busy || !!invalid} className="h-11 rounded-xl bg-brand px-6 font-medium text-brand-ink hover:brightness-110 disabled:opacity-40">
            {busy ? "Saving…" : adding ? "Add model" : "Save changes"}
          </button>
          <button type="button" onClick={onDone} disabled={busy} className="h-11 rounded-xl border border-line px-5 font-medium hover:bg-surface-2 disabled:opacity-40">Cancel</button>
        </div>
      </div>
    </form>
  );
}

function DeleteModelDialog({ m, onClose }: { m: BoardModel; onClose: () => void }) {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true); setError(null);
    const err = await api(`/api/board-models/${m.id}`, "DELETE");
    setBusy(false);
    if (err) setError(err);
    else onClose();
  }

  return (
    <AlertDialog
      open
      icon={busy ? "loading" : error ? "error" : "warning"}
      title={busy ? "Deleting…" : error ? "Delete failed" : `Delete model ${m.name}?`}
      onDismiss={onClose}
      dismissable={!busy}
      actions={busy ? null : (
        <>
          <AlertButton onClick={onClose} autoFocus>Cancel</AlertButton>
          <AlertButton tone="danger" onClick={remove}>{error ? "Try again" : "Yes, delete"}</AlertButton>
        </>
      )}
    >
      {error ?? <>Model <b className="text-ink">{m.name}</b> (<code className="font-mono">{m.code}</code>) is removed. No board uses it.</>}
    </AlertDialog>
  );
}
