#include "ChannelService.h"
#include <Preferences.h>
#include "TimeService.h"
#include "../utils/Logger.h"
#include "../utils/JsonUtil.h"

static const uint8_t PINS[CHANNEL_COUNT] = CHANNEL_PINS;
static const char* PREF_NS = "ajf-ch";

static String hhmm(uint16_t m) {
  char b[6];
  snprintf(b, sizeof(b), "%02u:%02u", m / 60, m % 60);
  return String(b);
}

// ---------- setup ----------

void ChannelService::begin() {
  for (uint8_t i = 0; i < CHANNEL_COUNT; i++) {
    Channel& c = _ch[i];
    c.id = i + 1;
    c.pin = PINS[i];
    c.name = "Slot " + String(c.id);
    pinMode(c.pin, OUTPUT);
    digitalWrite(c.pin, LOW);
    load(c);
    if (c.mode == ChannelMode::Manual) write(c, c.manualOn, "restored");
    LOG("CH", "Slot %u (GPIO %u) '%s' mode=%s windows=%u", c.id, c.pin, c.name.c_str(),
        c.mode == ChannelMode::Manual ? "manual" : "schedule", c.windowCount);
  }
}

// ---------- runtime ----------

void ChannelService::loop() {
  if (millis() - _lastEval < 1000) return;
  _lastEval = millis();

  struct tm t;
  if (!TimeService::now(t)) return;   // no clock yet: leave schedule outputs as they are

  for (auto& c : _ch) {
    if (c.mode != ChannelMode::Schedule) continue;
    bool want = scheduleWants(c, t);
    if (want != c.on) write(c, want, "schedule");
  }
}

bool ChannelService::scheduleWants(const Channel& c, const struct tm& t) const {
  uint16_t now = t.tm_hour * 60 + t.tm_min;
  uint8_t today = 1 << t.tm_wday;
  uint8_t yesterday = 1 << ((t.tm_wday + 6) % 7);

  for (uint8_t i = 0; i < c.windowCount; i++) {
    const ScheduleWindow& w = c.windows[i];
    if (w.onMin == w.offMin) continue;
    if (w.onMin < w.offMin) {
      if ((w.days & today) && now >= w.onMin && now < w.offMin) return true;
    } else {
      // runs past midnight: started today, or started yesterday and not finished
      if ((w.days & today) && now >= w.onMin) return true;
      if ((w.days & yesterday) && now < w.offMin) return true;
    }
  }
  return false;
}

void ChannelService::write(Channel& c, bool on, const char* why) {
  bool changed = c.on != on;
  c.on = on;
  digitalWrite(c.pin, on ? HIGH : LOW);
  if (changed) {
    LOG("CH", "Slot %u (GPIO %u) -> %s (%s)", c.id, c.pin, on ? "ON" : "OFF", why);
    if (_onChange) _onChange(c);
  }
}

Channel* ChannelService::find(uint8_t id) {
  if (id < 1 || id > CHANNEL_COUNT) return nullptr;
  return &_ch[id - 1];
}

int ChannelService::onCount() const {
  int n = 0;
  for (auto& c : _ch) n += c.on ? 1 : 0;
  return n;
}

// ---------- commands ----------

bool ChannelService::manual(uint8_t id, const String& raw, String& err) {
  Channel* c = find(id);
  if (!c) { err = "no such slot"; return false; }
  if (c->mode != ChannelMode::Manual) { err = "slot is in schedule mode"; return false; }

  String cmd = raw;
  cmd.trim();
  cmd.toUpperCase();
  bool on;
  if (cmd == "ON" || cmd == "1") on = true;
  else if (cmd == "OFF" || cmd == "0") on = false;
  else if (cmd == "TOGGLE") on = !c->on;
  else { err = "unknown command"; return false; }

  c->manualOn = on;
  save(*c);
  write(*c, on, "manual");
  return true;
}

bool ChannelService::configure(uint8_t id, const String& payload, String& err) {
  Channel* c = find(id);
  if (!c) { err = "no such slot"; return false; }

  Channel next = *c;   // apply to a copy, commit only if everything parses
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
    String key = part.substring(0, eq);
    String val = part.substring(eq + 1);
    key.trim();
    val.trim();

    if (key == "mode") {
      if (val == "manual") next.mode = ChannelMode::Manual;
      else if (val == "schedule") next.mode = ChannelMode::Schedule;
      else { err = "mode must be manual or schedule"; return false; }
    } else if (key == "name") {
      if (val.length() > 24) val = val.substring(0, 24);
      next.name = val.length() ? val : "Slot " + String(id);
    } else if (key == "windows") {
      if (!parseWindows(val, next, err)) return false;
    } else {
      err = "unknown key: " + key;
      return false;
    }
  }

  bool modeChanged = next.mode != c->mode;
  *c = next;
  save(*c);
  LOG("CH", "Slot %u configured: mode=%s name='%s' windows=%u", c->id,
      c->mode == ChannelMode::Manual ? "manual" : "schedule", c->name.c_str(), c->windowCount);

  if (c->mode == ChannelMode::Manual && modeChanged) {
    // Switching to manual keeps the output as it is right now
    c->manualOn = c->on;
    save(*c);
  }
  _lastEval = 0;          // re-evaluate schedule right away
  if (_onChange) _onChange(*c);
  return true;
}

bool ChannelService::parseWindows(const String& list, Channel& c, String& err) {
  c.windowCount = 0;
  int start = 0;
  while (start < (int)list.length()) {
    int end = list.indexOf(',', start);
    if (end < 0) end = list.length();
    String w = list.substring(start, end);
    w.trim();
    start = end + 1;
    if (!w.length()) continue;

    if (c.windowCount >= CHANNEL_MAX_WINDOWS) { err = "max " + String(CHANNEL_MAX_WINDOWS) + " windows"; return false; }
    int h1, m1, h2, m2, days;
    if (sscanf(w.c_str(), "%d:%d-%d:%d/%d", &h1, &m1, &h2, &m2, &days) != 5 ||
        h1 < 0 || h1 > 23 || m1 < 0 || m1 > 59 || h2 < 0 || h2 > 23 || m2 < 0 || m2 > 59 ||
        days < 1 || days > 127) {
      err = "bad window: " + w;
      return false;
    }
    c.windows[c.windowCount++] = { (uint16_t)(h1 * 60 + m1), (uint16_t)(h2 * 60 + m2), (uint8_t)days };
  }
  return true;
}

// ---------- persistence ----------

String ChannelService::serialize(const Channel& c) const {
  String s = "mode=";
  s += c.mode == ChannelMode::Manual ? "manual" : "schedule";
  s += ";name=" + c.name + ";windows=";
  for (uint8_t i = 0; i < c.windowCount; i++) {
    if (i) s += ",";
    s += hhmm(c.windows[i].onMin) + "-" + hhmm(c.windows[i].offMin) + "/" + String(c.windows[i].days);
  }
  return s;
}

void ChannelService::save(const Channel& c) {
  Preferences p;
  if (!p.begin(PREF_NS, false)) return;
  p.putString(("c" + String(c.id)).c_str(), serialize(c));
  p.putBool(("m" + String(c.id)).c_str(), c.manualOn);
  p.end();
}

void ChannelService::load(Channel& c) {
  Preferences p;
  if (!p.begin(PREF_NS, true)) return;   // nothing saved yet
  String cfg = p.getString(("c" + String(c.id)).c_str(), "");
  c.manualOn = p.getBool(("m" + String(c.id)).c_str(), false);
  p.end();
  if (!cfg.length()) return;

  // Re-use the same parser as MQTT config
  Channel tmp = c;
  String err;
  int start = 0;
  while (start <= (int)cfg.length()) {
    int end = cfg.indexOf(';', start);
    if (end < 0) end = cfg.length();
    String part = cfg.substring(start, end);
    start = end + 1;
    int eq = part.indexOf('=');
    if (eq < 0) continue;
    String key = part.substring(0, eq), val = part.substring(eq + 1);
    if (key == "mode") tmp.mode = val == "schedule" ? ChannelMode::Schedule : ChannelMode::Manual;
    else if (key == "name" && val.length()) tmp.name = val;
    else if (key == "windows" && !parseWindows(val, tmp, err)) tmp.windowCount = 0;
  }
  c.mode = tmp.mode;
  c.name = tmp.name;
  c.windowCount = tmp.windowCount;
  memcpy(c.windows, tmp.windows, sizeof(c.windows));
}

// ---------- reporting ----------

String ChannelService::toJson() const {
  String j = "[";
  for (uint8_t i = 0; i < CHANNEL_COUNT; i++) {
    const Channel& c = _ch[i];
    if (i) j += ",";
    j += "{\"id\":" + String(c.id);
    j += ",\"pin\":" + String(c.pin);
    j += ",\"name\":\"" + jsonEscape(c.name) + "\"";
    j += ",\"state\":\"" + String(c.on ? "ON" : "OFF") + "\"";
    j += ",\"mode\":\"" + String(c.mode == ChannelMode::Manual ? "manual" : "schedule") + "\"";
    j += ",\"windows\":[";
    for (uint8_t k = 0; k < c.windowCount; k++) {
      if (k) j += ",";
      j += "{\"on\":\"" + hhmm(c.windows[k].onMin) + "\",\"off\":\"" + hhmm(c.windows[k].offMin) +
           "\",\"days\":" + String(c.windows[k].days) + "}";
    }
    j += "]}";
  }
  j += "]";
  return j;
}
