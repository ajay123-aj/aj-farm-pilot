#pragma once
#include <Arduino.h>
#include <functional>
#include "../models/Channel.h"

/*
 * The 3 control LED slots.
 *
 *  Manual mode   : output follows ON/OFF commands from the dashboard.
 *  Schedule mode : output follows the on/off time windows (needs internet time).
 *
 *  Config payload (MQTT <base>/ch/<n>/config), any keys in any order, ';' separated:
 *    mode=manual|schedule
 *    name=Water pump
 *    windows=06:00-06:30/127,18:00-18:20/62     (HH:MM-HH:MM/days; empty = no windows)
 *  days bitmask: 1=Sun 2=Mon 4=Tue 8=Wed 16=Thu 32=Fri 64=Sat (127 = every day)
 *
 *  Settings and the manual state are saved in flash and survive a reboot.
 */
class ChannelService {
public:
  using ChangeHandler = std::function<void(const Channel&)>;

  void begin();
  void loop();                                          // evaluates schedules once a second

  bool manual(uint8_t id, const String& cmd, String& err);       // ON / OFF / TOGGLE
  bool configure(uint8_t id, const String& payload, String& err);

  void onChange(ChangeHandler h) { _onChange = h; }
  uint8_t count() const { return CHANNEL_COUNT; }
  const Channel& get(uint8_t index) const { return _ch[index]; }
  int onCount() const;
  String toJson() const;                                 // JSON array for the info message

private:
  Channel* find(uint8_t id);
  void write(Channel& c, bool on, const char* why);
  bool scheduleWants(const Channel& c, const struct tm& t) const;
  String serialize(const Channel& c) const;
  bool parseWindows(const String& list, Channel& c, String& err);
  void save(const Channel& c);
  void load(Channel& c);

  Channel _ch[CHANNEL_COUNT];
  unsigned long _lastEval = 0;
  ChangeHandler _onChange;
};
