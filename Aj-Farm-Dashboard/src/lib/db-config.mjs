// MySQL connection settings from env, shared by the server (src/lib/db.ts) and scripts/migrate.mjs.
//   DB_HOST=localhost  DB_PORT=3306  DB_USER=...  DB_PASSWORD=...  DB_NAME=aj_farm

const NAME_RE = /^[A-Za-z0-9_]{1,64}$/;

/**
 * @returns {{ host: string, port: number, user: string, password: string, database: string }}
 * @throws {Error} when a required value is missing or invalid
 */
export function dbConfig() {
  const e = process.env;
  const host = e.DB_HOST?.trim() || "localhost";
  const port = Number(e.DB_PORT?.trim() || 3306);
  const user = e.DB_USER?.trim();
  const password = e.DB_PASSWORD ?? "";
  const database = e.DB_NAME?.trim() || "aj_farm";

  if (!user) throw new Error("DB_USER is missing. Set the DB_* values in .env.local (see .env.example).");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("DB_PORT must be a port number (default 3306).");
  if (!NAME_RE.test(database)) throw new Error("DB_NAME may only use letters, digits and _ (max 64).");
  return { host, port, user, password, database };
}
