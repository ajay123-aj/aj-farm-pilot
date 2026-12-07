---
name: update-pin-map
description: Regenerate docs/AJ-Farm-Pilot-M1-ESP32-Pin-Map.pdf whenever the ESP32 firmware gains, moves or removes a GPIO (Config.h PIN_* defines, CHANNEL_PINS, new sensor/relay/LED). Use after any firmware feature that touches hardware pins, or when the user asks to update the pin PDF.
---

# Keep the ESP32 pin-map PDF in sync

The pin map is `docs/AJ-Farm-Pilot-M1-ESP32-Pin-Map.pdf`, built by `docs/scripts/make_pin_map.py`
(Python + reportlab). The script reads `AJ-Farm-Pilot-M1/src/config/Config.h` and **exits with an error
listing the mismatched GPIOs** if a pin used in Config.h is not documented in the PDF, or the PDF
documents a pin Config.h no longer uses. The firmware version and the Config.h snippet on page 3
are taken from Config.h automatically.

## When to run

After ANY change that adds, moves or removes a pin: a new `#define PIN_...`, a change to
`CHANNEL_PINS` / `CHANNEL_COUNT`, a new sensor, relay, LED, button or bus (I2C/UART/SPI).
Also re-run after a firmware version bump so the footer stays right.

## Steps

1. Make the firmware change in `Config.h` first (pins live only there).
2. Run `python docs/scripts/make_pin_map.py`. If it prints "Pins in Config.h but not in the PDF",
   update the script:
   - `USE` dict: board label -> `(group, text)`. Groups: `led`, `light`, `pump`, `sensor`, `power`,
     `gnd`, `avoid`. Labels must match `LEFT` / `RIGHT` exactly (e.g. `"VP/36"`, `"13"`).
     A free pin becoming used: add it to `USE`. A used pin becoming free: remove it from `USE`.
   - The matching `group_table(...)` on page 2 (add a row, or a new group table + colour in `G`
     for a new kind of device, and add it to the legend `items` in `board()`).
   - "Free pins for later" sentence and, if relevant, "Pins not to use".
   - Page 3 wiring notes / quick checks if the new device needs wiring guidance.
3. Re-run until it prints `ok - ...`.
4. Render and LOOK at every page (labels overlap easily on the board drawing):
   ```
   python -c "import pypdfium2 as p; d=p.PdfDocument('docs/AJ-Farm-Pilot-M1-ESP32-Pin-Map.pdf'); [d[i].render(scale=1.4).to_pil().save(f'<scratchpad>/pin{i+1}.png') for i in range(len(d))]"
   ```
   then Read the PNGs. Fix overlaps before finishing.
5. If the change also affects the bigger guide `docs/AJ-Farm-Pilot-Hardware-Wiring.pdf`
   (shopping list, wiring diagrams), say so to the user - that PDF has no generator in the repo yet.
6. Tell the user the PDF was updated and which pins changed.

## Pin rules for this board (ESP32 WROOM-32, 30-pin DevKit)

- Never use 0, 2, 5, 12, 15 (boot strapping), 1/3 (USB serial), 6-11 (flash) for relays or sensors.
- Analog sensors only on ADC1 (32-39): ADC2 does not read while WiFi is on.
- 34, 35, 36, 39 are input-only.
- Free right now: 13, 14, 21, 22 (21/22 = I2C). All ADC1 inputs (32-39) are used.
- Relay outputs follow `RELAY_ATTACHED_LIGHT` (light outputs) and `RELAY_ATTACHED_PUMP` (pump outputs): false = LED testing, true = Electrobot relay boards.
