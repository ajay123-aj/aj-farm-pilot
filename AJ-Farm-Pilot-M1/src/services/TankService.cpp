#include "TankService.h"
#include "../utils/Logger.h"

void TankService::begin() {
  pinMode(_trig, OUTPUT);
  digitalWrite(_trig, LOW);
  pinMode(_echo, INPUT);
  LOG("TANK", "JSN-SR04T on TRIG %u / ECHO %u", _trig, _echo);
}

void TankService::calibrate(uint16_t emptyCm, uint16_t fullCm, uint32_t litres) {
  _emptyCm = emptyCm;
  _fullCm = fullCm;
  _capacity = litres;
}

float TankService::ping() {
  // Echo must be idle (LOW) before we trigger. HIGH here = floating pin / no sensor / stuck line.
  if (digitalRead(_echo) == HIGH) return -1;
  digitalWrite(_trig, LOW);
  delayMicroseconds(4);
  digitalWrite(_trig, HIGH);
  delayMicroseconds(20);            // JSN-SR04T wants a longer trigger than the HC-SR04
  digitalWrite(_trig, LOW);

  // A real sensor raises Echo shortly after the trigger; noise does not line up with it.
  unsigned long t0 = micros();
  while (digitalRead(_echo) == LOW) {
    if (micros() - t0 > TANK_ECHO_START_US) return -1;
  }
  unsigned long rise = micros();
  while (digitalRead(_echo) == HIGH) {
    if (micros() - rise > 38000UL) return -1;          // ~6.5 m max
  }
  unsigned long us = micros() - rise;
  float cm = us / 58.0f;
  if (cm < TANK_MIN_CM || cm > TANK_MAX_CM) return -1;
  return cm;
}

// Median of the stored pings, and whether at least 3 of them are within TANK_AGREE_CM of it.
bool TankService::agreed(float& median) const {
  float s[5];
  for (uint8_t i = 0; i < _count; i++) s[i] = _hist[i];
  for (uint8_t i = 1; i < _count; i++)
    for (uint8_t j = i; j > 0 && s[j - 1] > s[j]; j--) { float t = s[j]; s[j] = s[j - 1]; s[j - 1] = t; }
  median = s[_count / 2];
  uint8_t close = 0;
  for (uint8_t i = 0; i < _count; i++)
    if (fabsf(s[i] - median) <= TANK_AGREE_CM) close++;
  return close >= 3;
}

void TankService::loop() {
  if (millis() - _last < TANK_SAMPLE_MS) return;
  _last = millis();

  float cm = ping();
  if (cm < 0) {
    if (_fails < 255) _fails++;
    if (_fails == 5 && _ok) LOG("TANK", "No echo - check the sensor wiring");
    if (_fails >= 5) { _ok = false; _count = 0; _unstable = 0; }
    return;
  }
  _fails = 0;
  _hist[_next] = cm;
  _next = (_next + 1) % 5;
  if (_count < 5) _count++;
  if (_count < 3) return;            // need a few pings before trusting anything

  float median;
  if (agreed(median)) {
    _unstable = 0;
    _distance = median;
    if (!_ok) LOG("TANK", "Reading %.0f cm", _distance);
    _ok = true;
    return;
  }
  // Pings don't agree: noise (no sensor / loose wire). Keep the last good value for a few
  // seconds so one splash doesn't stop the pumps, then mark the reading invalid.
  if (_unstable < 255) _unstable++;
  if (_unstable == 5 && _ok) LOG("TANK", "Readings jumping around - sensor missing or loose wire");
  if (_unstable >= 5) _ok = false;
}

int TankService::percent() const {
  if (!_ok || _emptyCm <= _fullCm) return -1;
  float p = (_emptyCm - _distance) * 100.0f / (_emptyCm - _fullCm);
  if (p < 0) p = 0;
  if (p > 100) p = 100;
  return (int)roundf(p);
}

uint32_t TankService::litres() const {
  int p = percent();
  if (p < 0 || !_capacity) return 0;
  return (uint32_t)((uint64_t)_capacity * p / 100);
}
