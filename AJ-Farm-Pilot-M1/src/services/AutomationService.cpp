#include "AutomationService.h"
#include <Preferences.h>
#include "../utils/Logger.h"

static const char* PREF_NS = "ajf-auto";

void AutomationService::begin() {
  Preferences p;
  if (p.begin(PREF_NS, true)) {
    String saved = p.getString("cfg", "");
    p.end();
    AutoSettings s = _s;
    String err;
    if (saved.length() && parse(saved, s, err)) _s = s;
    else if (saved.length()) LOG("AUTO", "Saved settings unreadable (%s), using defaults", err.c_str());
  }
  _tank.calibrate(_s.tankEmptyCm, _s.tankFullCm, _s.tankLitres);
  _soil.calibrate(_s.soilDryMv, _s.soilWetMv);
  LOG("AUTO", "%s", serialize(_s).c_str());
}

void AutomationService::loop() {
  bool was = _psActive;
  if (!_s.psEnabled || !_bat.present()) {
    _psActive = false;
  } else {
    int pct = _bat.percent();
    if (charging()) _psActive = false;
    else if (pct <= _s.psLimit) _psActive = true;
    else if (pct >= _s.psResume) _psActive = false;
  }
  if (was != _psActive) {
    LOG("AUTO", "Power saving %s (battery %d%%)", _psActive ? "ON - pumps blocked" : "OFF", _bat.percent());
  }
}

void AutomationService::apply(Channel& c, bool& want, String& block) {
  block = "";
  if (c.kind != ChannelKind::Pump) return;

  bool useSensor = c.sensor == WaterSensor::Tank;
  int level = useSensor ? _tank.percent() : -1;   // -1 = no reading / sensor not used
  int moist = c.soil ? _soil.percent() : -1;      // -1 = no reading / soil sensor not used

  if (c.restUntil && (long)(millis() - c.restUntil) >= 0) c.restUntil = 0;
  // Max run time: stop and rest
  if (c.on && c.maxRunMin && millis() - c.onSince >= c.maxRunMin * 60000UL) {
    c.restUntil = millis() + c.restMin * 60000UL;
    if (!c.restUntil) c.restUntil = 1;
    c.levelWant = false;
    c.soilWant = false;
    LOG("AUTO", "Ch %u ran %u min - resting %u min", c.id, c.maxRunMin, c.restMin);
  }

  if (c.mode == ChannelMode::Level) {
    if (level < 0) {
      c.levelWant = false;
      want = false;
      block = _psActive && !_s.bypass ? "power-saving" : "no-sensor";
      return;
    }
    if (level <= c.levelStart) c.levelWant = true;
    if (level >= c.highStop) c.levelWant = false;
    want = c.levelWant;
  } else {
    c.levelWant = false;
  }

  if (c.mode == ChannelMode::Moisture) {
    if (moist < 0) {
      c.soilWant = false;
      want = false;
      block = _psActive && !_s.bypass ? "power-saving" : "no-soil-sensor";
      return;
    }
    if (moist <= c.soilDry) c.soilWant = true;
    if (moist >= c.soilWet) c.soilWant = false;
    want = c.soilWant;
  } else {
    c.soilWant = false;
  }

  // Schedule: skip watering while the soil is wet (with hysteresis so it does not flap)
  if (c.mode == ChannelMode::Schedule && moist >= 0) {
    if (moist >= c.soilWet) c.soilHeld = true;
    else if (moist + SOIL_HYST <= c.soilWet) c.soilHeld = false;
  } else {
    c.soilHeld = false;
  }

  if (!_s.bypass && level >= 0 && c.highStop < 100 && level >= c.highStop) block = "tank-full";
  else if (!_s.bypass && level >= 0 && c.lowStop && level < c.lowStop) block = "tank-empty";
  else if (!_s.bypass && want && c.soilHeld) block = "soil-wet";
  else if (c.restUntil) block = "rest";

  if (_psActive && !_s.bypass) block = "power-saving";   // most important reason wins
}

// ---------- settings ----------

bool AutomationService::configure(const String& payload, String& err) {
  AutoSettings s = _s;
  if (!parse(payload, s, err)) return false;
  _s = s;
  _tank.calibrate(_s.tankEmptyCm, _s.tankFullCm, _s.tankLitres);
  _soil.calibrate(_s.soilDryMv, _s.soilWetMv);
  save();
  loop();
  LOG("AUTO", "Configured: %s", serialize(_s).c_str());
  return true;
}

bool AutomationService::parse(const String& payload, AutoSettings& s, String& err) const {
  int start = 0;
  while (start <= (int)payload.length()) {
    int end = payload.indexOf(';', start);
    if (end < 0) end = payload.length();
    String part = payload.substring(start, end);
    part.trim();
    start = end + 1;
    if (!part.length()) continue;
    int eq = part.indexOf('=');
    if (eq < 0) { err = "bad item: " + part; return false; }
    String k = part.substring(0, eq);
    long v = part.substring(eq + 1).toInt();

    auto pct = [&](uint8_t& out) {
      if (v < 0 || v > 100) { err = k + " must be 0-100"; return false; }
      out = v;
      return true;
    };
    auto cm = [&](uint16_t& out) {
      if (v < TANK_MIN_CM || v > TANK_MAX_CM) { err = k + " out of range"; return false; }
      out = v;
      return true;
    };

    bool ok = true;
    if (k == "ps") s.psEnabled = v != 0;
    else if (k == "psLimit") ok = pct(s.psLimit);
    else if (k == "psResume") ok = pct(s.psResume);
    else if (k == "fillStart" || k == "fillStop" || k == "dryRun" || k == "fillMax" || k == "fillRest") {
      // firmware 2.1 settings: per pump now (ChannelService), ignored here
    }
    else if (k == "tankEmpty") ok = cm(s.tankEmptyCm);
    else if (k == "tankFull") ok = cm(s.tankFullCm);
    else if (k == "bypass") s.bypass = v != 0;
    else if (k == "soilDryMv" || k == "soilWetMv") {
      if (v < 0 || v > 3300) { err = k + " must be 0-3300"; return false; }
      (k == "soilDryMv" ? s.soilDryMv : s.soilWetMv) = v;
    }
    else if (k == "tankL") {
      if (v < 0 || v > 1000000) { err = "tankL out of range"; return false; }
      s.tankLitres = v;
    } else { err = "unknown key: " + k; return false; }
    if (!ok) return false;
  }
  if (s.psResume < s.psLimit) { err = "psResume must be >= psLimit"; return false; }
  if (s.tankFullCm >= s.tankEmptyCm) { err = "tankFull must be smaller than tankEmpty"; return false; }
  if (abs((int)s.soilDryMv - (int)s.soilWetMv) < 200) { err = "soilDryMv and soilWetMv must be at least 200 mV apart"; return false; }
  return true;
}

String AutomationService::serialize(const AutoSettings& s) const {
  return "ps=" + String(s.psEnabled ? 1 : 0) + ";psLimit=" + String(s.psLimit) + ";psResume=" + String(s.psResume) +
         ";tankEmpty=" + String(s.tankEmptyCm) + ";tankFull=" + String(s.tankFullCm) + ";tankL=" + String(s.tankLitres) +
         ";bypass=" + String(s.bypass ? 1 : 0) + ";soilDryMv=" + String(s.soilDryMv) + ";soilWetMv=" + String(s.soilWetMv);
}

void AutomationService::save() {
  Preferences p;
  if (!p.begin(PREF_NS, false)) return;
  p.putString("cfg", serialize(_s));
  p.end();
}

String AutomationService::toJson() const {
  String j = "{";
  j += "\"powerSaving\":{\"enabled\":" + String(_s.psEnabled ? "true" : "false") +
       ",\"active\":" + String(_psActive ? "true" : "false") +
       ",\"limit\":" + String(_s.psLimit) + ",\"resume\":" + String(_s.psResume) + "},";
  j += "\"tank\":{\"emptyCm\":" + String(_s.tankEmptyCm) + ",\"fullCm\":" + String(_s.tankFullCm) +
       ",\"litres\":" + String(_s.tankLitres) + "},";
  j += "\"soil\":{\"dryMv\":" + String(_s.soilDryMv) + ",\"wetMv\":" + String(_s.soilWetMv) + "},";
  j += "\"bypass\":" + String(_s.bypass ? "true" : "false");
  j += "}";
  return j;
}
