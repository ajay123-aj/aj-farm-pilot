# AJ Farm Dashboard

Admin dashboard for the **AJ Farm Pilot** ESP32 (`../aj-farm-pilot`).
Shows the board's WiFi and MQTT details live and switches the GPIO 23 LED over MQTT.

## Run

```bash
cp .env.example .env.local   # then set DB_*, MASTER_ADMIN_*, SESSION_SECRET, ENCRYPTION_KEY
npm install
npm run dev                  # http://localhost:3000 (runs npm run migrate first)
```

`npm run dev` and `npm start` always run `npm run migrate` first (`predev` / `prestart` in
package.json): it creates the database if missing, applies new `migrations/*.sql` files and syncs the
master admin from `.env.local`. It is safe to run on every start (each migration runs once). If it
fails (e.g. MySQL is not running) the server does not start; the error says what to fix.

## Users

Logins are stored in MySQL. Set the connection in `.env.local`:

| Key | Default | Notes |
|---|---|---|
| `DB_HOST` | `localhost` | MySQL server |
| `DB_PORT` | `3306` | |
| `DB_USER` | (required) | needs CREATE rights the first time, so migrate can create the database |
| `DB_PASSWORD` | empty | |
| `DB_NAME` | `aj_farm` | created by `npm run migrate` if missing |

Three roles:

| Role | Who | Can |
|---|---|---|
| **Super admin** (`master`) | `MASTER_ADMIN_USERNAME` / `_PASSWORD` / `_MOBILE` / `_EMAIL` (optional) in `.env.local`; `npm run migrate` creates or updates it | everything: every board, sub-admins and clients, **Visitors & leads**, **All activity** |
| **Sub-admin** (`admin`) | added by the super admin on **Users & clients** | every board (add, edit, give to a client), manage clients |
| **Client** (`client`) | signs up on the main page (**Create an account**, `/signup`), or added by an admin | only their own boards; can add their own board |

- Sign-up asks for name, email (required), mobile, username and password. The account is active right away.
- Admins can edit, reset the password of, disable or delete users they manage; a new password or
  disabling signs that user out at once. **Details** shows everything about a user: account, boards,
  what they did, activity on their boards, where they came from and their main-page visits.
- Everyone signs in with their **username, mobile number or email**. Passwords are stored as scrypt hashes.

### Visitors & leads (super admin only)

Visits to the main page and the sign-up page are recorded (`site_visits`, migration 004): time, page,
source (`utm_source`, else the referring site, else Direct), device, browser, OS and IP. Bots are skipped and the
same visitor on the same page within 30 minutes counts once. A cookie (`ajf_vid`) links a visitor's
visits to their account when they sign up. **Visitors & leads** (`/dashboard/leads`) shows visits and
sign-ups per day, sources, devices, the latest visits and every sign-up with their details.

The main page has a **Contact us** form (name, mobile and email required, message optional; spam trap and
5 per hour per IP). Requests are saved in `contact_requests` (migration 005) and listed under
**Contact requests** on the same page, with a New / Contacted / Closed status and a link to the
person's account if they also signed up.

## Boards (more than one ESP32)

Each ESP32 has a **board ID** and its own MQTT broker login. Topics are `aj-farm/<board ID>/...`.

1. Sign in → **Manage boards** (clients: **My boards**) → **+ Add board**. The dashboard suggests an ID
   (e.g. `farm-7k2q`, editable). Enter a name and the board's MQTT broker, port, username and password.
2. Click **Config.h** and copy the lines into `AJ-Farm-Pilot-M1/src/config/Config.h` (the firmware folder of the board's model)
   (`BOARD_ID`, `MQTT_BROKER`, `MQTT_PORT`, `MQTT_USERNAME`, `MQTT_PASSWORD`), then flash the board.
3. The board shows **Online**. Open it from `/dashboard` or the board picker in the header.

The dashboard keeps one MQTT connection per board. MQTT passwords are stored encrypted with
`ENCRYPTION_KEY`. The super admin and sub-admins see every board and can give a board to a client
(**Client (owner)**); a client sees only their own boards, and a board they add is theirs. Deleting a client
keeps their boards, without an owner. The board ID can't be changed later (it is flashed into the ESP32).

### Migrations

`npm run migrate` runs each `migrations/*.sql` file once, in name order, and records it in
`schema_migrations`. To change the schema, add a new file (`002_...sql`); don't edit one that already ran.

Production: `npm run build && npm start` (start migrates first).

## Activity history & reports

The dashboard server records every board while it runs (`src/lib/recorder.ts`, started for all
boards at server start by `src/instrumentation.ts`), into MySQL (`migrations/003_create_activity.sql`):

- `activity_log`: everything that happened. Board events (light / pump ON and OFF with run time,
  pump held off and why, mains cut and back, battery low, power saving, tank empty, tank sensor lost,
  board offline / back / restarted, WiFi changes) and what people did (switch, schedule, settings,
  restart, WiFi, sign-in, users and boards), with who did it.
- `activity_periods`: time spans (output ON, mains off, board offline, power saving) for run-time reports.
- `board_readings`: tank, battery, mains and WiFi every `READING_EVERY_MIN` minutes (default 5).

An output that switches more than 10 times in 10 minutes (e.g. a "every 5 s for 2 s" cycle rule)
is summarised every 10 minutes instead of logging each switch.

On the board dashboard, **History** has **Analysis** (run time per hour / day for each light and pump,
tank and battery charts, water used / filled estimate, power cuts, online %, restarts) and the
**Activity log** (filters, search, day). The Overview shows the latest lines. The master admin also
has **All activity** (every board, sign-ins, user and board changes) in the account menu.

Notes: nothing is recorded while the dashboard server is stopped (spans left open are closed at the
time they were last seen). Run only one recording dashboard server against the same database, or events are
recorded twice: start any second server (e.g. `npm run dev` next to `npm start`) with `RECORD_HISTORY=0`. Times are farm time (`FARM_TZ`); history older than `ACTIVITY_KEEP_DAYS` is deleted daily.

## How it works

```
Browser ──(login cookie)──► Next.js server ──MQTT tcp:1883──► broker ◄── ESP32
        ◄──── SSE /api/events ───┘   POST /api/led ─► <base>/led/set
```

The browser never talks to the broker directly; the Next.js server holds one MQTT
connection and streams changes to logged-in users. LED commands are only accepted
from a valid admin session.

| Topic | Direction | Payload |
|---|---|---|
| `<base>/status` | board → | `online` / `offline` (retained, last will) |
| `<base>/info` | board → | JSON: WiFi, MQTT, device (retained, every 10 s) |
| `<base>/led/set` | → board | `ON` / `OFF` / `TOGGLE` |
| `<base>/led/state` | board → | `ON` / `OFF` (retained) |

`<base>` is `MQTT_TOPIC_BASE` (default `aj-farm-pilot`) and must match the firmware's `Config.h`.

## Files

- `src/proxy.ts` redirects logged-out users to `/login`
- `src/lib/session.ts` signed cookie sessions, credentials from env
- `src/lib/mqtt.ts` the server's MQTT connection and live state
- `src/app/api/events` live stream, `src/app/api/led` LED command
- `src/app/dashboard` the dashboard UI
- `src/lib/recorder.ts` turns live MQTT reports into history, `src/lib/activity.ts` the activity log,
  `src/lib/analytics.ts` the reports; `src/app/dashboard/Reports.tsx` and `ActivityLog.tsx` show them
