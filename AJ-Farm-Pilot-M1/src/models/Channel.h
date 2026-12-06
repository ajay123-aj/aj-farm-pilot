#pragma once
#include <Arduino.h>
#include <time.h>
#include "../config/Config.h"

// Level: pumps with the water sensor only - on at <= levelStart %, off at >= highStop %
// Moisture: pumps with the soil sensor only - on at soil <= soilDry %, off at >= soilWet %
enum class ChannelMode : uint8_t { Manual, Schedule, Level, Moisture };
enum class ChannelKind : uint8_t { Light, Pump };          // fixed per output, CHANNEL_KINDS
enum class WaterSensor : uint8_t { None, Tank };           // sensor a pump follows (Tank = JSN-SR04T)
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
                            //   | soil-wet | no-soil-sensor
  unsigned long onSince = 0;  // millis() when the output last turned on
  bool manualOn = false;    // state to use in manual mode (saved)
  ScheduleRule rules[CHANNEL_MAX_RULES];
  uint8_t ruleCount = 0;

  // ---- Pump settings (saved; set per pump on the dashboard) ----
  WaterSensor sensor = WaterSensor::None;
  uint8_t lowStop = AUTO_DRY_RUN;       // % - with the sensor: won't run below this (0 = off, dry-run guard)
  uint8_t highStop = 100;               // % - with the sensor: stops at or above this (100 = off, overflow guard)
  uint8_t levelStart = AUTO_FILL_START; // % - level mode: starts at or below this
  uint16_t maxRunMin = 0;               // max minutes per run, then rests restMin (0 = no limit)
  uint16_t restMin = AUTO_FILL_REST_MIN;
  bool soil = false;                    // follow the soil moisture sensor
  uint8_t soilDry = SOIL_PUMP_DRY;      // % - moisture mode: starts at or below this
  uint8_t soilWet = SOIL_PUMP_WET;      // % - with the soil sensor: stops / won't start at or above this

  // ---- Runtime (not saved) ----
  bool levelWant = false;               // level-mode hysteresis
  bool soilWant = false;                // moisture-mode hysteresis
  bool soilHeld = false;                // schedule mode: soil wet, watering skipped (until SOIL_HYST % drier)
  unsigned long restUntil = 0;          // millis() when it may run again after max run (0 = no rest)
};
