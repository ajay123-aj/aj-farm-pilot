#include "DeviceInfoService.h"
#include <WiFi.h>
#include "../config/Config.h"
#include "../utils/JsonUtil.h"

String DeviceInfoService::buildJson(MqttManager& mqtt, bool controlLedOn) {
  unsigned long now = millis();
  String j;
  j.reserve(900);

  j += "{\"device\":{";
  j += "\"name\":\"" + jsonEscape(DEVICE_NAME) + "\",";
  j += "\"id\":\"" + jsonEscape(mqtt.clientId()) + "\",";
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
  j += "\"hostname\":\"" + jsonEscape(WiFi.getHostname()) + "\"";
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
  j += "\"ledSet\":\"" MQTT_TOPIC_LED_SET "\",";
  j += "\"ledState\":\"" MQTT_TOPIC_LED_STATE "\"";
  j += "}},";

  j += "\"led\":{";
  j += "\"pin\":" + String(PIN_LED_CONTROL) + ",";
  j += "\"state\":\"" + String(controlLedOn ? "ON" : "OFF") + "\"";
  j += "}}";

  return j;
}
