/*
 * AJ Farm Pilot - ESP32
 *
 *  GPIO 18      : LED ON when WiFi connected
 *  GPIO 19      : LED ON when MQTT connected
 *  GPIO 23/25/26: control LED slots 1/2/3 - manual or scheduled from AJ Farm Dashboard
 *  GPIO 34      : battery voltage (9V through 100k/33k divider)
 *
 *  MQTT topics (base = aj-farm-pilot, see src/config/Config.h):
 *    <base>/status          board -> "online"/"offline"                    (retained, last will)
 *    <base>/info            board -> JSON device/WiFi/MQTT/battery/time/channels (retained, every 10 s)
 *    <base>/ch/<n>/set      dashboard -> "ON"/"OFF"/"TOGGLE"   (slot must be in manual mode)
 *    <base>/ch/<n>/config   dashboard -> "mode=schedule;name=Pump;rules=d|06:00|06:30|127||" (see ChannelService.h)
 *    <base>/ch/<n>/state    board -> "ON"/"OFF"                            (retained)
 *
 *  Required library: "PubSubClient" by Nick O'Leary (Library Manager).
 */
#include "src/config/Config.h"
#include "src/utils/Logger.h"
#include "src/services/LedService.h"
#include "src/services/BatteryService.h"
#include "src/services/TimeService.h"
#include "src/services/ChannelService.h"
#include "src/services/DeviceInfoService.h"
#include "src/network/wifi/WiFiManager.h"
#include "src/network/mqtt/MqttManager.h"

WiFiManager wifi(WIFI_SSID, WIFI_PASSWORD, WIFI_RETRY_INTERVAL_MS);
MqttManager mqtt(MQTT_BROKER, MQTT_PORT, MQTT_RETRY_INTERVAL_MS);

LedService wifiLed(PIN_LED_WIFI);
LedService mqttLed(PIN_LED_MQTT);
BatteryService battery(PIN_BATTERY_ADC);
ChannelService channels;

unsigned long lastInfoPublish = 0;

void publishChannelState(const Channel& c) {
  String topic = String(MQTT_TOPIC_CH_PREFIX) + c.id + "/state";
  mqtt.publish(topic.c_str(), c.on ? "ON" : "OFF", true);
}

void publishInfo() {
  String json = DeviceInfoService::buildJson(mqtt, battery, channels);
  if (!mqtt.publish(MQTT_TOPIC_INFO, json.c_str(), true)) {
    LOG("MAIN", "Info publish failed (%u bytes)", json.length());
  }
  lastInfoPublish = millis();
}

// Topic looks like "aj-farm-pilot/ch/2/set" or "aj-farm-pilot/ch/2/config"
void handleMessage(const String& topic, const String& payload) {
  const String prefix = MQTT_TOPIC_CH_PREFIX;
  if (!topic.startsWith(prefix)) return;

  String rest = topic.substring(prefix.length());   // "2/set"
  int slash = rest.indexOf('/');
  if (slash < 1) return;
  int id = rest.substring(0, slash).toInt();
  String action = rest.substring(slash + 1);

  String err;
  bool ok;
  if (action == "set")         ok = channels.manual(id, payload, err);
  else if (action == "config") ok = channels.configure(id, payload, err);
  else return;

  if (!ok) LOG("MAIN", "Slot %d %s rejected: %s", id, action.c_str(), err.c_str());
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(200);
  LOG("MAIN", "%s v%s starting...", DEVICE_NAME, FIRMWARE_VERSION);

  TimeService::setZone();  // before channels.begin(): saved date/time rules need the time zone

  wifiLed.begin();
  mqttLed.begin();
  battery.begin();
  channels.begin();

  wifi.begin();
  TimeService::begin();   // after WiFi init; syncs once the network is up
  mqtt.begin();

  mqtt.subscribe(MQTT_TOPIC_CH_SET);
  mqtt.subscribe(MQTT_TOPIC_CH_CONFIG);
  mqtt.onMessage(handleMessage);
  mqtt.onConnected([]() {
    for (uint8_t i = 0; i < channels.count(); i++) publishChannelState(channels.get(i));
    publishInfo();
  });

  // Any slot change (manual, schedule or config) is reported straight away
  channels.onChange([](const Channel& c) {
    publishChannelState(c);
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

  battery.loop();        // GPIO 34, every 2 s
  channels.loop();       // schedules, every 1 s (works offline once the clock is set)

  if (mqttUp && millis() - lastInfoPublish >= INFO_PUBLISH_INTERVAL_MS) {
    publishInfo();
  }
}
