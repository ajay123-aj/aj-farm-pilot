import "server-only";
import mysql, { type Pool } from "mysql2/promise";
import { dbConfig } from "./db-config.mjs";

/**
 * One MySQL connection pool for the whole Next.js server process (DB_* in .env.local).
 * Kept on globalThis so dev hot-reload does not open a new pool each time.
 * Schema: migrations/*.sql, applied with `npm run migrate`.
 */
const g = globalThis as unknown as { __ajfDb?: Pool };

export function db(): Pool {
  if (!g.__ajfDb) {
    g.__ajfDb = mysql.createPool({
      ...dbConfig(),
      connectionLimit: 5,
      dateStrings: true,   // DATETIME as "2026-12-05 14:00:00", shown as stored
    });
  }
  return g.__ajfDb;
}
