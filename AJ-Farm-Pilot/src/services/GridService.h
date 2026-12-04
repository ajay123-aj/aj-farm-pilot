#pragma once
#include <Arduino.h>
#include "../config/Config.h"

/*
 * Mains (grid) detection with a ZMPT101B on an ADC1 pin.
 * Every GRID_SAMPLE_MS it samples ~2 mains cycles (40 ms), removes the DC offset and works
 * out the RMS of the sensor output. Above GRID_PRESENT_MV = mains present.
 * Needs two readings in a row to change state, so one noisy sample can't flip it.
 */
class GridService {
public:
  explicit GridService(uint8_t pin) : _pin(pin) {}

  void begin();
  void loop();

  bool present() const { return _present; }
  float rmsMv() const { return _rmsMv; }
  float volts() const { return _present ? _rmsMv * GRID_VOLTS_PER_MV : 0; }
  uint8_t pin() const { return _pin; }

private:
  float sample();

  uint8_t _pin;
  bool _present = false;
  uint8_t _streak = 0;     // readings in a row that disagree with _present
  float _rmsMv = 0;
  unsigned long _last = 0;
};
