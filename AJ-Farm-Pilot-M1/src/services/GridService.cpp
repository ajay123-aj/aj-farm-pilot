#include "GridService.h"
#include "../utils/Logger.h"

const char* GridService::name(State s) {
  return s == State::On ? "present" : s == State::Off ? "absent" : "NO SENSOR";
}

void GridService::begin() {
  pinMode(_pin, INPUT);
  analogSetPinAttenuation(_pin, ADC_11db);
  _state = read();
  _last = millis();
  LOG("GRID", "Mains %s (%.0f mV RMS, bias %.0f mV on GPIO %u)", name(_state), _rmsMv, _biasMv, _pin);
}

GridService::State GridService::read() {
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
  _biasMv = mean;
  _rmsMv = sqrtf(sq / N);

  // 1) The module's output idles at ~VCC/2. Far from that = nothing (or something else) on the pin.
  if (mean < GRID_BIAS_MIN_MV || mean > GRID_BIAS_MAX_MV) return State::NoSensor;
  if (_rmsMv < GRID_PRESENT_MV) return State::Off;

  // 2) Strong signal: it must look like a 50/60 Hz wave, not noise. Count crossings of the bias
  //    with hysteresis (half the RMS) - a sine gives ~4 in 40 ms, noise gives far more (or none).
  float h = _rmsMv * 0.5f;
  int side = 0, crossings = 0;
  for (int i = 0; i < N; i++) {
    float d = buf[i] - mean;
    int s = d > h ? 1 : d < -h ? -1 : 0;
    if (s && s != side) {
      if (side) crossings++;
      side = s;
    }
  }
  return crossings >= 3 && crossings <= 6 ? State::On : State::NoSensor;
}

void GridService::loop() {
  if (millis() - _last < GRID_SAMPLE_MS) return;
  _last = millis();

  State now = read();
  if (now == _state) { _streak = 0; return; }
  if (++_streak < 2) return;
  State was = _state;
  _state = now;
  _streak = 0;
  if (now == State::NoSensor) LOG("GRID", "No sensor on GPIO %u (bias %.0f mV, %.0f mV RMS)", _pin, _biasMv, _rmsMv);
  else if (was == State::NoSensor) LOG("GRID", "Sensor found - mains %s (%.0f mV RMS)", name(now), _rmsMv);
  else LOG("GRID", "Mains %s (%.0f mV RMS)", now == State::On ? "back ON" : "OFF", _rmsMv);
}
