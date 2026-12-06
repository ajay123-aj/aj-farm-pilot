#include "DeviceInfoService.h"
#include <WiFi.h>
#include "../config/Config.h"
#include "../utils/JsonUtil.h"
#include "TimeService.h"

String DeviceInfoService::buildJson(MqttManager& mqtt, const WiFiManager& wifi, const BatteryService& battery, const ChannelService& channels,
                                   const GridService& grid, const TankService& tank, const SoilService& soil,
                                   const AutomationService& automation) {
  unsigned long now = millis();
  String j;
  j.reserve(6000);

  j += "{\"device\":{";
  j += "\"name\":\"" + jsonEscape(DEVICE_NAME) + "\",";
  j += "\"boardId\":\"" BOARD_ID "\",";
  j += "\"id\":\"" + jsonEscape(mqtt.clientId()) + "\",";
  j += "\"model\":\"" BOARD_MODEL "\",";
  j += "\"firmware\":\"" FIRMWARE_VERSION "\",";
  j += "\"chip\":\"" + jsonEscape(ESP.getChipModel()) + "\",";
  j += "\"cpuMhz\":" + String(ESP.getCpuFreqMHz()) + ",";
  j += "\"uptimeSec\":" + String(now / 1000) + ",";
  j += "\"freeHeap\":" + String(ESP.getFreeHeap());
  j += "},";

  j += "\"wifi\":{";
  j += "\"ssid\":\"" + jsonEscape(WiFi.SSID()) + "\",";
  j += "\"ip\":\"" + WiFi.localIP().toString() + "\",";
  j += "\"gateway\":\"" + WiFi.gatewayIP().toString() + "\",";
  j += "\"subnet\":\"" + WiFi.subnetMask().toString() + "\",";
  j += "\"dns\":\"" + WiFi.dnsIP().toString() + "\",";
  j += "\"mac\":\"" + WiFi.macAddress() + "\",";
  j += "\"bssid\":\"" + WiFi.BSSIDstr() + "\",";
  j += "\"rssi\":" + String(WiFi.RSSI()) + ",";
  j += "\"channel\":" + String(WiFi.channel()) + ",";
  j += "\"hostname\":\"" + jsonEscape(WiFi.getHostname()) + "\",";
  j += wifi.knownJson();
  j += "},";

  j += "\"mqtt\":{";
  j += "\"broker\":\"" + jsonEscape(mqtt.host()) + "\",";
  j += "\"port\":" + String(mqtt.port()) + ",";
  j += "\"clientId\":\"" + jsonEscape(mqtt.clientId()) + "\",";
  j += "\"connectedSec\":" + String((now - mqtt.connectedSince()) / 1000) + ",";
  j += "\"connectCount\":" + String(mqtt.reconnectCount()) + ",";
  j += "\"topics\":{";
  j += "\"status\":\"" MQTT_TOPIC_STATUS "\",";
  j += "\"info\":\"" MQTT_TOPIC_INFO "\",";
  j += "\"channelSet\":\"" MQTT_TOPIC_CH_SET "\",";
  j += "\"channelConfig\":\"" MQTT_TOPIC_CH_CONFIG "\"";
  j += "}},";

  j += "\"time\":{";
  j += "\"synced\":" + String(TimeService::synced() ? "true" : "false") + ",";
  j += "\"local\":\"" + TimeService::localString() + "\",";
  j += "\"tz\":\"" TIME_ZONE "\"";
  j += "},";

  j += "\"channels\":" + channels.toJson() + ",";

  j += "\"grid\":{";
  j += "\"sensor\":" + String(grid.sensor() ? "true" : "false") + ",";
  j += "\"present\":" + String(grid.present() ? "true" : "false") + ",";
  j += "\"volts\":" + String(grid.volts(), 0) + ",";
  j += "\"rmsMv\":" + String(grid.rmsMv(), 0) + ",";
  j += "\"biasMv\":" + String(grid.biasMv(), 0) + ",";
  j += "\"pin\":" + String(grid.pin());
  j += "},";

  j += "\"tank\":{";
  j += "\"ok\":" + String(tank.ok() ? "true" : "false") + ",";
  j += "\"distanceCm\":" + String(tank.distanceCm(), 1) + ",";
  j += "\"percent\":" + String(tank.percent()) + ",";
  j += "\"litres\":" + String(tank.litres());
  j += "},";

  j += "\"soil\":{";
  j += "\"ok\":" + String(soil.ok() ? "true" : "false") + ",";
  j += "\"mv\":" + String(soil.mv(), 0) + ",";
  j += "\"percent\":" + String(soil.percent()) + ",";
  j += "\"pin\":" + String(soil.pin());
  j += "},";

  j += "\"automation\":" + automation.toJson() + ",";

  j += "\"battery\":{";
  j += "\"present\":" + String(battery.present() ? "true" : "false") + ",";
  j += "\"voltage\":" + String(battery.voltage(), 2) + ",";
  j += "\"percent\":" + String(battery.percent()) + ",";
  j += "\"low\":" + String(battery.low() ? "true" : "false") + ",";
  j += "\"charging\":" + String(automation.charging() ? "true" : "false") + ",";
  j += "\"pin\":" + String(battery.pin());
  j += "}}";

  return j;
}
