#pragma once
#include <Arduino.h>
#include <time.h>
#include "../config/Config.h"

// Level: tank-fill pump only - runs from the tank level (start at fill-start %, stop at fill-stop %)
enum class ChannelMode : uint8_t { Manual, Schedule, Level };
enum class ChannelKind : uint8_t { Light, Drip, Fill };
enum class RuleType : uint8_t { Daily, Once, Cycle };

/*
 * One schedule rule. A slot is ON while ANY of its rules is active.
 *
 *  Daily : on at onMin, off at offMin (minutes since midnight) on the chosen weekdays,
 *          optionally only between fromDate and toDate (YYYYMMDD, 0 = no limit).
 *          days: bit 0 = Sunday ... bit 6 = Saturday. off < on runs past midnight.
 *  Once  : on from `start` until `end` (a specific date and time).
 *  Cycle : starting at `start`, every `period` seconds turn on for `onSec` seconds,
 *          until `end` (0 = forever).
 */
struct ScheduleRule {
  RuleType type = RuleType::Daily;
  uint16_t onMin = 0;
  uint16_t offMin = 0;
  uint8_t  days = 127;
  uint32_t fromDate = 0;
  uint32_t toDate = 0;
  time_t   start = 0;
  time_t   end = 0;
  uint32_t period = 0;
  uint32_t onSec = 0;
};

struct Channel {
  uint8_t id;               // 1..CHANNEL_COUNT
  uint8_t pin;
  ChannelKind kind = ChannelKind::Light;
  String name;
  ChannelMode mode = ChannelMode::Manual;
  bool on = false;          // current output state
  bool want = false;        // what manual/schedule/level asks for (before safety blocks)
  String block;             // why the output is forced off: "" | power-saving | tank-empty | tank-full | rest | no-sensor
  unsigned long onSince = 0;  // millis() when the output last turned on
  bool manualOn = false;    // state to use in manual mode (saved)
  ScheduleRule rules[CHANNEL_MAX_RULES];
  uint8_t ruleCount = 0;
};
