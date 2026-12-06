#pragma once
#include <Arduino.h>

class LedService {
public:
  explicit LedService(uint8_t pin) : _pin(pin) {}

  void begin() {
    pinMode(_pin, OUTPUT);
    digitalWrite(_pin, LOW);
    _on = false;
  }

  void set(bool on) {
    if (on == _on) return;   // only write when state changes
    _on = on;
    digitalWrite(_pin, on ? HIGH : LOW);
  }

  bool isOn() const { return _on; }

private:
  uint8_t _pin;
  bool _on = false;
};
