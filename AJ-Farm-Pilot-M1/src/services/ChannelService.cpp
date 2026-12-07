#include "ChannelService.h"
#include <Preferences.h>
#include "TimeService.h"
#include "../utils/Logger.h"
#include "../utils/JsonUtil.h"

static const uint8_t PINS[CHANNEL_COUNT] = CHANNEL_PINS;
static const char* PREF_NS = "ajf-ch";

static const char DEFAULT_KINDS[] = CHANNEL_KINDS;   // one letter per output, see Config.h

// Factory default kind of an output (before it is changed from the dashboard)
static ChannelKind kindOf(uint8_t id) {
  char k = id >= 1 && id <= sizeof(DEFAULT_KINDS) - 1 ? DEFAULT_KINDS[id - 1] : 'L';
  return k == 'P' ? ChannelKind::Pump : ChannelKind::Light;
}

static const char* kindName(ChannelKind k) {
  return k == ChannelKind::Pump ? "pump" : "light";
}

static const char* sensorName(WaterSensor s) {
  return s == WaterSensor::Tank ? "tank" : "none";
}

// Factory water-sensor setup, same behaviour as firmware 2.1 (Config.h SENSOR_DRIP_ID / SENSOR_FILL_ID)
static void factoryPump(Channel& c) {
  if (c.id == SENSOR_DRIP_ID) {
    c.sensor = WaterSensor::Tank;
    c.lowStop = AUTO_DRY_RUN;
    c.highStop = 100;
  } else if (c.id == SENSOR_FILL_ID) {
    c.sensor = WaterSensor::Tank;
    c.lowStop = 0;
    c.highStop = AUTO_FILL_STOP;
    c.maxRunMin = AUTO_FILL_MAX_MIN;
  }
}

static const char* modeName(ChannelMode m) {
  return m == ChannelMode::Manual ? "manual" : m == ChannelMode::Schedule ? "schedule"
       : m == ChannelMode::Level ? "level" : "moisture";
}

// Pin level for ON/OFF. Follows the relay module wired to the output (its factory kind, Config.h):
// a relay board switches ON at LOW, a test LED at HIGH.
static inline uint8_t level(uint8_t id, bool on) {
  bool activeLow = kindOf(id) == ChannelKind::Pump ? RELAY_ATTACHED_PUMP : RELAY_ATTACHED_LIGHT;
  return (on ^ activeLow) ? HIGH : LOW;
}

// Lights and pumps are numbered separately: "Light 1".."Light 4", "Pump 1".."Pump 4"
// (by factory kind; a renamed output keeps its own name)
String ChannelService::defaultName(uint8_t id) {
  bool light = kindOf(id) == ChannelKind::Light;
  uint8_t n = 0;
  for (uint8_t i = 1; i <= id; i++) if ((kindOf(i) == ChannelKind::Light) == light) n++;
  return String(light ? "Light " : "Pump ") + n;
}

// Default names of firmware 2.0-2.2.0, replaced by the new defaults when loaded
static bool oldDefaultName(const String& name, uint8_t id) {
  return name == "Drip pump" || name == "Tank fill pump" || (id > 4 && name == "Pump " + String(id));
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
    if (c.kind == ChannelKind::Pump) factoryPump(c);
    // ESP32 core 3.x ignores digitalWrite() before pinMode(), and pinMode(OUTPUT) drives the pin LOW,
    // which is ON for a relay board. Write the OFF level right after, before the relay can react.
    pinMode(c.pin, OUTPUT);
    digitalWrite(c.pin, level(c.id, false));
    load(c);
    if (c.mode == ChannelMode::Level && c.sensor != WaterSensor::Tank) c.mode = ChannelMode::Manual;
    if (c.mode == ChannelMode::Moisture && !c.soil) c.mode = ChannelMode::Manual;
    // Pumps never restart by themselves after a reboot in manual mode
    if (c.kind != ChannelKind::Light && c.mode == ChannelMode::Manual) c.manualOn = false;
    LOG("CH", "Ch %u (GPIO %u) '%s' %s mode=%s rules=%u sensor=%s", c.id, c.pin, c.name.c_str(),
        kindName(c.kind), modeName(c.mode), c.ruleCount, sensorName(c.sensor));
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
  } else {
    digitalWrite(c.pin, level(c.id, c.on));   // keep the pin matching the shown state (self-heals any mismatch)
    if (notify && _onChange) _onChange(c);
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
  digitalWrite(c.pin, level(c.id, on));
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
  if (next.mode == ChannelMode::Level && next.sensor != WaterSensor::Tank) { err = "level mode needs sensor=tank"; return false; }
  if (next.sensor == WaterSensor::Tank && next.lowStop >= next.highStop) { err = "low must be below high"; return false; }
  if (next.mode == ChannelMode::Level && next.levelStart >= next.highStop) { err = "start must be below high"; return false; }
  if (next.mode == ChannelMode::Moisture && !next.soil) { err = "moisture mode needs soil=1"; return false; }
  if (next.soil && next.soilDry >= next.soilWet) { err = "dry must be below wet"; return false; }
  if (next.maxRunMin != c->maxRunMin || next.restMin != c->restMin) next.restUntil = 0;   // new limits: end a rest

  bool toManual = next.mode == ChannelMode::Manual && c->mode != ChannelMode::Manual;
  *c = next;
  if (toManual) c->manualOn = c->on;   // switching to manual keeps the output as it is right now
  save(*c);
  LOG("CH", "Ch %u configured: mode=%s name='%s' rules=%u sensor=%s low=%u high=%u start=%u maxRun=%u rest=%u soil=%u dry=%u wet=%u",
      c->id, modeName(c->mode), c->name.c_str(), c->ruleCount, sensorName(c->sensor),
      c->lowStop, c->highStop, c->levelStart, c->maxRunMin, c->restMin, c->soil, c->soilDry, c->soilWet);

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

    // Pump settings
    auto num = [&](long lo, long hi, long& out) {
      out = val.toInt();
      if (!val.length() || out < lo || out > hi) { err = key + " must be " + String(lo) + "-" + String(hi); return false; }
      return true;
    };
    long n;
    bool pumpKey = key == "sensor" || key == "low" || key == "high" || key == "start" || key == "maxRun" || key == "rest" ||
                   key == "soil" || key == "dry" || key == "wet";
    if (pumpKey && c.kind != ChannelKind::Pump) { err = key + " is only for pumps"; return false; }

    if (key == "kind") {
      // written by firmware 2.2.0 - outputs have fixed kinds now, ignore
    } else if (key == "sensor") {
      if (val == "none") c.sensor = WaterSensor::None;
      else if (val == "tank") c.sensor = WaterSensor::Tank;
      else { err = "sensor must be none or tank"; return false; }
    } else if (key == "low") {
      if (!num(0, 99, n)) return false;
      c.lowStop = n;
    } else if (key == "high") {
      if (!num(1, 100, n)) return false;
      c.highStop = n;
    } else if (key == "start") {
      if (!num(0, 99, n)) return false;
      c.levelStart = n;
    } else if (key == "maxRun") {
      if (!num(0, 1440, n)) return false;
      c.maxRunMin = n;
    } else if (key == "rest") {
      if (!num(0, 1440, n)) return false;
      c.restMin = n;
    } else if (key == "soil") {
      if (val != "0" && val != "1") { err = "soil must be 0 or 1"; return false; }
      c.soil = val == "1";
    } else if (key == "dry") {
      if (!num(0, 99, n)) return false;
      c.soilDry = n;
    } else if (key == "wet") {
      if (!num(1, 100, n)) return false;
      c.soilWet = n;
    } else if (key == "mode") {
      if (val == "manual") c.mode = ChannelMode::Manual;
      else if (val == "schedule") c.mode = ChannelMode::Schedule;
      else if (val == "level") c.mode = ChannelMode::Level;
      else if (val == "moisture") c.mode = ChannelMode::Moisture;
      else { err = "mode must be manual, schedule, level or moisture"; return false; }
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
  if (c.kind == ChannelKind::Pump) {
    s += ";sensor=" + String(sensorName(c.sensor)) + ";low=" + String(c.lowStop) + ";high=" + String(c.highStop) +
         ";start=" + String(c.levelStart) + ";maxRun=" + String(c.maxRunMin) + ";rest=" + String(c.restMin) +
         ";soil=" + String(c.soil ? 1 : 0) + ";dry=" + String(c.soilDry) + ";wet=" + String(c.soilWet);
  }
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
    if (oldDefaultName(tmp.name, tmp.id)) tmp.name = defaultName(tmp.id);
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
    if (c.kind == ChannelKind::Pump) {
      j += ",\"sensor\":\"" + String(sensorName(c.sensor)) + "\",\"low\":" + String(c.lowStop) +
           ",\"high\":" + String(c.highStop) + ",\"start\":" + String(c.levelStart) +
           ",\"maxRun\":" + String(c.maxRunMin) + ",\"rest\":" + String(c.restMin) +
           ",\"soil\":" + String(c.soil ? "true" : "false") + ",\"dry\":" + String(c.soilDry) +
           ",\"wet\":" + String(c.soilWet);
      if (c.restUntil) {
        long left = (long)(c.restUntil - millis());
        if (left > 0) j += ",\"restSec\":" + String((left + 999) / 1000);
      }
    }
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
