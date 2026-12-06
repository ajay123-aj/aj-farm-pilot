# AJ Farm Pilot

- `AJ-Farm-Pilot-M1/` - ESP32 firmware for board model M1 (Arduino; folder and `.ino` share the name). All pins
  and settings are in `src/config/Config.h` (`BOARD_MODEL "m1"`). A later model gets its own `AJ-Farm-Pilot-M2/`.
- `AJ-Farm-Pilot-M1-Single/` - generated single-file copy of the M1 firmware. Never edit it by hand: after any
  firmware change run `python docs/scripts/make_single_file.py` (M1 by default) and compile both folders.
- `Aj-Farm-Dashboard/` - Next.js dashboard (talks to the board over MQTT). Read `Aj-Farm-Dashboard/AGENTS.md` before editing it.
- `docs/` - PDFs for the hardware. `docs/scripts/make_pin_map.py` builds the M1 pin map.

## Rule: keep the pin-map PDF in sync

Whenever a change adds, moves or removes an ESP32 pin (Config.h `PIN_*`, `CHANNEL_PINS`, a new
sensor / relay / LED), update `docs/AJ-Farm-Pilot-M1-ESP32-Pin-Map.pdf` in the same task using the
`update-pin-map` skill. `python docs/scripts/make_pin_map.py` fails until every pin in Config.h is documented.

## Checks

- Firmware compile: `"$HOME/AppData/Local/Programs/Arduino IDE/resources/app/lib/backend/resources/arduino-cli.exe" compile --fqbn esp32:esp32:esp32 AJ-Farm-Pilot-M1` (and `AJ-Farm-Pilot-M1-Single`)
- Dashboard: `npx tsc --noEmit`, `npx eslint src`, `npx next build` (in `Aj-Farm-Dashboard/`)
