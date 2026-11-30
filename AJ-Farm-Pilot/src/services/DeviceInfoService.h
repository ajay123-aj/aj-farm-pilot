#pragma once
#include <Arduino.h>
#include "../network/mqtt/MqttManager.h"

// Builds the JSON with WiFi + MQTT + device details that the dashboard shows.
class DeviceInfoService {
public:
  static String buildJson(MqttManager& mqtt, bool controlLedOn);
};
