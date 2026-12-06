#pragma once
#include <Arduino.h>
#include <functional>
#include "../models/Channel.h"

/*
 * The relay outputs (see Config.h): lights and pumps. Each pump can follow the tank water sensor
 * with its own limits (set from the dashboard, saved on the board).
 *
 *  Manual mode   : output follows ON/OFF commands from the dashboard.
 *  Schedule mode : output is ON while any schedule rule is active (needs internet time).
 *  Level mode    : pumps with the water sensor - runs from the tank level (AutomationService).
 *  Moisture mode : pumps with the soil sensor - waters when the soil is dry (AutomationService).
 *
 *  A policy (AutomationService) can force an output OFF with a reason (power saving, tank empty...).
 *  A manual ON is refused while blocked, and a manual pump that gets blocked is switched to OFF.
 *
 *  Config payload (MQTT <base>/ch/<n>/config), ';' separated, any order:
 *    mode=manual|schedule|level|moisture   (level needs sensor=tank, moisture needs soil=1)
 *    name=Water pump
 *    rules=<rule>,<rule>,...        (empty = no rules, max CHANNEL_MAX_RULES)
 *  Pumps only:
 *    sensor=none|tank               follow the tank water sensor
 *    low=10                         % - won't run below this (0 = off)          (sensor=tank)
 *    high=95                        % - stops at or above this (100 = off)      (sensor=tank)
 *    start=30                       % - level mode starts at or below this      (sensor=tank)
 *    maxRun=60;rest=30              minutes: max run, then rest (maxRun=0 = no limit)
 *    soil=0|1                       follow the soil moisture sensor
 *    wet=60                         % - with soil=1: stops / won't start at or above this
 *    dry=35                         % - moisture mode starts at or below this   (soil=1)
 *
 *  Rules ('|' separated fields, local time):
 *    d|06:00|06:30|127|2026-12-01|2026-12-31    daily on/off on weekdays (days bitmask),
 *                                               optional from/to date (leave empty)
 *    o|2026-12-05T14:00:00|2026-12-05T16:30:00  one time: on at start, off at end
 *    c|2026-12-01T06:00:00|7200|600|            repeat: from start, every 7200 s stay on
 *                                               600 s, optional until date-time
 *  days bitmask: 1=Sun 2=Mon 4=Tue 8=Wed 16=Thu 32=Fri 64=Sat (127 = every day)
 *
 *  Settings and the manual state are saved in flash and survive a reboot.
 */
class ChannelService {
public:
  using ChangeHandler = std::function<void(const Channel&)>;
  using Policy = std::function<void(Channel&, bool& want, String& block)>;   // may update runtime fields

  void begin();
  void loop();                                          // evaluates schedules once a second

  bool manual(uint8_t id, const String& cmd, String& err);       // ON / OFF / TOGGLE
  bool configure(uint8_t id, const String& payload, String& err);

  void onChange(ChangeHandler h) { _onChange = h; }
  void setPolicy(Policy p) { _policy = p; }
  static String defaultName(uint8_t id);
  uint8_t count() const { return CHANNEL_COUNT; }
  const Channel& get(uint8_t index) const { return _ch[index]; }
  String toJson() const;                                 // JSON array for the info message

private:
  Channel* find(uint8_t id);
  void write(Channel& c, bool on, const char* why);
  void evaluate(Channel& c, bool clockOk, time_t now);
  bool scheduleWants(const Channel& c, time_t now) const;
  bool parseConfig(const String& payload, Channel& c, String& err) const;
  bool parseRules(const String& list, Channel& c, String& err) const;
  bool parseRule(const String& item, ScheduleRule& r, String& err) const;
  bool parseLegacyWindows(const String& list, Channel& c) const;   // v1.3 saved format
  String serialize(const Channel& c) const;
  String ruleToWire(const ScheduleRule& r) const;
  void save(const Channel& c);
  void load(Channel& c);

  Channel _ch[CHANNEL_COUNT];
  unsigned long _lastEval = 0;
  ChangeHandler _onChange;
  Policy _policy;
};
