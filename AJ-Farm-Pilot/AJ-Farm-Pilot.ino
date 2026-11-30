/*
 * AJ Farm Pilot - ESP32
 *
 *  GPIO 18 LED : ON when WiFi connected, OFF when disconnected
 *  GPIO 19 LED : ON when MQTT connected, OFF when disconnected
 *  GPIO 23 LED : controlled from AJ Farm Dashboard over MQTT
 *
 *  MQTT topics (see src/config/Config.h):
 *    aj-farm-pilot/status     board -> "online"/"offline"   (retained, last will)
 *    aj-farm-pilot/info       board -> JSON WiFi/MQTT/device (retained, every 10 s)
 *    aj-farm-pilot/led/set    dashboard -> "ON"/"OFF"/"TOGGLE"
 *    aj-farm-pilot/led/state  board -> "ON"/"OFF"           (retained)
 *
 *  Required library: "PubSubClient" by Nick O'Leary (Library Manager).
 */
#include "src/config/Config.h"
#include "src/utils/Logger.h"
#include "src/services/LedService.h"
#include "src/services/DeviceInfoService.h"
#include "src/network/wifi/WiFiManager.h"
#include "src/network/mqtt/MqttManager.h"

WiFiManager wifi(WIFI_SSID, WIFI_PASSWORD, WIFI_RETRY_INTERVAL_MS);
MqttManager mqtt(MQTT_BROKER, MQTT_PORT, MQTT_RETRY_INTERVAL_MS);

LedService wifiLed(PIN_LED_WIFI);
LedService mqttLed(PIN_LED_MQTT);
LedService controlLed(PIN_LED_CONTROL);

unsigned long lastInfoPublish = 0;

void publishLedState() {
  mqtt.publish(MQTT_TOPIC_LED_STATE, controlLed.isOn() ? "ON" : "OFF", true);
}

void publishInfo() {
  String json = DeviceInfoService::buildJson(mqtt, controlLed.isOn());
  if (!mqtt.publish(MQTT_TOPIC_INFO, json.c_str(), true)) {
    LOG("MAIN", "Info publish failed (%u bytes)", json.length());
  }
  lastInfoPublish = millis();
}

void handleMessage(const String& topic, const String& payload) {
  if (topic != MQTT_TOPIC_LED_SET) return;

  String cmd = payload;
  cmd.trim();
  cmd.toUpperCase();

  if (cmd == "ON" || cmd == "1")        controlLed.set(true);
  else if (cmd == "OFF" || cmd == "0")  controlLed.set(false);
  else if (cmd == "TOGGLE")             controlLed.set(!controlLed.isOn());
  else {
    LOG("MAIN", "Unknown LED command: %s", payload.c_str());
    return;
  }

  LOG("MAIN", "Control LED (GPIO %d) -> %s", PIN_LED_CONTROL, controlLed.isOn() ? "ON" : "OFF");
  publishLedState();   // confirm the real state back to the dashboard
  publishInfo();
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(200);
  LOG("MAIN", "%s v%s starting...", DEVICE_NAME, FIRMWARE_VERSION);

  wifiLed.begin();
  mqttLed.begin();
  controlLed.begin();

  wifi.begin();
  mqtt.begin();

  mqtt.subscribe(MQTT_TOPIC_LED_SET);
  mqtt.onMessage(handleMessage);
  mqtt.onConnected([]() {
    publishLedState();
    publishInfo();
  });
}

void loop() {
  wifi.loop();
  bool wifiUp = wifi.isConnected();

  mqtt.loop(wifiUp);
  bool mqttUp = wifiUp && mqtt.isConnected();

  wifiLed.set(wifiUp);   // GPIO 18
  mqttLed.set(mqttUp);   // GPIO 19

  if (mqttUp && millis() - lastInfoPublish >= INFO_PUBLISH_INTERVAL_MS) {
    publishInfo();
  }
}
