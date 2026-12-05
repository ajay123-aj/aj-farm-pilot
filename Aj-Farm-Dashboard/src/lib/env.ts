import "server-only";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. Copy .env.example to .env.local and fill it in.`);
  return v;
}

export const env = {
  // Users and boards live in MySQL (DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME, read in db-config.mjs).
  // The master admin comes from MASTER_ADMIN_* and is written by `npm run migrate`.
  // MQTT settings are per board (Boards page), not in env.
  get sessionSecret() {
    const s = required("SESSION_SECRET");
    if (s.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");
    return s;
  },
  get sessionHours() { return Number(process.env.SESSION_HOURS ?? 8); },
  /** Encrypts the boards' MQTT passwords in the database. */
  get encryptionKey() {
    const s = required("ENCRYPTION_KEY");
    if (s.length < 32) throw new Error("ENCRYPTION_KEY must be at least 32 characters.");
    return s;
  },
  /** Time zone of the farm: activity times and daily reports use it. */
  get farmTz() {
    const tz = process.env.FARM_TZ || "Asia/Kolkata";
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return tz;
    } catch {
      console.warn(`[env] FARM_TZ "${tz}" is not a valid time zone, using Asia/Kolkata`);
      return "Asia/Kolkata";
    }
  },
  /** Minutes between stored sensor readings (tank, battery, mains, WiFi). */
  get readingEveryMin() { return clamp(Number(process.env.READING_EVERY_MIN ?? 5), 1, 60, 5); },
  /** Activity and readings older than this many days are deleted (0 = keep forever). */
  get activityKeepDays() { return clamp(Number(process.env.ACTIVITY_KEEP_DAYS ?? 365), 0, 3650, 365); },
  /** RECORD_HISTORY=0: this server shows live data but writes no board history (e.g. a second dev server). */
  get recordHistory() { return process.env.RECORD_HISTORY?.trim() !== "0"; },
};

function clamp(n: number, min: number, max: number, fallback: number) {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}
