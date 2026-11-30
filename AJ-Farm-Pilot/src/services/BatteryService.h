#pragma once
#include <Arduino.h>

// Reads a 9V battery through a resistor divider on an ADC1 pin
// and turns the voltage into an approximate charge percentage.
class BatteryService {
public:
  explicit BatteryService(uint8_t pin) : _pin(pin) {}

  void begin();
  void loop();                       // samples every BATTERY_SAMPLE_MS

  bool  present() const { return _voltage >= _presentMinV; }
  float voltage() const { return _voltage; }
  int   percent() const;
  bool  low() const;
  uint8_t pin() const { return _pin; }

private:
  float readVoltage();

  uint8_t _pin;
  float _voltage = 0;
  float _presentMinV = 0;
  unsigned long _lastSample = 0;
  bool _first = true;
};
