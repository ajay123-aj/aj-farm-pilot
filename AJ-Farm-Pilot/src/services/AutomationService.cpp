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

long AutomationService::restLeftSec() const {
  if (!_restUntil) return 0;
  long left = (long)(_restUntil - millis());
  return left > 0 ? (left + 999) / 1000 : 0;
}

void AutomationService::apply(const Channel& c, bool& want, String& block) {
  block = "";
  if (c.kind == ChannelKind::Light) return;

  int level = _tank.percent();   // -1 = no reading

  if (c.kind == ChannelKind::Fill) {
    if (_restUntil && (long)(millis() - _restUntil) >= 0) _restUntil = 0;
    // Max run time: stop and rest
    if (c.on && _s.fillMaxMin && millis() - c.onSince >= _s.fillMaxMin * 60000UL) {
      _restUntil = millis() + _s.fillRestMin * 60000UL;
      if (!_restUntil) _restUntil = 1;
      _fillLevelWant = false;
      LOG("AUTO", "Fill pump ran %u min - resting %u min", _s.fillMaxMin, _s.fillRestMin);
    }

    if (c.mode == ChannelMode::Level) {
      if (level < 0) {
        _fillLevelWant = false;
        want = false;
        block = _psActive && !_s.bypass ? "power-saving" : "no-sensor";
        return;
      }
      if (level <= _s.fillStart) _fillLevelWant = true;
      if (level >= _s.fillStop) _fillLevelWant = false;
      want = _fillLevelWant;
    }
    if (!_s.bypass && level >= 0 && level >= _s.fillStop) block = "tank-full";
    else if (_restUntil) block = "rest";
  } else if (c.kind == ChannelKind::Drip) {
    if (!_s.bypass && level >= 0 && level < _s.dryRun) block = "tank-empty";
  }

  if (_psActive && !_s.bypass) block = "power-saving";   // most important reason wins
}

// ---------- settings ----------

bool AutomationService::configure(const String& payload, String& err) {
  AutoSettings s = _s;
  if (!parse(payload, s, err)) return false;
  _s = s;
  _tank.calibrate(_s.tankEmptyCm, _s.tankFullCm, _s.tankLitres);
  _restUntil = 0;   // saving settings clears a fill-pump rest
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
    auto mins = [&](uint16_t& out) {
      if (v < 0 || v > 1440) { err = k + " must be 0-1440"; return false; }
      out = v;
      return true;
    };

    bool ok = true;
    if (k == "ps") s.psEnabled = v != 0;
    else if (k == "psLimit") ok = pct(s.psLimit);
    else if (k == "psResume") ok = pct(s.psResume);
    else if (k == "fillStart") ok = pct(s.fillStart);
    else if (k == "fillStop") ok = pct(s.fillStop);
    else if (k == "dryRun") ok = pct(s.dryRun);
    else if (k == "tankEmpty") ok = cm(s.tankEmptyCm);
    else if (k == "tankFull") ok = cm(s.tankFullCm);
    else if (k == "fillMax") ok = mins(s.fillMaxMin);
    else if (k == "fillRest") ok = mins(s.fillRestMin);
    else if (k == "bypass") s.bypass = v != 0;
    else if (k == "tankL") {
      if (v < 0 || v > 1000000) { err = "tankL out of range"; return false; }
      s.tankLitres = v;
    } else { err = "unknown key: " + k; return false; }
    if (!ok) return false;
  }
  if (s.psResume < s.psLimit) { err = "psResume must be >= psLimit"; return false; }
  if (s.fillStart >= s.fillStop) { err = "fillStart must be below fillStop"; return false; }
  if (s.tankFullCm >= s.tankEmptyCm) { err = "tankFull must be smaller than tankEmpty"; return false; }
  return true;
}

String AutomationService::serialize(const AutoSettings& s) const {
  return "ps=" + String(s.psEnabled ? 1 : 0) + ";psLimit=" + String(s.psLimit) + ";psResume=" + String(s.psResume) +
         ";tankEmpty=" + String(s.tankEmptyCm) + ";tankFull=" + String(s.tankFullCm) + ";tankL=" + String(s.tankLitres) +
         ";fillStart=" + String(s.fillStart) + ";fillStop=" + String(s.fillStop) + ";dryRun=" + String(s.dryRun) +
         ";fillMax=" + String(s.fillMaxMin) + ";fillRest=" + String(s.fillRestMin) +
         ";bypass=" + String(s.bypass ? 1 : 0);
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
  j += "\"fill\":{\"start\":" + String(_s.fillStart) + ",\"stop\":" + String(_s.fillStop) +
       ",\"maxMin\":" + String(_s.fillMaxMin) + ",\"restMin\":" + String(_s.fillRestMin) +
       ",\"restLeftSec\":" + String(restLeftSec()) + "},";
  j += "\"drip\":{\"dryRun\":" + String(_s.dryRun) + "},";
  j += "\"bypass\":" + String(_s.bypass ? "true" : "false");
  j += "}";
  return j;
}
