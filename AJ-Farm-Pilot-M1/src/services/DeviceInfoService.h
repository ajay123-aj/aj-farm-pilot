#pragma once
#include <Arduino.h>
#include "../network/mqtt/MqttManager.h"
#include "../network/wifi/WiFiManager.h"
#include "BatteryService.h"
#include "ChannelService.h"
#include "GridService.h"
#include "TankService.h"
#include "SoilService.h"
#include "AutomationService.h"

// Builds the JSON with device + WiFi + MQTT + battery + grid + tank + soil + channel details that the dashboard shows.
class DeviceInfoService {
public:
  static String buildJson(MqttManager& mqtt, const WiFiManager& wifi, const BatteryService& battery, const ChannelService& channels,
                          const GridService& grid, const TankService& tank, const SoilService& soil,
                          const AutomationService& automation);
};
