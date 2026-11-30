#pragma once
#include <Arduino.h>
#include "../config/Config.h"

enum class ChannelMode : uint8_t { Manual, Schedule };

// One on/off time window. Times are minutes since midnight (0-1439).
// days: bit 0 = Sunday ... bit 6 = Saturday (127 = every day).
// If off < on the window runs past midnight (e.g. 22:00 -> 02:00).
struct ScheduleWindow {
  uint16_t onMin;
  uint16_t offMin;
  uint8_t days;
};

struct Channel {
  uint8_t id;               // 1..CHANNEL_COUNT
  uint8_t pin;
  String name;
  ChannelMode mode = ChannelMode::Manual;
  bool on = false;          // current output state
  bool manualOn = false;    // state to use in manual mode (saved)
  ScheduleWindow windows[CHANNEL_MAX_WINDOWS];
  uint8_t windowCount = 0;
};
