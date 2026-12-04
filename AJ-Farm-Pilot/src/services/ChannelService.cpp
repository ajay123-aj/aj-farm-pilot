#include "ChannelService.h"
#include <Preferences.h>
#include "TimeService.h"
#include "../utils/Logger.h"
#include "../utils/JsonUtil.h"

static const uint8_t PINS[CHANNEL_COUNT] = CHANNEL_PINS;
static const char* PREF_NS = "ajf-ch";

static ChannelKind kindOf(uint8_t id) {
  if (id == CHANNEL_DRIP_ID) return ChannelKind::Drip;
  if (id == CHANNEL_FILL_ID) return ChannelKind::Fill;
  return ChannelKind::Light;
}

static const char* kindName(ChannelKind k) {
  return k == ChannelKind::Drip ? "drip" : k == ChannelKind::Fill ? "fill" : "light";
}

static const char* modeName(ChannelMode m) {
  return m == ChannelMode::Manual ? "manual" : m == ChannelMode::Schedule ? "schedule" : "level";
}

static inline uint8_t level(bool on) {
  return (on ^ RELAY_ACTIVE_LOW) ? HIGH : LOW;
}

String ChannelService::defaultName(uint8_t id) {
  if (id == CHANNEL_DRIP_ID) return "Drip pump";
  if (id == CHANNEL_FILL_ID) return "Tank fill pump";
  return "Light " + String(id);
}

static String hhmm(uint16_t m) {
  char b[6];
  snprintf(b, sizeof(b), "%02u:%02u", m / 60, m % 60);
  return String(b);
}

static String ymd(uint32_t d) {   // 20261201 -> "2026-12-01"
  char b[11];
  snprintf(b, sizeof(b), "%04lu-%02lu-%02lu", (unsigned long)(d / 10000), (unsigned long)(d / 100 % 100), (unsigned long)(d % 100));
  return String(b);
}

static bool parseHHMM(const String& s, uint16_t& out) {
  int h, m;
  if (sscanf(s.c_str(), "%d:%d", &h, &m) != 2 || h < 0 || h > 23 || m < 0 || m > 59) return false;
  out = h * 60 + m;
  return true;
}

static bool parseDate(const String& s, uint32_t& out) {   // "" -> 0 (no limit)
  if (!s.length()) { out = 0; return true; }
  int y, mo, d;
  if (sscanf(s.c_str(), "%d-%d-%d", &y, &mo, &d) != 3 || y < 2020 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  out = y * 10000 + mo * 100 + d;
  return true;
}

static uint32_t dateOf(const struct tm& t) {
  return (t.tm_year + 1900) * 10000 + (t.tm_mon + 1) * 100 + t.tm_mday;
}

// Split "a|b|c" into up to n fields
static int splitFields(const String& s, char sep, String* out, int n) {
  int count = 0, start = 0;
  while (count < n) {
    int end = s.indexOf(sep, start);
    if (end < 0) { out[count++] = s.substring(start); break; }
    out[count++] = s.substring(start, end);
    start = end + 1;
  }
  return count;
}

// ---------- setup ----------

void ChannelService::begin() {
  for (uint8_t i = 0; i < CHANNEL_COUNT; i++) {
    Channel& c = _ch[i];
    c.id = i + 1;
    c.pin = PINS[i];
    c.kind = kindOf(c.id);
    c.name = defaultName(c.id);
    digitalWrite(c.pin, level(false));   // set the OFF level first so the relay does not click at boot
    pinMode(c.pin, OUTPUT);
    load(c);
    if (c.mode == ChannelMode::Level && c.kind != ChannelKind::Fill) c.mode = ChannelMode::Manual;
    // Pumps never restart by themselves after a reboot in manual mode
    if (c.kind != ChannelKind::Light && c.mode == ChannelMode::Manual) c.manualOn = false;
    LOG("CH", "Ch %u (GPIO %u) '%s' %s mode=%s rules=%u", c.id, c.pin, c.name.c_str(),
        kindName(c.kind), modeName(c.mode), c.ruleCount);
  }
}

// ---------- runtime ----------

void ChannelService::loop() {
  if (millis() - _lastEval < 1000) return;
  _lastEval = millis();

  bool clockOk = TimeService::synced();
  time_t now = time(nullptr);
  for (auto& c : _ch) evaluate(c, clockOk, now);
}

void ChannelService::evaluate(Channel& c, bool clockOk, time_t now) {
  bool want = c.want;
  if (c.mode == ChannelMode::Manual) want = c.manualOn;
  else if (c.mode == ChannelMode::Schedule && clockOk) want = scheduleWants(c, now);
  // (schedule without a clock: keep the last wish)

  String block;
  if (_policy) _policy(c, want, block);   // level mode sets `want` here

  bool notify = want != c.want || block != c.block;
  c.want = want;
  c.block = block;

  if (block.length() && c.mode == ChannelMode::Manual && c.manualOn) {
    // A manual pump that gets blocked stays off afterwards; it is not restarted by surprise
    c.manualOn = false;
    c.want = false;
    save(c);
  }

  bool on = c.want && !block.length();
  if (on != c.on) {
    write(c, on, block.length() ? block.c_str() : modeName(c.mode));   // write() notifies
  } else if (notify && _onChange) {
    _onChange(c);
  }
}

bool ChannelService::scheduleWants(const Channel& c, time_t now) const {
  struct tm t, y;
  localtime_r(&now, &t);
  time_t yNow = now - 86400;
  localtime_r(&yNow, &y);
  uint16_t minute = t.tm_hour * 60 + t.tm_min;
  uint8_t today = 1 << t.tm_wday, yesterday = 1 << y.tm_wday;
  uint32_t todayDate = dateOf(t), yDate = dateOf(y);

  for (uint8_t i = 0; i < c.ruleCount; i++) {
    const ScheduleRule& r = c.rules[i];
    switch (r.type) {
      case RuleType::Daily: {
        auto inRange = [&](uint32_t d) {
          return (!r.fromDate || d >= r.fromDate) && (!r.toDate || d <= r.toDate);
        };
        if (r.onMin == r.offMin) break;
        if (r.onMin < r.offMin) {
          if ((r.days & today) && inRange(todayDate) && minute >= r.onMin && minute < r.offMin) return true;
        } else {   // runs past midnight
          if ((r.days & today) && inRange(todayDate) && minute >= r.onMin) return true;
          if ((r.days & yesterday) && inRange(yDate) && minute < r.offMin) return true;
        }
        break;
      }
      case RuleType::Once:
        if (now >= r.start && now < r.end) return true;
        break;
      case RuleType::Cycle:
        if (now >= r.start && (!r.end || now < r.end) && r.period &&
            (uint32_t)((now - r.start) % r.period) < r.onSec) return true;
        break;
    }
  }
  return false;
}

void ChannelService::write(Channel& c, bool on, const char* why) {
  bool changed = c.on != on;
  if (on && !c.on) c.onSince = millis();
  c.on = on;
  digitalWrite(c.pin, level(on));
  if (changed) {
    LOG("CH", "Ch %u (GPIO %u) -> %s (%s)", c.id, c.pin, on ? "ON" : "OFF", why);
    if (_onChange) _onChange(c);
  }
}

Channel* ChannelService::find(uint8_t id) {
  if (id < 1 || id > CHANNEL_COUNT) return nullptr;
  return &_ch[id - 1];
}

// ---------- commands ----------

bool ChannelService::manual(uint8_t id, const String& raw, String& err) {
  Channel* c = find(id);
  if (!c) { err = "no such slot"; return false; }
  if (c->mode != ChannelMode::Manual) { err = "channel is not in manual mode"; return false; }

  String cmd = raw;
  cmd.trim();
  cmd.toUpperCase();
  bool on;
  if (cmd == "ON" || cmd == "1") on = true;
  else if (cmd == "OFF" || cmd == "0") on = false;
  else if (cmd == "TOGGLE") on = !c->on;
  else { err = "unknown command"; return false; }

  if (on && c->block.length()) { err = "blocked: " + c->block; return false; }

  c->manualOn = on;
  save(*c);
  evaluate(*c, TimeService::synced(), time(nullptr));
  return true;
}

bool ChannelService::configure(uint8_t id, const String& payload, String& err) {
  Channel* c = find(id);
  if (!c) { err = "no such slot"; return false; }

  Channel next = *c;   // apply to a copy, commit only if everything parses
  if (!parseConfig(payload, next, err)) return false;
  if (next.mode == ChannelMode::Level && next.kind != ChannelKind::Fill) { err = "level mode is only for the tank-fill pump"; return false; }

  bool toManual = next.mode == ChannelMode::Manual && c->mode != ChannelMode::Manual;
  *c = next;
  if (toManual) c->manualOn = c->on;   // switching to manual keeps the output as it is right now
  save(*c);
  LOG("CH", "Ch %u configured: mode=%s name='%s' rules=%u", c->id, modeName(c->mode), c->name.c_str(), c->ruleCount);

  _lastEval = 0;          // re-evaluate schedule right away
  if (_onChange) _onChange(*c);
  return true;
}

// ---------- parsing ----------

bool ChannelService::parseConfig(const String& payload, Channel& c, String& err) const {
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
      if (val == "manual") c.mode = ChannelMode::Manual;
      else if (val == "schedule") c.mode = ChannelMode::Schedule;
      else if (val == "level") c.mode = ChannelMode::Level;
      else { err = "mode must be manual, schedule or level"; return false; }
    } else if (key == "name") {
      if (val.length() > 24) val = val.substring(0, 24);
      c.name = val.length() ? val : defaultName(c.id);
    } else if (key == "rules") {
      if (!parseRules(val, c, err)) return false;
    } else if (key == "windows") {
      if (!parseLegacyWindows(val, c)) { err = "bad windows"; return false; }
    } else {
      err = "unknown key: " + key;
      return false;
    }
  }
  return true;
}

bool ChannelService::parseRules(const String& list, Channel& c, String& err) const {
  c.ruleCount = 0;
  int start = 0;
  while (start < (int)list.length()) {
    int end = list.indexOf(',', start);
    if (end < 0) end = list.length();
    String item = list.substring(start, end);
    item.trim();
    start = end + 1;
    if (!item.length()) continue;
    if (c.ruleCount >= CHANNEL_MAX_RULES) { err = "max " + String(CHANNEL_MAX_RULES) + " rules"; return false; }
    ScheduleRule r;
    if (!parseRule(item, r, err)) return false;
    c.rules[c.ruleCount++] = r;
  }
  return true;
}

bool ChannelService::parseRule(const String& item, ScheduleRule& r, String& err) const {
  String f[6];
  int n = splitFields(item, '|', f, 6);
  err = "bad rule: " + item;

  if (f[0] == "d" && n == 6) {
    r.type = RuleType::Daily;
    int days = f[3].toInt();
    if (!parseHHMM(f[1], r.onMin) || !parseHHMM(f[2], r.offMin) || r.onMin == r.offMin) return false;
    if (days < 1 || days > 127) return false;
    r.days = days;
    if (!parseDate(f[4], r.fromDate) || !parseDate(f[5], r.toDate)) return false;
    if (r.fromDate && r.toDate && r.fromDate > r.toDate) return false;
  } else if (f[0] == "o" && n == 3) {
    r.type = RuleType::Once;
    r.start = TimeService::parseLocal(f[1]);
    r.end = TimeService::parseLocal(f[2]);
    if (!r.start || !r.end || r.end <= r.start) return false;
  } else if (f[0] == "c" && n == 5) {
    r.type = RuleType::Cycle;
    r.start = TimeService::parseLocal(f[1]);
    long period = f[2].toInt(), onSec = f[3].toInt();
    if (!r.start || period < 2 || onSec < 1 || onSec >= period) return false;
    r.period = period;
    r.onSec = onSec;
    if (f[4].length()) {
      r.end = TimeService::parseLocal(f[4]);
      if (!r.end || r.end <= r.start) return false;
    } else {
      r.end = 0;
    }
  } else {
    return false;
  }
  err = "";
  return true;
}

bool ChannelService::parseLegacyWindows(const String& list, Channel& c) const {
  // v1.3 format: "06:00-06:30/127,18:00-18:20/62"
  c.ruleCount = 0;
  int start = 0;
  while (start < (int)list.length() && c.ruleCount < CHANNEL_MAX_RULES) {
    int end = list.indexOf(',', start);
    if (end < 0) end = list.length();
    String w = list.substring(start, end);
    start = end + 1;
    int h1, m1, h2, m2, days;
    if (sscanf(w.c_str(), "%d:%d-%d:%d/%d", &h1, &m1, &h2, &m2, &days) != 5) continue;
    ScheduleRule r;
    r.type = RuleType::Daily;
    r.onMin = h1 * 60 + m1;
    r.offMin = h2 * 60 + m2;
    r.days = days;
    c.rules[c.ruleCount++] = r;
  }
  return true;
}

// ---------- persistence ----------

String ChannelService::ruleToWire(const ScheduleRule& r) const {
  switch (r.type) {
    case RuleType::Daily:
      return "d|" + hhmm(r.onMin) + "|" + hhmm(r.offMin) + "|" + String(r.days) + "|" +
             (r.fromDate ? ymd(r.fromDate) : "") + "|" + (r.toDate ? ymd(r.toDate) : "");
    case RuleType::Once:
      return "o|" + TimeService::formatLocal(r.start) + "|" + TimeService::formatLocal(r.end);
    case RuleType::Cycle:
      return "c|" + TimeService::formatLocal(r.start) + "|" + String(r.period) + "|" + String(r.onSec) + "|" +
             (r.end ? TimeService::formatLocal(r.end) : "");
  }
  return "";
}

String ChannelService::serialize(const Channel& c) const {
  String s = "mode=";
  s += modeName(c.mode);
  s += ";name=" + c.name + ";rules=";
  for (uint8_t i = 0; i < c.ruleCount; i++) {
    if (i) s += ",";
    s += ruleToWire(c.rules[i]);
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

  Channel tmp = c;
  String err;
  if (parseConfig(cfg, tmp, err)) {
    c = tmp;
  } else {
    LOG("CH", "Slot %u: saved settings unreadable (%s), using defaults", c.id, err.c_str());
  }
}

// ---------- reporting ----------

String ChannelService::toJson() const {
  String j = "[";
  for (uint8_t i = 0; i < CHANNEL_COUNT; i++) {
    const Channel& c = _ch[i];
    if (i) j += ",";
    j += "{\"id\":" + String(c.id);
    j += ",\"pin\":" + String(c.pin);
    j += ",\"kind\":\"" + String(kindName(c.kind)) + "\"";
    j += ",\"name\":\"" + jsonEscape(c.name) + "\"";
    j += ",\"state\":\"" + String(c.on ? "ON" : "OFF") + "\"";
    j += ",\"mode\":\"" + String(modeName(c.mode)) + "\"";
    j += ",\"want\":" + String(c.want ? "true" : "false");
    j += ",\"block\":\"" + c.block + "\"";
    if (c.on) j += ",\"onSec\":" + String((millis() - c.onSince) / 1000);
    j += ",\"rules\":[";
    for (uint8_t k = 0; k < c.ruleCount; k++) {
      const ScheduleRule& r = c.rules[k];
      if (k) j += ",";
      switch (r.type) {
        case RuleType::Daily:
          j += "{\"type\":\"daily\",\"on\":\"" + hhmm(r.onMin) + "\",\"off\":\"" + hhmm(r.offMin) +
               "\",\"days\":" + String(r.days);
          if (r.fromDate) j += ",\"from\":\"" + ymd(r.fromDate) + "\"";
          if (r.toDate) j += ",\"to\":\"" + ymd(r.toDate) + "\"";
          j += "}";
          break;
        case RuleType::Once:
          j += "{\"type\":\"once\",\"start\":\"" + TimeService::formatLocal(r.start) +
               "\",\"end\":\"" + TimeService::formatLocal(r.end) + "\"}";
          break;
        case RuleType::Cycle:
          j += "{\"type\":\"cycle\",\"start\":\"" + TimeService::formatLocal(r.start) +
               "\",\"every\":" + String(r.period) + ",\"for\":" + String(r.onSec);
          if (r.end) j += ",\"until\":\"" + TimeService::formatLocal(r.end) + "\"";
          j += "}";
          break;
      }
    }
    j += "]}";
  }
  j += "]";
  return j;
}
