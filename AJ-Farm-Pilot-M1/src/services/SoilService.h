#pragma once
#include <Arduino.h>
#include "../config/Config.h"

/*
 * Soil moisture with a capacitive sensor (v1.2 / v2.0, analog out) on an ADC1 pin.
 * Every SOIL_SAMPLE_MS it averages 16 readings and smooths them. Moisture % comes from two
 * calibration voltages set on the dashboard (Water settings -> Soil moisture sensor):
 *   dryMv = sensor in dry soil / open air, wetMv = sensor in water (or just-watered soil).
 * Works either way round (capacitive: dry = high mV; resistive: dry = low mV).
 *
 * No sensor attached: GPIO 39 has no internal pull resistor and floats. A 100k resistor from
 * GPIO 39 to GND makes it read ~0 mV, which is below SOIL_MIN_MV = "no sensor". Without it the
 * pin is noisy; readings that jump more than SOIL_NOISE_MV inside one sample also count as
 * "no sensor". 3 bad samples in a row mark the reading invalid (ok() = false).
 */
class SoilService {
public:
  explicit SoilService(uint8_t pin) : _pin(pin) {}

  void begin();
  void loop();
  void calibrate(uint16_t dryMv, uint16_t wetMv) { _dryMv = dryMv; _wetMv = wetMv; }

  bool ok() const { return _ok; }
  float mv() const { return _mv; }
  int percent() const;                 // 0..100 (0 = dry, 100 = wet), -1 if no reading
  uint8_t pin() const { return _pin; }

private:
  bool sample(float& mv);

  uint8_t _pin;
  uint16_t _dryMv = SOIL_DRY_MV, _wetMv = SOIL_WET_MV;
  float _mv = 0;
  bool _ok = false, _have = false;
  uint8_t _fails = 0;
  unsigned long _last = 0;
};
