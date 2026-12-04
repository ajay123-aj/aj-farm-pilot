#include "GridService.h"
#include "../utils/Logger.h"

void GridService::begin() {
  pinMode(_pin, INPUT);
  analogSetPinAttenuation(_pin, ADC_11db);
  _rmsMv = sample();
  _present = _rmsMv >= GRID_PRESENT_MV;
  _last = millis();
  LOG("GRID", "Mains %s (%.0f mV RMS on GPIO %u)", _present ? "present" : "absent", _rmsMv, _pin);
}

float GridService::sample() {
  // 400 samples, 100 us apart = 40 ms = two 50 Hz cycles
  const int N = 400;
  static uint16_t buf[N];
  uint32_t sum = 0;
  unsigned long t = micros();
  for (int i = 0; i < N; i++) {
    while (micros() - t < 100) {}
    t += 100;
    buf[i] = analogReadMilliVolts(_pin);
    sum += buf[i];
  }
  float mean = sum / (float)N;
  float sq = 0;
  for (int i = 0; i < N; i++) {
    float d = buf[i] - mean;
    sq += d * d;
  }
  return sqrtf(sq / N);
}

void GridService::loop() {
  if (millis() - _last < GRID_SAMPLE_MS) return;
  _last = millis();

  _rmsMv = sample();
  bool now = _rmsMv >= GRID_PRESENT_MV;
  if (now == _present) { _streak = 0; return; }
  if (++_streak < 2) return;
  _present = now;
  _streak = 0;
  LOG("GRID", "Mains %s (%.0f mV RMS)", _present ? "back ON" : "OFF", _rmsMv);
}
