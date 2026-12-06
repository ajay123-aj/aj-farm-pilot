#pragma once
#include <Arduino.h>
#include "../config/Config.h"

/*
 * Mains (grid) detection with a ZMPT101B on an ADC1 pin.
 * Every GRID_SAMPLE_MS it samples ~2 mains cycles (40 ms), removes the DC offset and works
 * out the RMS of the sensor output. Above GRID_PRESENT_MV = mains present.
 * Needs two readings in a row to change state, so one noisy sample can't flip it.
 *
 * No sensor attached: GPIO 35 floats and its noise can look like AC. A real module sits at a
 * DC bias of ~VCC/2 (GRID_BIAS_MIN_MV..MAX_MV) and a real 50/60 Hz wave crosses that bias 3-6
 * times in 40 ms. If either check fails the board reports sensor() = false and present() = false,
 * and the dashboard shows "No sensor" instead of ON/OFF.
 */
class GridService {
public:
  explicit GridService(uint8_t pin) : _pin(pin) {}

  void begin();
  void loop();

  bool sensor() const { return _state != State::NoSensor; }
  bool present() const { return _state == State::On; }
  float rmsMv() const { return _rmsMv; }
  float biasMv() const { return _biasMv; }
  float volts() const { return present() ? _rmsMv * GRID_VOLTS_PER_MV : 0; }
  uint8_t pin() const { return _pin; }

private:
  enum class State : uint8_t { NoSensor, Off, On };
  State read();                       // one 40 ms sample -> what it looks like
  static const char* name(State s);

  uint8_t _pin;
  State _state = State::NoSensor;
  uint8_t _streak = 0;     // readings in a row that disagree with _state
  float _rmsMv = 0, _biasMv = 0;
  unsigned long _last = 0;
};
