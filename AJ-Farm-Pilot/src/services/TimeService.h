#pragma once
#include <Arduino.h>
#include <time.h>

// Internet time (SNTP) in the local time zone. Needed for schedules.
class TimeService {
public:
  static void begin();                 // call once; SNTP keeps syncing in the background
  static bool synced();                // true once a real time has been received
  static bool now(struct tm& out);     // local time; false if not synced yet
  static String localString();         // "2026-12-01 14:05:09" or "" if not synced
};
