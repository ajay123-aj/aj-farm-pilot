#include "BatteryService.h"
#include "../config/Config.h"
#include "../utils/Logger.h"

// 9V alkaline battery under ESP32 + WiFi load: voltage -> charge %.
// Below ~7.0 V the buck converter can no longer hold 5 V, so treat that as empty.
static const float CURVE_V[] = { 7.0f, 7.3f, 7.6f, 7.9f, 8.2f, 8.6f, 9.0f, 9.5f };
static const int   CURVE_P[] = {   0,   10,   25,   40,   55,   70,   85,  100 };
static const int   CURVE_N   = sizeof(CURVE_V) / sizeof(CURVE_V[0]);

void BatteryService::begin() {
  _presentMinV = BATTERY_PRESENT_MIN_V;
  pinMode(_pin, INPUT);
  analogReadResolution(12);
  analogSetPinAttenuation(_pin, ADC_11db);   // 0 - ~3.1 V input range
  _voltage = readVoltage();
  _first = false;
  _lastSample = millis();
  LOG("BATT", "Battery %.2f V (%d%%)%s", _voltage, percent(), present() ? "" : " - not connected");
}

float BatteryService::readVoltage() {
  // Average several readings; analogReadMilliVolts uses the chip's factory calibration
  uint32_t sum = 0;
  const int N = 16;
  for (int i = 0; i < N; i++) {
    sum += analogReadMilliVolts(_pin);
    delayMicroseconds(200);
  }
  float pinV = (sum / (float)N) / 1000.0f;
  float ratio = (BATTERY_R1_OHMS + BATTERY_R2_OHMS) / BATTERY_R2_OHMS;
  return pinV * ratio * BATTERY_CALIBRATION;
}

void BatteryService::loop() {
  if (millis() - _lastSample < BATTERY_SAMPLE_MS) return;
  _lastSample = millis();

  float v = readVoltage();
  // Smooth out WiFi current spikes, but jump straight to big changes (battery plugged/unplugged)
  if (fabsf(v - _voltage) > 1.0f) _voltage = v;
  else _voltage = _voltage * 0.8f + v * 0.2f;
}

int BatteryService::percent() const {
  if (!present()) return 0;
  if (_voltage <= CURVE_V[0]) return 0;
  if (_voltage >= CURVE_V[CURVE_N - 1]) return 100;
  for (int i = 1; i < CURVE_N; i++) {
    if (_voltage <= CURVE_V[i]) {
      float t = (_voltage - CURVE_V[i - 1]) / (CURVE_V[i] - CURVE_V[i - 1]);
      return (int)roundf(CURVE_P[i - 1] + t * (CURVE_P[i] - CURVE_P[i - 1]));
    }
  }
  return 100;
}

bool BatteryService::low() const {
  return present() && percent() <= BATTERY_LOW_PERCENT;
}
