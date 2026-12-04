#pragma once
#include <Arduino.h>
#include "../config/Config.h"

/*
 * Tank water level with a JSN-SR04T ultrasonic sensor on the tank lid.
 * One ping every TANK_SAMPLE_MS; the distance is the median of the last 5 good pings.
 * Level % comes from two calibration distances set on the dashboard:
 *   emptyCm = sensor -> tank bottom, fullCm = sensor -> full water line.
 * After 5 failed pings in a row the reading is marked invalid (ok() = false).
 */
class TankService {
public:
  TankService(uint8_t trig, uint8_t echo) : _trig(trig), _echo(echo) {}

  void begin();
  void loop();
  void calibrate(uint16_t emptyCm, uint16_t fullCm, uint32_t litres);

  bool ok() const { return _ok; }
  float distanceCm() const { return _distance; }
  int percent() const;                 // 0..100, -1 if no reading
  uint32_t litres() const;             // 0 if capacity not set or no reading

private:
  float ping();

  uint8_t _trig, _echo;
  uint16_t _emptyCm = AUTO_TANK_EMPTY_CM, _fullCm = AUTO_TANK_FULL_CM;
  uint32_t _capacity = AUTO_TANK_LITRES;
  float _hist[5] = {0};
  uint8_t _count = 0, _next = 0, _fails = 0;
  float _distance = 0;
  bool _ok = false;
  unsigned long _last = 0;
};
