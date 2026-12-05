// Database migrations + master admin.
//
//   npm run migrate        (reads DB_* and MASTER_ADMIN_* from .env.local)
//
// 0. Creates the database DB_NAME if it does not exist (the DB_USER needs CREATE rights for that).
// 1. Runs every migrations/*.sql file that has not run yet, in name order (001_..., 002_...).
//    Applied files are recorded in the schema_migrations table, so each runs once.
//    To change the schema later, add a new numbered file; never edit one that has already run.
// 2. Creates the master admin (super admin) from MASTER_ADMIN_USERNAME / _PASSWORD / _MOBILE / _EMAIL (optional),
//    or updates it to match them. Run it again after changing those values in .env.local.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";
import { dbConfig } from "../src/lib/db-config.mjs";
import { hashPassword, verifyPassword } from "../src/lib/password.mjs";
import { emailError, mobileError, normalizeEmail, normalizeMobile, passwordError, usernameError } from "../src/lib/user-rules.mjs";

const MIGRATIONS_DIR = path.join(import.meta.dirname, "..", "migrations");

function fail(msg) {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

function need(name) {
  const v = process.env[name]?.trim();
  if (!v) fail(`${name} is missing. Set it in .env.local (see .env.example).`);
  return v;
}

async function runMigrations(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       VARCHAR(255) NOT NULL PRIMARY KEY,
      applied_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  const [rows] = await db.query("SELECT name FROM schema_migrations");
  const done = new Set(rows.map((r) => r.name));
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();

  let ran = 0;
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
    process.stdout.write(`→ ${file} … `);
    try {
      await db.query(sql);   // MySQL commits DDL immediately, so a failed file may be half applied
    } catch (e) {
      console.log("failed");
      fail(`${file}: ${e.message}\nFix the problem (and undo any part that did run), then run npm run migrate again.`);
    }
    await db.query("INSERT INTO schema_migrations (name) VALUES (?)", [file]);
    console.log("done");
    ran++;
  }
  console.log(ran ? `✔ ${ran} migration(s) applied.` : "✔ Database schema is up to date.");
}

async function syncMasterAdmin(db) {
  const username = need("MASTER_ADMIN_USERNAME");
  const password = need("MASTER_ADMIN_PASSWORD");
  const mobile = normalizeMobile(need("MASTER_ADMIN_MOBILE"));
  const email = normalizeEmail(process.env.MASTER_ADMIN_EMAIL) || null;
  const err = usernameError(username) ?? passwordError(password) ?? mobileError(mobile) ?? (email ? emailError(email) : null);
  if (err) fail(`Master admin in .env.local: ${err}`);

  const [clash] = await db.query(
    "SELECT username FROM users WHERE role <> 'master' AND (username = ? OR mobile = ? OR (? IS NOT NULL AND email = ?)) LIMIT 1",
    [username, mobile, email, email],
  );
  if (clash.length) fail(`Master admin: user "${clash[0].username}" already uses that username or mobile. Change MASTER_ADMIN_* or that user first.`);

  const [masters] = await db.query("SELECT id, username, mobile, email, password_hash FROM users WHERE role = 'master' ORDER BY id LIMIT 1");
  if (!masters.length) {
    await db.query(
      "INSERT INTO users (username, full_name, mobile, email, password_hash, role) VALUES (?, 'Super admin', ?, ?, ?, 'master')",
      [username, mobile, email, await hashPassword(password)],
    );
    console.log(`✔ Master admin "${username}" created.`);
    return;
  }

  const m = masters[0];
  const samePassword = await verifyPassword(password, m.password_hash);
  if (m.username === username && m.mobile === mobile && (m.email ?? null) === email && samePassword) {
    console.log(`✔ Master admin "${username}" is up to date.`);
    return;
  }
  // A new password (or username) logs the master admin out everywhere
  await db.query(
    `UPDATE users SET username = ?, mobile = ?, email = ?, is_active = 1
       ${samePassword ? "" : ", password_hash = ?, session_version = session_version + 1"}
     WHERE id = ?`,
    samePassword ? [username, mobile, email, m.id] : [username, mobile, email, await hashPassword(password), m.id],
  );
  console.log(`✔ Master admin "${username}" updated from .env.local${samePassword ? "" : " (new password)"}.`);
}

let cfg;
try {
  cfg = dbConfig();
} catch (e) {
  fail(e.message);
}
const { database, ...server } = cfg;
let db;
try {
  db = await mysql.createConnection({ ...server, multipleStatements: true });
} catch (e) {
  fail(`Cannot connect to MySQL at ${server.host}:${server.port} as ${server.user} (${e.code ?? e.message}). Check DB_HOST, DB_PORT, DB_USER and DB_PASSWORD.`);
}
try {
  // DB_NAME is checked to be letters/digits/_ only, so it is safe inside the backticks
  await db.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await db.changeUser({ database });
  console.log(`✔ Using database "${database}" on ${server.host}:${server.port}.`);
} catch (e) {
  await db.end();
  fail(`Cannot open or create database "${database}" (${e.code ?? e.message}). Create it yourself or give ${server.user} CREATE rights:\n  CREATE DATABASE ${database} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
}
try {
  await runMigrations(db);
  await syncMasterAdmin(db);
} finally {
  await db.end();
}
