import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db } from "./db";
import { farmStamp } from "./farm-time";
import { CONTACT_MESSAGE_MAX as MESSAGE_MAX, FULL_NAME_MAX, emailError, mobileError, normalizeEmail, normalizeMobile } from "./user-rules.mjs";
import type { ContactPage, ContactStatus } from "./types";

export const CONTACT_STATUSES: ContactStatus[] = ["new", "contacted", "closed"];

export type ContactInput = { fullName: string; mobile: string; email: string; message: string };
export type ContactMeta = { visitor: string | null; ip: string | null; source: string; userAgent: string | null };

/** Checks the form. Returns the cleaned values, or the first error. */
export function checkContact(input: ContactInput): { error: string } | { value: ContactInput } {
  const fullName = input.fullName.trim();
  const mobile = normalizeMobile(input.mobile);
  const email = normalizeEmail(input.email);
  const message = input.message.trim();
  if (!fullName) return { error: "Enter your name." };
  if (fullName.length > FULL_NAME_MAX) return { error: `Name must be at most ${FULL_NAME_MAX} characters.` };
  const err = mobileError(mobile) ?? emailError(email);
  if (err) return { error: err };
  if (message.length > MESSAGE_MAX) return { error: `Message must be at most ${MESSAGE_MAX} characters.` };
  return { value: { fullName, mobile, email, message } };
}

/** Saves a request (values already checked with checkContact). */
export async function saveContact(v: ContactInput, meta: ContactMeta): Promise<void> {
  await db().query(
    `INSERT INTO contact_requests (at, full_name, mobile, email, message, visitor_id, ip, source, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [farmStamp(), v.fullName, v.mobile, v.email, v.message || null, meta.visitor, meta.ip, meta.source.slice(0, 100), meta.userAgent?.slice(0, 400) ?? null],
  );
}

type Row = RowDataPacket & {
  id: number; at: string; full_name: string; mobile: string; email: string; message: string | null; source: string;
  ip: string | null; status: ContactStatus; updated_at: string | null; uid: number | null; uname: string | null;
};

/** Newest first, with the account that person has (if any). status = only that status. */
export async function listContacts(page: number, size: number, status?: ContactStatus | null): Promise<ContactPage> {
  const only = status && CONTACT_STATUSES.includes(status) ? status : null;
  const match = "(u.email = c.email OR u.mobile = c.mobile OR (c.visitor_id IS NOT NULL AND u.signup_visitor = c.visitor_id))";
  const [[rows], [counts]] = await Promise.all([
    db().query<Row[]>(
      `SELECT c.id, c.at, c.full_name, c.mobile, c.email, c.message, c.source, c.ip, c.status, c.updated_at,
              (SELECT u.id FROM users u WHERE ${match} ORDER BY u.id LIMIT 1) AS uid,
              (SELECT u.username FROM users u WHERE ${match} ORDER BY u.id LIMIT 1) AS uname
         FROM contact_requests c ${only ? "WHERE c.status = ?" : ""}
        ORDER BY c.id DESC LIMIT ? OFFSET ?`,
      [...(only ? [only] : []), size, (page - 1) * size],
    ),
    db().query<(RowDataPacket & { status: ContactStatus; n: number })[]>("SELECT status, COUNT(*) AS n FROM contact_requests GROUP BY status"),
  ]);
  const by = Object.fromEntries(counts.map((r) => [r.status, Number(r.n)])) as Partial<Record<ContactStatus, number>>;
  const all = (by.new ?? 0) + (by.contacted ?? 0) + (by.closed ?? 0);
  return {
    items: rows.map((r) => ({
      id: Number(r.id), at: r.at, fullName: r.full_name, mobile: r.mobile, email: r.email, message: r.message,
      source: r.source, ip: r.ip, status: r.status, updatedAt: r.updated_at,
      user: r.uid ? { id: Number(r.uid), username: r.uname ?? "" } : null,
    })),
    total: only ? (by[only] ?? 0) : all,
    page,
    size,
    counts: { all, new: by.new ?? 0, contacted: by.contacted ?? 0, closed: by.closed ?? 0 },
  };
}

/** Super admin marks a request contacted / closed / new. False when it doesn't exist. */
export async function setContactStatus(id: number, status: ContactStatus): Promise<boolean> {
  if (!CONTACT_STATUSES.includes(status) || !Number.isInteger(id) || id < 1) return false;
  const [res] = await db().query<ResultSetHeader>(
    "UPDATE contact_requests SET status = ?, updated_at = ? WHERE id = ?",
    [status, farmStamp(), id],
  );
  return res.affectedRows > 0;
}
