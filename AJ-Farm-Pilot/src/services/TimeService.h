#pragma once
#include <Arduino.h>
#include <time.h>

// Internet time (SNTP) in the local time zone. Needed for schedules.
class TimeService {
public:
  static void setZone();               // call first in setup(): makes mktime/localtime use TIME_ZONE
  static void begin();                 // call after WiFi init; SNTP keeps syncing in the background
  static bool synced();                // true once a real time has been received
  static bool now(struct tm& out);     // local time; false if not synced yet
  static String localString();         // "2026-12-01 14:05:09" or "" if not synced

  // "2026-12-01T06:00:00" (local) <-> epoch. parse returns 0 on bad input.
  static time_t parseLocal(const String& s);
  static String formatLocal(time_t t);
};
