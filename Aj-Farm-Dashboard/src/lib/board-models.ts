import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db } from "./db";
import { modelCodeError, modelFieldsError } from "./model-rules.mjs";
import { UserError } from "./users";
import type { BoardModel } from "./types";

type Row = RowDataPacket & {
  id: number; code: string; name: string; description: string; active: number; created_at: string; boards: number;
};

const toView = (r: Row): BoardModel => ({
  id: r.id, code: r.code, name: r.name, description: r.description, active: !!r.active, createdAt: r.created_at, boards: Number(r.boards),
});

const SELECT = `SELECT m.*, (SELECT COUNT(*) FROM boards b WHERE b.model_id = m.id) AS boards FROM board_models m`;

/** Every model (active first, then by code). */
export async function listModels(): Promise<BoardModel[]> {
  const [rows] = await db().query<Row[]>(`${SELECT} ORDER BY m.active DESC, m.code`);
  return rows.map(toView);
}

async function byId(id: number): Promise<BoardModel | null> {
  const [rows] = await db().query<Row[]>(`${SELECT} WHERE m.id = ?`, [id]);
  return rows[0] ? toView(rows[0]) : null;
}

/**
 * A model a board may be set to. A new board needs an active model; an existing board may keep
 * the retired model it already has (currentId).
 */
export async function checkModel(modelId: unknown, currentId?: number | null): Promise<number> {
  const id = Number(modelId);
  if (!Number.isInteger(id) || id < 1) throw new UserError("Pick the board model (M1, M2…).");
  const m = await byId(id);
  if (!m) throw new UserError("That board model doesn't exist.");
  if (!m.active && id !== currentId) throw new UserError(`Model ${m.name} is retired. Pick another model.`);
  return id;
}

export type ModelInput = { code?: string; name: string; description?: string; active?: boolean };

function clean(m: ModelInput) {
  const out = { name: String(m.name ?? "").trim(), description: String(m.description ?? "").trim() };
  const err = modelFieldsError(out);
  if (err) throw new UserError(err);
  return out;
}

export async function createModel(input: ModelInput): Promise<BoardModel> {
  const code = String(input.code ?? "").trim().toLowerCase();
  const codeErr = modelCodeError(code);
  if (codeErr) throw new UserError(codeErr);
  const f = clean(input);
  try {
    const [res] = await db().query<ResultSetHeader>(
      "INSERT INTO board_models (code, name, description, active) VALUES (?, ?, ?, ?)",
      [code, f.name, f.description, input.active === false ? 0 : 1],
    );
    return (await byId(res.insertId))!;
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") throw new UserError(`Model code "${code}" already exists.`, 409);
    throw e;
  }
}

/** The code can't change: boards report it and the firmware folder is named after it. */
export async function updateModel(id: number, input: ModelInput): Promise<BoardModel> {
  const m = await byId(id);
  if (!m) throw new UserError("Board model not found.", 404);
  const f = clean(input);
  const active = input.active === undefined ? m.active : !!input.active;
  await db().query("UPDATE board_models SET name = ?, description = ?, active = ? WHERE id = ?", [f.name, f.description, active ? 1 : 0, id]);
  return (await byId(id))!;
}

export async function deleteModel(id: number): Promise<BoardModel> {
  const m = await byId(id);
  if (!m) throw new UserError("Board model not found.", 404);
  if (m.boards) throw new UserError(`${m.boards} board${m.boards === 1 ? " uses" : "s use"} ${m.name}. Move ${m.boards === 1 ? "it" : "them"} to another model first, or retire ${m.name} instead.`, 409);
  await db().query("DELETE FROM board_models WHERE id = ?", [id]);
  return m;
}
