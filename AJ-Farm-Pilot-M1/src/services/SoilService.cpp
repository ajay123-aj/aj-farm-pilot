#include "SoilService.h"
#include "../utils/Logger.h"

void SoilService::begin() {
  pinMode(_pin, INPUT);
  analogSetPinAttenuation(_pin, ADC_11db);   // 0 - ~3.1 V input range
  float mv;
  _ok = _have = sample(mv);
  if (_ok) _mv = mv;
  _last = millis();
  if (_ok) LOG("SOIL", "Soil sensor on GPIO %u: %.0f mV (%d%%)", _pin, _mv, percent());
  else LOG("SOIL", "No soil sensor on GPIO %u", _pin);
}

// One sample = 16 readings. False = looks like nothing (or a floating pin) is attached.
bool SoilService::sample(float& mv) {
  const int N = 16;
  uint32_t sum = 0;
  uint16_t lo = 0xFFFF, hi = 0;
  for (int i = 0; i < N; i++) {
    uint16_t v = analogReadMilliVolts(_pin);
    sum += v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
    delayMicroseconds(200);
  }
  mv = sum / (float)N;
  if (mv < SOIL_MIN_MV || mv > SOIL_MAX_MV) return false;
  if (hi - lo > SOIL_NOISE_MV) return false;
  return true;
}

void SoilService::loop() {
  if (millis() - _last < SOIL_SAMPLE_MS) return;
  _last = millis();

  float mv;
  if (!sample(mv)) {
    if (_fails < 255) _fails++;
    if (_fails == 3 && _ok) LOG("SOIL", "Soil sensor lost (%.0f mV) - check the wiring", mv);
    if (_fails >= 3) { _ok = false; _have = false; }
    return;
  }
  _fails = 0;
  // Smooth small changes, jump straight to big ones (sensor just plugged in / pushed into soil)
  if (!_have || fabsf(mv - _mv) > 300) _mv = mv;
  else _mv = _mv * 0.8f + mv * 0.2f;
  _have = true;
  bool was = _ok;
  _ok = true;
  if (!was) LOG("SOIL", "Soil sensor reading %.0f mV (%d%%)", _mv, percent());
}

int SoilService::percent() const {
  if (!_ok || _dryMv == _wetMv) return -1;
  float p = (_dryMv - _mv) * 100.0f / ((float)_dryMv - _wetMv);
  if (p < 0) p = 0;
  if (p > 100) p = 100;
  return (int)roundf(p);
}
