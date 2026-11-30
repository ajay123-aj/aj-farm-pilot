# AJ Farm Dashboard

Admin dashboard for the **AJ Farm Pilot** ESP32 (`../aj-farm-pilot`).
Shows the board's WiFi and MQTT details live and switches the GPIO 23 LED over MQTT.

## Run

```bash
cp .env.example .env.local   # then set admin login, SESSION_SECRET, MQTT_URL
npm install
npm run dev                  # http://localhost:3000
```

Production: `npm run build && npm start`.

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
