import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db } from "./db";
import { open, seal } from "./secret-box";
import { boardFieldsError, boardIdError, topicBase } from "./board-rules.mjs";
import { UserError, isStaff } from "./users";
import { checkModel } from "./board-models";
import { firmwareFolder } from "./model-rules.mjs";
import type { BoardView, Role } from "./types";

type Row = RowDataPacket & {
  id: number;
  board_id: string;
  name: string;
  mqtt_host: string;
  mqtt_port: number;
  mqtt_username: string;
  mqtt_password_enc: string | null;
  owner_id: number | null;
  owner_name: string | null;
  model_id: number | null;
  model_code: string | null;
  model_name: string | null;
  created_at: string;
};

/** Everything needed to connect to a board's broker (server side only). */
export type BoardConn = BoardView & { mqttPassword: string | undefined };

const toView = (r: Row): BoardView => ({
  id: r.id,
  boardId: r.board_id,
  name: r.name,
  mqttHost: r.mqtt_host,
  mqttPort: r.mqtt_port,
  mqttUsername: r.mqtt_username,
  hasPassword: r.mqtt_password_enc !== null,
  createdAt: r.created_at,
  ownerId: r.owner_id,
  ownerName: r.owner_name,
  modelId: r.model_id,
  modelCode: r.model_code,
  modelName: r.model_name,
});

function toConn(r: Row): BoardConn {
  let mqttPassword: string | undefined;
  if (r.mqtt_password_enc !== null) {
    try {
      mqttPassword = open(r.mqtt_password_enc);
    } catch {
      console.error(`[boards] ${r.board_id}: saved MQTT password can't be decrypted (ENCRYPTION_KEY changed?). Enter it again on the Boards page.`);
    }
  }
  return { ...toView(r), mqttPassword };
}

const SELECT = `SELECT b.*, u.username AS owner_name, m.code AS model_code, m.name AS model_name
  FROM boards b LEFT JOIN users u ON u.id = b.owner_id LEFT JOIN board_models m ON m.id = b.model_id`;

/** Who is asking: staff (super admin, sub-admin) see every board, a client only their own. */
export type Viewer = { uid: number; role: Role };

const scope = (v?: Viewer): [string, unknown[]] =>
  !v || isStaff(v.role) ? ["", []] : ["WHERE b.owner_id = ?", [v.uid]];

/** Without a viewer: every board (server use, e.g. the recorder). */
export async function listBoards(viewer?: Viewer): Promise<BoardView[]> {
  const [where, args] = scope(viewer);
  const [rows] = await db().query<Row[]>(`${SELECT} ${where} ORDER BY b.name, b.board_id`, args);
  return rows.map(toView);
}

export async function listBoardConns(viewer?: Viewer): Promise<BoardConn[]> {
  const [where, args] = scope(viewer);
  const [rows] = await db().query<Row[]>(`${SELECT} ${where} ORDER BY b.name, b.board_id`, args);
  return rows.map(toConn);
}

/** May this viewer open / change this board? */
export const canAccessBoard = (v: Viewer, b: Pick<BoardView, "ownerId">) => isStaff(v.role) || b.ownerId === v.uid;

export async function getBoardConn(boardId: string): Promise<BoardConn | null> {
  const [rows] = await db().query<Row[]>(`${SELECT} WHERE b.board_id = ?`, [boardId]);
  return rows[0] ? toConn(rows[0]) : null;
}

async function viewById(id: number): Promise<BoardView> {
  const [rows] = await db().query<Row[]>(`${SELECT} WHERE b.id = ?`, [id]);
  return toView(rows[0]);
}

/** Checks an owner chosen by staff: must be an existing client (null = no owner). */
async function checkOwner(ownerId: unknown): Promise<number | null> {
  if (ownerId === null || ownerId === undefined || ownerId === "") return null;
  const id = Number(ownerId);
  const [rows] = await db().query<(RowDataPacket & { role: Role })[]>("SELECT role FROM users WHERE id = ?", [id]);
  if (!Number.isInteger(id) || !rows[0]) throw new UserError("That client doesn't exist.");
  if (rows[0].role !== "client") throw new UserError("A board can only be given to a client.");
  return id;
}

export type BoardInput = {
  boardId?: string;      // only when adding
  name: string;
  mqttHost: string;
  mqttPort: number;
  mqttUsername: string;
  /** undefined or "" = keep the saved one (edit) / no password (add). null = remove the saved password. */
  mqttPassword?: string | null;
  /** Staff only: the client who owns it (null = nobody, undefined = keep). */
  ownerId?: number | null;
  /** board_models.id. Required when adding; undefined = keep (edit). */
  modelId?: number;
};

function clean(b: BoardInput) {
  const out = {
    name: String(b.name ?? "").trim(),
    host: String(b.mqttHost ?? "").trim(),
    port: Number(b.mqttPort),
    username: String(b.mqttUsername ?? "").trim(),
    password: typeof b.mqttPassword === "string" ? b.mqttPassword : undefined,
  };
  const err = boardFieldsError(out);
  if (err) throw new UserError(err);
  return out;
}

/** A client always owns what they add; staff choose the owner (input.ownerId). */
export async function createBoard(input: BoardInput, by: Viewer): Promise<BoardView> {
  const boardId = String(input.boardId ?? "").trim();
  const idErr = boardIdError(boardId);
  if (idErr) throw new UserError(idErr);
  const f = clean(input);
  const owner = isStaff(by.role) ? await checkOwner(input.ownerId) : by.uid;
  const model = await checkModel(input.modelId);
  try {
    const [res] = await db().query<ResultSetHeader>(
      "INSERT INTO boards (board_id, name, model_id, owner_id, mqtt_host, mqtt_port, mqtt_username, mqtt_password_enc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [boardId, f.name, model, owner, f.host, f.port, f.username, f.password ? seal(f.password) : null],
    );
    return await viewById(res.insertId);
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") throw new UserError(`Board ID "${boardId}" is already added.`, 409);
    throw e;
  }
}

/** The board, if this viewer may change it (404 otherwise: a client can't tell others' boards exist). */
async function accessible(boardId: string, by: Viewer): Promise<BoardConn> {
  const b = await getBoardConn(boardId);
  if (!b || !canAccessBoard(by, b)) throw new UserError("Board not found.", 404);
  return b;
}

/** Board ID can't change (it is flashed into the board). Only staff can change the owner. */
export async function updateBoard(boardId: string, input: BoardInput, by: Viewer): Promise<BoardView> {
  const b = await accessible(boardId, by);
  const f = clean(input);
  const sets = ["name = ?", "mqtt_host = ?", "mqtt_port = ?", "mqtt_username = ?"];
  const args: unknown[] = [f.name, f.host, f.port, f.username];
  if (input.mqttPassword === null) sets.push("mqtt_password_enc = NULL");
  else if (f.password) { sets.push("mqtt_password_enc = ?"); args.push(seal(f.password)); }
  if (input.modelId !== undefined) { sets.push("model_id = ?"); args.push(await checkModel(input.modelId, b.modelId)); }
  if (isStaff(by.role) && input.ownerId !== undefined) { sets.push("owner_id = ?"); args.push(await checkOwner(input.ownerId)); }

  await db().query(`UPDATE boards SET ${sets.join(", ")} WHERE id = ?`, [...args, b.id]);
  return viewById(b.id);
}

export async function deleteBoard(boardId: string, by: Viewer): Promise<BoardView> {
  const b = await accessible(boardId, by);
  await db().query("DELETE FROM boards WHERE id = ?", [b.id]);
  return b;
}

/** Clients, for the "Owner" picker of staff. */
export async function listClients(): Promise<{ id: number; username: string; fullName: string }[]> {
  const [rows] = await db().query<(RowDataPacket & { id: number; username: string; full_name: string })[]>(
    "SELECT id, username, full_name FROM users WHERE role = 'client' ORDER BY username",
  );
  return rows.map((r) => ({ id: r.id, username: r.username, fullName: r.full_name }));
}

const cstr = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/** Firmware folder for this board's model ("AJ-Farm-Pilot-M1"). */
export const boardFolder = (b: Pick<BoardView, "modelCode">) => firmwareFolder(b.modelCode ?? "m1");

/** The lines to paste into <model firmware folder>/src/config/Config.h before flashing this board. */
export function configHSnippet(b: BoardConn): string {
  return [
    `// ---- ${b.name} · model ${b.modelName ?? "M1"} → ${boardFolder(b)}/src/config/Config.h ----`,
    `#define BOARD_ID               ${cstr(b.boardId)}`,
    ``,
    `#define MQTT_BROKER            ${cstr(b.mqttHost)}`,
    `#define MQTT_PORT              ${b.mqttPort}`,
    `#define MQTT_USERNAME          ${cstr(b.mqttUsername)}`,
    `#define MQTT_PASSWORD          ${cstr(b.mqttPassword ?? "")}`,
    ``,
    `// Topics: ${topicBase(b.boardId)}/...`,
  ].join("\n");
}
