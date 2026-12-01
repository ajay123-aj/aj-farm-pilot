#pragma once
#include <Arduino.h>
#include "../network/mqtt/MqttManager.h"
#include "../network/wifi/WiFiManager.h"
#include "BatteryService.h"
#include "ChannelService.h"

// Builds the JSON with device + WiFi + MQTT + battery + channel details that the dashboard shows.
class DeviceInfoService {
public:
  static String buildJson(MqttManager& mqtt, const WiFiManager& wifi, const BatteryService& battery, const ChannelService& channels);
};
