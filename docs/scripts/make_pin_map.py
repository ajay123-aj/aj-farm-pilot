"""
AJ Farm Pilot M1 - ESP32 pin map PDF (board model M1).

    python docs/scripts/make_pin_map.py            -> docs/AJ-Farm-Pilot-M1-ESP32-Pin-Map.pdf

Reads AJ-Farm-Pilot-M1/src/config/Config.h and REFUSES to build if a GPIO used there is not
documented in USE below (or USE documents a pin Config.h no longer uses). So when a feature adds,
moves or removes a pin: edit Config.h, then update USE + the group tables here, then re-run.
The Config.h snippet on page 3 and the firmware version are taken from Config.h automatically.
"""
import re
import sys
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, Preformatted
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Circle

ROOT = Path(__file__).resolve().parents[2]
CONFIG = ROOT / "AJ-Farm-Pilot-M1" / "src" / "config" / "Config.h"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "docs" / "AJ-Farm-Pilot-M1-ESP32-Pin-Map.pdf"

CFG = CONFIG.read_text(encoding="utf-8")
FW = re.search(r'#define\s+FIRMWARE_VERSION\s+"([^"]+)"', CFG).group(1)


def config_pins():
    """{gpio: define name} for every pin Config.h uses."""
    pins = {}
    for name, val in re.findall(r"^#define\s+(PIN_\w+)\s+(\d+)", CFG, re.M):
        pins[int(val)] = name
    m = re.search(r"^#define\s+CHANNEL_PINS\s+\{([^}]*)\}", CFG, re.M)
    if m:
        for i, v in enumerate(x.strip() for x in m.group(1).split(",")):
            pins[int(v)] = f"CHANNEL_PINS[{i}] (channel {i + 1})"
    return pins


def config_snippet():
    """The pin-related #define lines, as they are in Config.h."""
    keep = ("CHANNEL_COUNT", "CHANNEL_PINS", "CHANNEL_KINDS", "RELAY_ATTACHED", "PIN_")
    lines = [ln.rstrip() for ln in CFG.splitlines() if ln.startswith("#define") and ln.split()[1].startswith(keep)]
    return "\n".join(re.sub(r"\s{2,}", "  ", ln) for ln in lines)
W = A4[0] - 2 * 18 * mm

GREEN = colors.HexColor("#1f7a4d")
INK = colors.HexColor("#1d2430")
MUTED = colors.HexColor("#5b6472")
GREY_L = colors.HexColor("#f2f3f5")
AMBER_L = colors.HexColor("#fff4dc")
RED_L = colors.HexColor("#fde8e8")
BLUE_L = colors.HexColor("#e7f0fb")

# group colours
G = {
    "led": colors.HexColor("#2e9e5b"),
    "light": colors.HexColor("#e0a100"),
    "pump": colors.HexColor("#1e88c8"),
    "sensor": colors.HexColor("#8e44ad"),
    "power": colors.HexColor("#d62828"),
    "gnd": colors.HexColor("#222222"),
    "free": colors.HexColor("#c9ced6"),
    "avoid": colors.HexColor("#9aa1ab"),
}

ss = getSampleStyleSheet()
H1 = ParagraphStyle("H1", parent=ss["Heading1"], fontSize=18, textColor=GREEN, spaceAfter=4)
H2 = ParagraphStyle("H2", parent=ss["Heading2"], fontSize=12.5, textColor=INK, spaceBefore=10, spaceAfter=4)
P = ParagraphStyle("P", parent=ss["BodyText"], fontSize=9.5, leading=13, textColor=INK)
SM = ParagraphStyle("SM", parent=P, fontSize=8.5, leading=11)
TC = ParagraphStyle("TC", parent=P, fontSize=8.4, leading=10.5)
TH = ParagraphStyle("TH", parent=TC, textColor=colors.white, fontName="Helvetica-Bold")
CODE = ParagraphStyle("CODE", fontName="Courier", fontSize=8, leading=10, textColor=INK)


def note(text, bg=AMBER_L, border=colors.HexColor("#e0a800")):
    t = Table([[Paragraph(text, SM)]], colWidths=[W])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), bg), ("BOX", (0, 0), (-1, -1), 0.8, border),
                           ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                           ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
    return t


def table(rows, widths, head_color=GREEN, swatches=None):
    data = [[Paragraph(str(c), TH) for c in rows[0]]] + [[Paragraph(str(c), TC) for c in r] for r in rows[1:]]
    t = Table(data, colWidths=widths, repeatRows=1)
    st = [("BACKGROUND", (0, 0), (-1, 0), head_color), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
          ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#c9ced6")),
          ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4),
          ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]
    for i in range(1, len(data)):
        if i % 2 == 0:
            st.append(("BACKGROUND", (0, i), (-1, i), GREY_L))
    if swatches:
        for i, c in enumerate(swatches, start=1):
            st.append(("LINEBEFORE", (0, i), (0, i), 4, c))
    t.setStyle(TableStyle(st))
    return t


def group_table(title, color, rows, widths):
    head = Paragraph(f'<font color="#ffffff"><b>{title}</b></font>', TH)
    data = [[head] + [""] * (len(rows[0]) - 1)]
    data += [[Paragraph(str(c), TH) for c in rows[0]]]
    data += [[Paragraph(str(c), TC) for c in r] for r in rows[1:]]
    t = Table(data, colWidths=widths)
    st = [("SPAN", (0, 0), (-1, 0)), ("BACKGROUND", (0, 0), (-1, 0), color),
          ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#4a5260")),
          ("GRID", (0, 1), (-1, -1), 0.4, colors.HexColor("#c9ced6")),
          ("BOX", (0, 0), (-1, -1), 0.8, color),
          ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
          ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4),
          ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]
    for i in range(2, len(data)):
        if i % 2 == 1:
            st.append(("BACKGROUND", (0, i), (-1, i), GREY_L))
    t.setStyle(TableStyle(st))
    return KeepTogether([t, Spacer(1, 8)])


# ---------------- board diagram (ESP32 DevKit 30-pin) ----------------
LEFT = ["EN", "VP/36", "VN/39", "34", "35", "32", "33", "25", "26", "27", "14", "12", "13", "GND", "VIN"]
RIGHT = ["23", "22", "TX/1", "RX/3", "21", "19", "18", "5", "17", "16", "4", "2", "15", "GND", "3V3"]

USE = {
    "VP/36": ("sensor", "Tank ECHO (via 1k/2k)"),
    "VN/39": ("sensor", "Soil moisture AOUT"),
    "34": ("sensor", "Battery V (100k/22k)"),
    "35": ("sensor", "Light / mains ZMPT101B"),
    "25": ("light", "Light 2  (relay A IN2)"),
    "26": ("light", "Light 3  (relay A IN3)"),
    "27": ("light", "Light 4  (relay A IN4)"),
    "GND": ("gnd", "GND - common ground"),
    "VIN": ("power", "5 V in from buck"),
    "23": ("light", "Light 1  (relay A IN1)"),
    "19": ("led", "MQTT LED"),
    "18": ("led", "WiFi LED"),
    "17": ("pump", "Pump 2  (relay B IN2)"),
    "16": ("pump", "Pump 1  (relay B IN1)"),
    "32": ("pump", "Pump 3  (relay B IN3)"),
    "33": ("pump", "Pump 4  (relay B IN4)"),
    "4": ("sensor", "Tank TRIG (JSN-SR04T)"),
    "3V3": ("power", "3.3 V -> ZMPT + soil VCC"),
    "EN": ("avoid", "reset button"),
    "TX/1": ("avoid", "USB serial - don't use"),
    "RX/3": ("avoid", "USB serial - don't use"),
    "12": ("avoid", "boot pin - avoid"),
    "2": ("avoid", "boot pin / on-board LED"),
    "15": ("avoid", "boot pin - avoid"),
    "5": ("avoid", "boot pin - avoid"),
}


def check_sync():
    used = config_pins()
    documented = {}
    for label, (kind, _) in USE.items():
        if kind in ("free", "avoid", "gnd", "power"):
            continue
        documented[int(re.search(r"(\d+)$", label).group(1))] = label
    missing = sorted(set(used) - set(documented))
    stale = sorted(set(documented) - set(used))
    if missing or stale:
        if missing:
            print("Pins in Config.h but not in the PDF (add them to USE + the group tables):")
            for p in missing:
                print(f"  GPIO {p}: {used[p]}")
        if stale:
            print("Pins in the PDF but no longer in Config.h (remove or mark free):")
            for p in stale:
                print(f"  GPIO {p}: {USE[documented[p]][1]}")
        sys.exit(1)


check_sync()


def board():
    H = 470
    d = Drawing(W, H)
    bx, bw = W / 2 - 80, 160
    top, step = H - 52, 24.5
    bh = step * 15 + 22
    by = top - bh + 14
    d.add(Rect(bx, by, bw, bh, rx=8, ry=8, fillColor=colors.HexColor("#1b2a38"), strokeColor=colors.HexColor("#0e1620"), strokeWidth=1.2))
    # module can
    d.add(Rect(bx + 50, by + bh - 96, bw - 100, 78, rx=3, ry=3, fillColor=colors.HexColor("#b9c0c8"), strokeColor=colors.HexColor("#8a929b")))
    d.add(String(bx + bw / 2, by + bh - 52, "ESP32", textAnchor="middle", fontName="Helvetica-Bold", fontSize=11, fillColor=INK))
    d.add(String(bx + bw / 2, by + bh - 66, "WROOM-32", textAnchor="middle", fontName="Helvetica", fontSize=8, fillColor=INK))
    # usb
    d.add(Rect(bx + bw / 2 - 16, by - 8, 32, 16, rx=2, ry=2, fillColor=colors.HexColor("#c0c6cc"), strokeColor=colors.HexColor("#7d858e")))
    d.add(String(bx + bw / 2, by - 20, "USB", textAnchor="middle", fontName="Helvetica", fontSize=7, fillColor=MUTED))

    for side, pins in (("L", LEFT), ("R", RIGHT)):
        for i, p in enumerate(pins):
            y = top - i * step
            px = bx + 9 if side == "L" else bx + bw - 9
            kind, text = USE.get(p, ("free", ""))
            col = G[kind]
            used = kind not in ("free", "avoid")
            d.add(Circle(px, y, 4.2, fillColor=col if used else colors.HexColor("#d8dde3"), strokeColor=colors.HexColor("#e9edf1"), strokeWidth=0.8))
            lx = px + 9 if side == "L" else px - 9
            d.add(String(lx, y - 3, p, textAnchor="start" if side == "L" else "end", fontName="Helvetica-Bold", fontSize=7.4, fillColor=colors.white))
            if not text:
                continue
            # leader line + label
            ex = bx - 14 if side == "L" else bx + bw + 14
            d.add(Line(px - 4.2 if side == "L" else px + 4.2, y, ex, y, strokeColor=col, strokeWidth=1.6 if used else 0.8,
                       strokeDashArray=None if used else [2, 2]))
            tw = 136
            rx = ex - tw if side == "L" else ex
            if used:
                d.add(Rect(rx, y - 8, tw, 16, rx=3, ry=3, fillColor=col, strokeColor=col))
                d.add(String(rx + tw / 2, y - 3, text, textAnchor="middle", fontName="Helvetica-Bold", fontSize=7.2,
                             fillColor=colors.white if kind not in ("light",) else INK))
            else:
                d.add(String(rx + (tw - 2 if side == "L" else 2), y - 3, text, textAnchor="end" if side == "L" else "start",
                             fontName="Helvetica-Oblique", fontSize=7, fillColor=MUTED))
    # legend
    items = [("led", "Status LED"), ("light", "Light relay"), ("pump", "Pump relay"), ("sensor", "Sensor"), ("power", "Power"), ("gnd", "GND"), ("avoid", "Do not use")]
    x = 0
    for k, t in items:
        d.add(Rect(x, 4, 10, 10, rx=2, ry=2, fillColor=G[k], strokeColor=G[k]))
        d.add(String(x + 14, 6, t, fontName="Helvetica", fontSize=7.5, fillColor=INK))
        x += 74
    return d


def led_diag():
    d = Drawing(W, 92)
    d.add(Rect(0, 30, 90, 46, rx=5, ry=5, fillColor=colors.HexColor("#e6f4ec"), strokeColor=GREEN))
    d.add(String(45, 56, "ESP32", textAnchor="middle", fontName="Helvetica-Bold", fontSize=9, fillColor=INK))
    d.add(String(45, 44, "GPIO x", textAnchor="middle", fontName="Helvetica", fontSize=8, fillColor=INK))
    d.add(Line(90, 60, 150, 60, strokeColor=colors.HexColor("#1c64d6"), strokeWidth=1.6))
    d.add(Rect(150, 53, 56, 14, fillColor=AMBER_L, strokeColor=MUTED))
    d.add(String(178, 57, "220 ohm", textAnchor="middle", fontSize=7.5, fillColor=INK))
    d.add(Line(206, 60, 260, 60, strokeColor=colors.HexColor("#1c64d6"), strokeWidth=1.6))
    d.add(Circle(272, 60, 12, fillColor=colors.HexColor("#ffe08a"), strokeColor=colors.HexColor("#e0a100"), strokeWidth=1.4))
    d.add(String(272, 57, "LED", textAnchor="middle", fontSize=7.5, fontName="Helvetica-Bold", fillColor=INK))
    d.add(String(252, 76, "+ long leg", fontSize=7, fillColor=MUTED))
    d.add(Line(284, 60, 340, 60, strokeColor=G["gnd"], strokeWidth=1.6))
    d.add(String(292, 64, "- short leg", fontSize=7, fillColor=MUTED))
    d.add(Line(340, 60, 340, 18, strokeColor=G["gnd"], strokeWidth=1.6))
    d.add(Line(340, 18, 45, 18, strokeColor=G["gnd"], strokeWidth=1.6))
    d.add(Line(45, 18, 45, 30, strokeColor=G["gnd"], strokeWidth=1.6))
    d.add(String(190, 8, "GND (common)", textAnchor="middle", fontSize=7.5, fillColor=INK))
    d.add(String(360, 62, "RELAY_ATTACHED_* = false", fontName="Courier-Bold", fontSize=8, fillColor=GREEN))
    d.add(String(360, 50, "status ON -> pin HIGH -> LED on", fontSize=7.5, fillColor=INK))
    return d


def relay_diag():
    d = Drawing(W, 96)
    d.add(Rect(0, 26, 92, 56, rx=5, ry=5, fillColor=colors.HexColor("#e6f4ec"), strokeColor=GREEN))
    d.add(String(46, 62, "ESP32", textAnchor="middle", fontName="Helvetica-Bold", fontSize=9, fillColor=INK))
    d.add(String(46, 50, "GPIO x / 5V(VIN) / GND", textAnchor="middle", fontSize=6.8, fillColor=INK))
    d.add(Rect(170, 18, 130, 72, rx=5, ry=5, fillColor=GREY_L, strokeColor=MUTED))
    d.add(String(235, 74, "Relay module", textAnchor="middle", fontName="Helvetica-Bold", fontSize=9, fillColor=INK))
    d.add(String(235, 60, "IN   VCC   GND", textAnchor="middle", fontSize=8, fillColor=INK))
    d.add(String(235, 38, "COM   NO   NC", textAnchor="middle", fontSize=8, fillColor=INK))
    d.add(String(235, 26, "load uses COM + NO", textAnchor="middle", fontSize=7, fillColor=MUTED))
    for y, c, t in ((70, colors.HexColor("#1c64d6"), "GPIO -> IN"), (58, colors.HexColor("#f08c00"), "VIN 5V -> VCC"), (46, G["gnd"], "GND -> GND")):
        d.add(Line(92, y, 170, y, strokeColor=c, strokeWidth=1.5))
        d.add(String(96, y + 3, t, fontSize=6.8, fillColor=MUTED))
    d.add(Line(300, 40, 340, 40, strokeColor=colors.HexColor("#8a5a00"), strokeWidth=1.5))
    d.add(String(345, 46, "Light: 230 V phase (L) through COM-NO", fontSize=7.5, fillColor=INK))
    d.add(String(345, 34, "Drip: COM-NO drives 40 A auto relay coil", fontSize=7.5, fillColor=INK))
    d.add(String(345, 22, "Fill: COM-NO drives 230 V contactor coil", fontSize=7.5, fillColor=INK))
    d.add(String(345, 72, "RELAY_ATTACHED_* = true", fontName="Courier-Bold", fontSize=8, fillColor=colors.HexColor("#c2392f")))
    d.add(String(345, 60, "status ON -> pin LOW -> relay clicks ON", fontSize=7.5, fillColor=INK))
    return d


def on_page(c, doc):
    c.saveState()
    c.setFillColor(GREEN)
    c.rect(0, A4[1] - 8, A4[0], 8, fill=1, stroke=0)
    c.setFont("Helvetica", 7.5)
    c.setFillColor(MUTED)
    c.drawString(18 * mm, 10 * mm, f"AJ Farm Pilot M1 - ESP32 pin map (firmware {FW})")
    c.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {doc.page}")
    c.restoreState()


story = [
    Paragraph("AJ Farm Pilot M1 - ESP32 Pin Map", H1),
    Paragraph(f"Every ESP32 pin used by firmware {FW}: status LEDs, light relays, pump relays, sensors and power. "
              "Pin numbers match <font face='Courier'>AJ-Farm-Pilot-M1/src/config/Config.h</font>. Board: ESP32 WROOM-32, 30-pin DevKit.", P),
    Spacer(1, 6),
    board(),
    Spacer(1, 4),
    Paragraph("Pin order is for the common 30-pin DevKit (DOIT V1). Some boards order pins differently, so always go by the "
              "number printed next to the pin (D23, D25...).", SM),
    PageBreak(),
    Paragraph("1. Pins by group", H2),
]

w4 = [46, 120, 150, W - 316]
story += [
    group_table("Status LEDs", G["led"], [
        ["GPIO", "Use", "Connect to", "Behaviour"],
        ["18", "WiFi LED", "220 ohm -> LED + ; LED - -> GND", "ON while WiFi is connected"],
        ["19", "MQTT LED", "220 ohm -> LED + ; LED - -> GND", "ON while connected to the MQTT broker"],
    ], w4),
    group_table("Lights - relay module A (4 ch)", G["light"], [
        ["GPIO", "Output", "Connect to", "Dashboard"],
        ["23", "Light 1 (channel 1)", "Relay A IN1", "Lights section, manual / schedule"],
        ["25", "Light 2 (channel 2)", "Relay A IN2", "Lights section, manual / schedule"],
        ["26", "Light 3 (channel 3)", "Relay A IN3", "Lights section, manual / schedule"],
        ["27", "Light 4 (channel 4)", "Relay A IN4", "Lights section, manual / schedule"],
    ], w4),
    group_table("Pumps - relay module B (4 ch)", G["pump"], [
        ["GPIO", "Output", "Connect to", "Dashboard / safety"],
        ["16", "Pump 1 (channel 5)", "Relay B IN1 -> 40 A auto relay -> Agriansh 12 V pump",
         "Factory: tank sensor, won't run below 10 % (drip)"],
        ["17", "Pump 2 (channel 6)", "Relay B IN2 -> 230 V contactor -> well motor",
         "Factory: tank sensor, stops at 95 %, max run 60 min (tank fill)"],
        ["32", "Pump 3 (channel 7)", "Relay B IN3 -> pump relay / contactor",
         "Factory: no water sensor"],
        ["33", "Pump 4 (channel 8)", "Relay B IN4 -> pump relay / contactor",
         "Factory: no water sensor"],
    ], w4),
    Paragraph("Any pump can use the tank water sensor: on the dashboard open the pump's settings, pick "
              "Water sensor = Tank level sensor and set that pump's own limits (don't run below %, stop at %, "
              "auto-by-level start %, max run). Each pump keeps its own settings. The last column is the "
              "factory setup. Any pump can also use the soil moisture sensor (GPIO 39): skip scheduled watering "
              "while the soil is wet, or Auto by moisture (water when dry %, stop at wet %). All pumps stop in power saving.", SM),
    Spacer(1, 8),
    group_table("Sensors", G["sensor"], [
        ["GPIO", "Sensor", "Connect to", "Notes"],
        ["4", "JSN-SR04T Trig", "Sensor board Trig", "Output, 3.3 V trigger is enough"],
        ["36 (VP)", "JSN-SR04T Echo", "Echo -> 1k -> GPIO 36 ; GPIO 36 -> 2k -> GND", "Input only. Echo is 5 V: the divider makes it ~3.3 V"],
        ["35", "ZMPT101B OUT (light / mains)", "Module OUT ; module VCC -> 3V3 ; GND -> GND", "ADC1. Light ON above 60 mV RMS"],
        ["34", "Battery voltage", "Batt+ -> 100k -> GPIO 34 ; GPIO 34 -> 22k -> GND (+100 nF)", "ADC1. 14.7 V -> 2.65 V on the pin"],
        ["39 (VN)", "Soil moisture (capacitive v1.2 / v2.0)", "AOUT -> GPIO 39 ; VCC -> 3V3 ; GND -> GND ; GPIO 39 -> 100k -> GND",
         "ADC1, input only. Power it from 3.3 V. The 100k makes 'no sensor' read 0 V. Calibrate dry / wet on the dashboard"],
    ], w4),
    group_table("Power", G["power"], [
        ["Pin", "Use", "Connect to", "Notes"],
        ["VIN (5V)", "Board supply", "Buck converter 5 V out", "Set the buck to 5.1 V before connecting"],
        ["3V3", "3.3 V out", "ZMPT101B VCC, soil moisture sensor VCC", "Max ~500 mA total from the board regulator"],
        ["GND", "Common ground", "Buck GND, relay GND, all sensor GND, battery -", "Everything must share one ground"],
    ], w4),
]

story += [KeepTogether([
    Paragraph("2. Pins not to use", H2),
    table([
        ["GPIO", "Why"],
        ["0, 2, 5, 12, 15", "Boot strapping pins - a relay or sensor here can stop the board booting (2 also drives the blue on-board LED)"],
        ["1 (TX), 3 (RX)", "USB serial: used for uploading and the Serial Monitor"],
        ["6 - 11", "Connected to the flash chip inside the module (not on the header)"],
        ["ADC2 pins (0, 2, 4, 12-15, 25-27)", "Their analog read does not work while WiFi is on. That's why all analog sensors are on ADC1 (32-39). Using 4 and 25-27 as digital pins is fine."],
        ["34, 35, 36, 39", "Input only - fine for sensors, can't drive a relay or LED"],
    ], [120, W - 120]),
    Spacer(1, 4),
    Paragraph("Free pins for later: 13, 14, 21, 22 (21/22 = I2C if you add a display or current sensor). All ADC1 inputs are now used.", SM),
])]

story += [
    PageBreak(),
    Paragraph("3. LED test vs. real relays", H2),
    Paragraph("While testing with plain LEDs on the output pins:", P),
    led_diag(),
    Spacer(1, 4),
    Paragraph("When the Electrobot relay modules are connected:", P),
    relay_diag(),
    Spacer(1, 6),
    note("<b>Change <font face='Courier'>RELAY_ATTACHED_LIGHT</font> and <font face='Courier'>RELAY_ATTACHED_PUMP</font> before connecting relays.</b> "
         "Set <font face='Courier'>RELAY_ATTACHED_LIGHT</font> for the light relay module (outputs 1-4) and <font face='Courier'>RELAY_ATTACHED_PUMP</font> "
         "for the pump relay module (outputs 5-8). The Electrobot relay board switches ON when its input is LOW. Leaving one on "
         "<font face='Courier'>false</font> with its relays connected runs those outputs backwards: ON when the dashboard shows OFF. "
         "Set it to <font face='Courier'>true</font> and upload again.",
         RED_L, colors.HexColor("#c2392f")),
    Paragraph("4. Config.h - the pin settings", H2),
    Preformatted(config_snippet(), CODE),
    Spacer(1, 6),
    Paragraph("5. Quick check after wiring", H2),
]
for i, s in enumerate([
    "Upload the firmware and open the Serial Monitor at 115200 baud: each channel prints its GPIO and mode.",
    "WiFi LED (18) and MQTT LED (19) turn on once the board connects.",
    "Toggle each light and pump on the dashboard - the matching LED / relay follows.",
    "Light card shows ON with mains connected to the ZMPT101B and OFF when unplugged.",
    "Tank card shows a distance; hold your hand 30-50 cm under the sensor to test.",
    "Soil card shows mV: note it in dry soil (or air) and in a glass of water, enter both under Water settings -> Soil moisture.",
    "Battery card voltage matches a multimeter on the battery (else set BATTERY_CALIBRATION).",
]):
    story.append(Paragraph(f"{i + 1}. {s}", P))

doc = SimpleDocTemplate(str(OUT), pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
                        title="AJ Farm Pilot M1 - ESP32 Pin Map", author="AJ Farm Pilot")
doc.build(story, onFirstPage=on_page, onLaterPages=on_page)
print(f"ok - {OUT}")
