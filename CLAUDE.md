# AJ Farm Pilot

- `AJ-Farm-Pilot/` - ESP32 firmware (Arduino). All pins and settings are in `src/config/Config.h`.
- `Aj-Farm-Dashboard/` - Next.js dashboard (talks to the board over MQTT). Read `Aj-Farm-Dashboard/AGENTS.md` before editing it.
- `docs/` - PDFs for the hardware. `docs/scripts/make_pin_map.py` builds the ESP32 pin map.

## Rule: keep the pin-map PDF in sync

Whenever a change adds, moves or removes an ESP32 pin (Config.h `PIN_*`, `CHANNEL_PINS`, a new
sensor / relay / LED), update `docs/AJ-Farm-Pilot-ESP32-Pin-Map.pdf` in the same task using the
`update-pin-map` skill. `python docs/scripts/make_pin_map.py` fails until every pin in Config.h is documented.

## Checks

- Firmware compile: `"$HOME/AppData/Local/Programs/Arduino IDE/resources/app/lib/backend/resources/arduino-cli.exe" compile --fqbn esp32:esp32:esp32 AJ-Farm-Pilot`
- Dashboard: `npx tsc --noEmit`, `npx eslint src`, `npx next build` (in `Aj-Farm-Dashboard/`)
