import "server-only";
import type { RowDataPacket } from "mysql2";
import { db } from "./db";
import { farmStamp } from "./farm-time";
import type { ActivityCategory, ActivityItem, ActivityLevel, ActivityPage, ActivitySource, Paged } from "./types";

export type ActivityEntry = {
  boardId?: string | null;
  source: ActivitySource;
  category: ActivityCategory;
  type: string;
  level?: ActivityLevel;
  channelId?: number | null;
  /** Who did it (user actions). */
  user?: { uid: number | null; user: string } | null;
  message: string;
  details?: unknown;
  /** Farm stamp; default now. */
  at?: string;
};

/** Writes one line to activity_log. Never throws: history must not break the farm controls. */
export async function logActivity(e: ActivityEntry): Promise<void> {
  try {
    await db().query(
      `INSERT INTO activity_log (at, board_id, source, category, type, level, channel_id, user_id, username, message, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        e.at ?? farmStamp(),
        e.boardId ?? null,
        e.source,
        e.category,
        e.type.slice(0, 32),
        e.level ?? "info",
        e.channelId ?? null,
        e.user?.uid ?? null,
        e.user?.user.slice(0, 32) ?? null,
        e.message.slice(0, 255),
        e.details === undefined ? null : JSON.stringify(e.details),
      ],
    );
  } catch (err) {
    console.error("[activity] not saved:", (err as Error).message, "-", e.message);
  }
}

/** A user did something (session from getSession / getMasterSession). */
export function logUser(
  session: { uid: number; user: string },
  boardId: string | null,
  category: ActivityCategory,
  type: string,
  message: string,
  extra: { channelId?: number; details?: unknown; level?: ActivityLevel } = {},
): Promise<void> {
  return logActivity({ boardId, source: "user", category, type, message, user: session, ...extra });
}

export const CATEGORIES: ActivityCategory[] = ["output", "power", "water", "board", "network", "settings", "admin", "auth"];
const SOURCES: ActivitySource[] = ["board", "user", "system"];

export type ActivityQuery = {
  /** One board; "*" = every board and the system events (master only). */
  boardId: string;
  category?: string | null;
  source?: string | null;
  /** Only items with id below this (paging). */
  before?: number | null;
  /** Farm date "YYYY-MM-DD": only that day. */
  day?: string | null;
  q?: string | null;
  limit?: number;
  /** Only what this user did. */
  userId?: number;
  /** Only these boards (with boardId "*"). */
  boardIds?: string[];
};

type Row = RowDataPacket & {
  id: number; at: string; board_id: string | null; source: ActivitySource; category: ActivityCategory;
  type: string; level: ActivityLevel; channel_id: number | null; username: string | null; message: string;
};

/** Newest first. Unknown filter values are ignored. */
/** WHERE clause for the filters (not `before`); null = matches nothing. */
function whereOf(f: ActivityQuery): [string[], unknown[]] | null {
  const where: string[] = [];
  const args: unknown[] = [];
  if (f.boardId !== "*") { where.push("board_id = ?"); args.push(f.boardId); }
  if (f.userId) { where.push("user_id = ?"); args.push(f.userId); }
  if (f.boardIds) {
    if (!f.boardIds.length) return null;
    where.push(`board_id IN (${f.boardIds.map(() => "?").join(", ")})`);
    args.push(...f.boardIds);
  }
  if (f.category && (CATEGORIES as string[]).includes(f.category)) { where.push("category = ?"); args.push(f.category); }
  if (f.source && (SOURCES as string[]).includes(f.source)) { where.push("source = ?"); args.push(f.source); }
  if (f.day && /^\d{4}-\d{2}-\d{2}$/.test(f.day)) {
    where.push("at >= ? AND at < ? + INTERVAL 1 DAY");
    args.push(`${f.day} 00:00:00`, `${f.day} 00:00:00`);
  }
  if (f.q?.trim()) {
    where.push("(message LIKE ? OR username LIKE ?)");
    const like = `%${f.q.trim().slice(0, 60).replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    args.push(like, like);
  }
  return [where, args];
}

const COLUMNS = "id, at, board_id, source, category, type, level, channel_id, username, message";
const toItem = (r: Row): ActivityItem => ({
  id: Number(r.id), at: r.at, boardId: r.board_id, source: r.source, category: r.category, type: r.type,
  level: r.level, channelId: r.channel_id, username: r.username, message: r.message,
});

export async function listActivity(f: ActivityQuery): Promise<ActivityPage> {
  const limit = Math.min(200, Math.max(1, f.limit ?? 50));
  const w = whereOf(f);
  if (!w) return { items: [], next: null };
  const [where, args] = w;
  if (f.before && Number.isInteger(f.before) && f.before > 0) { where.push("id < ?"); args.push(f.before); }
  const [rows] = await db().query<Row[]>(
    `SELECT ${COLUMNS}
       FROM activity_log ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY id DESC LIMIT ${limit + 1}`,
    args,
  );
  const items = rows.slice(0, limit).map(toItem);
  return { items, next: rows.length > limit ? items[items.length - 1].id : null };
}

/** Newest first, by page number with a total (the All activity table). size 1..100. */
export async function pageActivity(f: ActivityQuery, page: number, size: number): Promise<Paged<ActivityItem>> {
  size = Math.min(100, Math.max(1, Math.floor(size) || 20));
  page = Math.max(1, Math.floor(page) || 1);
  const w = whereOf(f);
  if (!w) return { items: [], total: 0, page: 1, size };
  const [where, args] = w;
  const clause = where.length ? "WHERE " + where.join(" AND ") : "";
  const [[count]] = await db().query<(RowDataPacket & { n: number })[]>(`SELECT COUNT(*) AS n FROM activity_log ${clause}`, args);
  const total = Number(count?.n ?? 0);
  page = Math.min(page, Math.max(1, Math.ceil(total / size)));
  const [rows] = await db().query<Row[]>(
    `SELECT ${COLUMNS} FROM activity_log ${clause} ORDER BY id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`,
    args,
  );
  return { items: rows.map(toItem), total, page, size };
}

/** Reads the filters of GET .../activity?category=&source=&before=&day=&q= */
export function activityQueryFromUrl(url: string, boardId: string): ActivityQuery {
  const p = new URL(url).searchParams;
  const before = Number(p.get("before"));
  return {
    boardId,
    category: p.get("category"),
    source: p.get("source"),
    before: Number.isInteger(before) && before > 0 ? before : null,
    day: p.get("day"),
    q: p.get("q"),
    limit: Number(p.get("limit")) || 50,
  };
}
