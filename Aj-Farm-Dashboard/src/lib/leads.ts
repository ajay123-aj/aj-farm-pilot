import "server-only";
import type { RowDataPacket } from "mysql2";
import { db } from "./db";
import { listContacts } from "./contacts";
import { farmStamp, wallMs, wallNow, wallStamp } from "./farm-time";
import type { LeadSignup, LeadVisit, LeadsRange, LeadsReport, Paged } from "./types";

/** Cookie that recognises a returning visitor (random id, no personal data). */
export const VISITOR_COOKIE = "ajf_vid";
/** The same visitor on the same page within this time is one visit. */
const SAME_VISIT_MIN = 30;

const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|headless|lighthouse|monitor/i;

export function parseAgent(ua: string): { device: string; browser: string; os: string } {
  const device = /iPad|Tablet/i.test(ua) ? "Tablet" : /Mobi|Android|iPhone/i.test(ua) ? "Mobile" : "Desktop";
  const browser =
    /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" :
    /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Other";
  const os =
    /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS" :
    /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Other";
  return { device, browser, os };
}

/** The address the request came from (first X-Forwarded-For hop when behind a proxy). */
export function clientIp(h: Headers): string | null {
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (fwd || h.get("x-real-ip") || null)?.slice(0, 45) ?? null;
}

/** "Direct", "google.com", or utm_source. */
export function sourceOf(referrer: string | null, utmSource: string | null, ownHost: string | null): string {
  if (utmSource?.trim()) return utmSource.trim().slice(0, 100);
  if (!referrer) return "Direct";
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    return !host || host === ownHost?.replace(/^www\./, "").split(":")[0] ? "Direct" : host.slice(0, 100);
  } catch {
    return "Direct";
  }
}

export type Visit = {
  visitorId: string; path: string; ip: string | null; userAgent: string; referrer: string | null;
  source: string; campaign: string | null; language: string | null; screen: string | null; userId: number | null;
};

/** Saves a visit. Returns false when skipped (bot, or the same visit again). */
export async function recordVisit(v: Visit): Promise<boolean> {
  if (!v.userAgent || BOT_RE.test(v.userAgent)) return false;
  const now = farmStamp();
  const since = wallStamp(wallMs(now) - SAME_VISIT_MIN * 60_000);
  const [dupe] = await db().query<RowDataPacket[]>(
    "SELECT id FROM site_visits WHERE visitor_id = ? AND path = ? AND at >= ? LIMIT 1",
    [v.visitorId, v.path, since],
  );
  if (dupe.length) return false;
  const a = parseAgent(v.userAgent);
  await db().query(
    `INSERT INTO site_visits (at, visitor_id, path, ip, user_agent, device, browser, os, referrer, source, utm_campaign, language, screen, user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      now, v.visitorId, v.path.slice(0, 255), v.ip, v.userAgent.slice(0, 400), a.device, a.browser, a.os,
      v.referrer?.slice(0, 255) ?? null, v.source, v.campaign?.slice(0, 100) ?? null,
      v.language?.slice(0, 16) ?? null, v.screen?.slice(0, 16) ?? null, v.userId,
    ],
  );
  return true;
}

/** Links this browser's earlier visits to the new account. */
export async function linkVisitor(visitorId: string | null, userId: number): Promise<void> {
  if (!visitorId) return;
  await db().query("UPDATE site_visits SET user_id = ? WHERE visitor_id = ? AND user_id IS NULL", [userId, visitorId]);
}

/** First visit of this browser (before the account exists), for the sign-up record. */
export async function firstVisit(visitorId: string | null): Promise<{ source: string; referrer: string | null } | null> {
  if (!visitorId) return null;
  const [rows] = await db().query<(RowDataPacket & { source: string; referrer: string | null })[]>(
    "SELECT source, referrer FROM site_visits WHERE visitor_id = ? ORDER BY id LIMIT 1",
    [visitorId],
  );
  return rows[0] ?? null;
}

export const LEADS_RANGES: LeadsRange[] = ["7d", "30d", "90d"];

/** Rows per table page: default and the largest allowed. */
export const PAGE_SIZE = 20;
export const PAGE_SIZE_MAX = 100;

/** Clamps ?page= / ?size= from a request. */
export function pageArgs(page: unknown, size: unknown): { page: number; size: number } {
  const p = Math.floor(Number(page));
  const n = Math.floor(Number(size));
  return { page: p >= 1 ? p : 1, size: n >= 1 ? Math.min(n, PAGE_SIZE_MAX) : PAGE_SIZE };
}

/** Every recorded main-page visit, newest first. */
export async function listVisits(page: number, size: number): Promise<Paged<LeadVisit>> {
  type R = RowDataPacket & Omit<LeadVisit, "user"> & { uid: number | null; uname: string | null };
  const [[rows], [[c]]] = await Promise.all([
    db().query<R[]>(
      `SELECT v.id, v.at, v.source, v.device, v.browser, v.os, v.ip, v.path, v.referrer, u.id AS uid, u.username AS uname
         FROM site_visits v LEFT JOIN users u ON u.id = v.user_id
        ORDER BY v.id DESC LIMIT ? OFFSET ?`,
      [size, (page - 1) * size],
    ),
    db().query<(RowDataPacket & { n: number })[]>("SELECT COUNT(*) AS n FROM site_visits"),
  ]);
  return {
    items: rows.map((r) => ({
      id: Number(r.id), at: r.at, source: r.source, device: r.device, browser: r.browser, os: r.os, ip: r.ip, path: r.path,
      referrer: r.referrer, user: r.uid ? { id: Number(r.uid), username: r.uname ?? "" } : null,
    })),
    total: Number(c?.n ?? 0), page, size,
  };
}

/** Every public sign-up (clients not added by an admin), newest first. */
export async function listSignups(page: number, size: number): Promise<Paged<LeadSignup>> {
  type R = RowDataPacket & { id: number; username: string; full_name: string; email: string | null; mobile: string; created_at: string;
    signup_source: string | null; last_login_at: string | null; is_active: number; boards: number; before_n: number };
  const [[rows], [[c]]] = await Promise.all([
    db().query<R[]>(
      `SELECT u.id, u.username, u.full_name, u.email, u.mobile, u.created_at, u.signup_source, u.last_login_at, u.is_active,
              (SELECT COUNT(*) FROM boards b WHERE b.owner_id = u.id) AS boards,
              (SELECT COUNT(*) FROM site_visits v WHERE v.visitor_id = u.signup_visitor AND v.at <= u.created_at) AS before_n
         FROM users u WHERE u.role = 'client' AND u.created_by IS NULL
        ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`,
      [size, (page - 1) * size],
    ),
    db().query<(RowDataPacket & { n: number })[]>("SELECT COUNT(*) AS n FROM users WHERE role = 'client' AND created_by IS NULL"),
  ]);
  return {
    items: rows.map((r) => ({
      id: Number(r.id), username: r.username, fullName: r.full_name, email: r.email, mobile: r.mobile, createdAt: r.created_at,
      source: r.signup_source, visitsBefore: Number(r.before_n), boards: Number(r.boards), lastLoginAt: r.last_login_at, active: !!r.is_active,
    })),
    total: Number(c?.n ?? 0), page, size,
  };
}

/** Visits, sign-ups and contact requests for the Leads page (super admin). Days are farm days. */
export async function leadsReport(range: LeadsRange): Promise<LeadsReport> {
  const n = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const DAY = 86_400_000;
  const todayW = Math.floor(wallNow() / DAY) * DAY;
  const startW = todayW - (n - 1) * DAY;
  const from = wallStamp(startW);
  const days = Array.from({ length: n }, (_, i) => wallStamp(startW + i * DAY).slice(0, 10));
  const pool = db();

  type Count = RowDataPacket & { name: string; n: number };
  const [[perDay], [signDay], [contactDay], [contactTotals], contacts, [totals], [sources], [srcSignups], [devices], [browsers], visits, signups] = await Promise.all([
    pool.query<Count[]>("SELECT DATE_FORMAT(at, '%Y-%m-%d') AS name, COUNT(*) AS n FROM site_visits WHERE at >= ? GROUP BY name", [from]),
    pool.query<Count[]>("SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS name, COUNT(*) AS n FROM users WHERE role = 'client' AND created_by IS NULL AND created_at >= ? GROUP BY name", [from]),
    pool.query<Count[]>("SELECT DATE_FORMAT(at, '%Y-%m-%d') AS name, COUNT(*) AS n FROM contact_requests WHERE at >= ? GROUP BY name", [from]),
    pool.query<(RowDataPacket & { n: number; fresh: string | null })[]>(
      "SELECT SUM(at >= ?) AS n, SUM(status = 'new') AS fresh FROM contact_requests", [from],
    ),
    listContacts(1, PAGE_SIZE),
    pool.query<(RowDataPacket & { visits: number; visitors: number; today: string | null })[]>(
      "SELECT COUNT(*) AS visits, COUNT(DISTINCT visitor_id) AS visitors, SUM(at >= ?) AS today FROM site_visits WHERE at >= ?",
      [wallStamp(todayW), from],
    ),
    pool.query<Count[]>("SELECT source AS name, COUNT(*) AS n FROM site_visits WHERE at >= ? GROUP BY source ORDER BY n DESC LIMIT 10", [from]),
    pool.query<Count[]>("SELECT COALESCE(signup_source, 'Unknown') AS name, COUNT(*) AS n FROM users WHERE role = 'client' AND created_by IS NULL AND created_at >= ? GROUP BY name", [from]),
    pool.query<Count[]>("SELECT COALESCE(device, 'Other') AS name, COUNT(*) AS n FROM site_visits WHERE at >= ? GROUP BY name ORDER BY n DESC", [from]),
    pool.query<Count[]>("SELECT COALESCE(browser, 'Other') AS name, COUNT(*) AS n FROM site_visits WHERE at >= ? GROUP BY name ORDER BY n DESC LIMIT 6", [from]),
    listVisits(1, PAGE_SIZE),
    listSignups(1, PAGE_SIZE),
  ]);

  const byDay = (rows: Count[]) => {
    const m = new Map(rows.map((r) => [r.name, Number(r.n)]));
    return days.map((d) => m.get(d) ?? 0);
  };
  const signupsPerDay = byDay(signDay);
  const signupCount = signupsPerDay.reduce((a, b) => a + b, 0);
  const t = totals[0];
  const srcSign = new Map(srcSignups.map((r) => [r.name, Number(r.n)]));

  return {
    range,
    days,
    visitsPerDay: byDay(perDay),
    signupsPerDay,
    contactsPerDay: byDay(contactDay),
    totals: {
      visits: Number(t?.visits ?? 0),
      visitors: Number(t?.visitors ?? 0),
      signups: signupCount,
      conversionPct: Number(t?.visitors) ? Math.round((signupCount / Number(t.visitors)) * 1000) / 10 : null,
      today: Number(t?.today ?? 0),
      contacts: Number(contactTotals[0]?.n ?? 0),
      contactsNew: Number(contactTotals[0]?.fresh ?? 0),
    },
    sources: sources.map((r) => ({ name: r.name, visits: Number(r.n), signups: srcSign.get(r.name) ?? 0 })),
    devices: devices.map((r) => ({ name: r.name, visits: Number(r.n) })),
    browsers: browsers.map((r) => ({ name: r.name, visits: Number(r.n) })),
    visits,
    signups,
    contacts,
  };
}
