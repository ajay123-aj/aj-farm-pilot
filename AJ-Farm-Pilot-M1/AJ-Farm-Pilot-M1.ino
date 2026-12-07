/*
 * AJ Farm Pilot M1 - ESP32 (board model "m1", see BOARD_MODEL in src/config/Config.h)
 *
 *  GPIO 18          : LED ON when WiFi connected
 *  GPIO 19          : LED ON when MQTT connected
 *  GPIO 23/25/26/27 : relays - Light 1-4 (manual or scheduled from AJ Farm Dashboard)
 *  GPIO 16/17/32/33 : relays - Pump 1-4 (manual / schedule / auto by tank level / auto by soil
 *                     moisture). Each pump can
 *                     follow the tank water sensor with its own limits (don't run below X %,
 *                     stop at Y %), and the soil moisture sensor (skip watering wet soil),
 *                     plus max run time and the power-saving guard.
 *  GPIO 34          : battery voltage (12 V through 100k/22k divider)
 *  GPIO 35          : ZMPT101B - mains (light) present or not
 *  GPIO 4 / 36      : JSN-SR04T tank level (Trig / Echo via 1k-2k divider)
 *  GPIO 39          : capacitive soil moisture sensor (AOUT, sensor on 3.3 V, 100k to GND)
 *
 *  MQTT topics (base = aj-farm/<BOARD_ID>, see src/config/Config.h):
 *    <base>/status          board -> "online"/"offline"                    (retained, last will)
 *    <base>/info            board -> JSON device/WiFi/MQTT/battery/time/channels (retained, every 10 s)
 *    <base>/ch/<n>/set      dashboard -> "ON"/"OFF"/"TOGGLE"   (slot must be in manual mode)
 *    <base>/ch/<n>/config   dashboard -> "mode=schedule;name=Pump 1;rules=d|06:00|06:30|127||;sensor=tank;low=10" (see ChannelService.h)
 *    <base>/ch/<n>/state    board -> "ON"/"OFF"                            (retained)
 *    <base>/wifi/scan       dashboard -> anything: scan for WiFi networks
 *    <base>/wifi/networks   board -> scan result JSON
 *    <base>/wifi/connect    dashboard -> "<ssid>" newline "<password>" (empty password = use saved one / open)
 *    <base>/wifi/forget     dashboard -> "<ssid>" (remove a network added from the dashboard)
 *    <base>/wifi/result     board -> {"action","ssid","ok","message"}
 *    <base>/auto/config     dashboard -> "ps=1;psLimit=30;tankEmpty=150;..." (see AutomationService.h)
 *    <base>/restart         dashboard -> "restart": reboot the board
 *
 *  Required library: "PubSubClient" by Nick O'Leary (Library Manager).
 */
#include "src/config/Config.h"
#include "src/utils/Logger.h"
#include "src/services/LedService.h"
#include "src/services/BatteryService.h"
#include "src/services/TimeService.h"
#include "src/services/ChannelService.h"
#include "src/services/GridService.h"
#include "src/services/TankService.h"
#include "src/services/SoilService.h"
#include "src/services/AutomationService.h"
#include "src/services/DeviceInfoService.h"
#include "src/network/wifi/WiFiManager.h"
#include "src/network/mqtt/MqttManager.h"

static const WiFiCredential WIFI_LIST[] = WIFI_NETWORKS;
WiFiManager wifi(WIFI_LIST, sizeof(WIFI_LIST) / sizeof(WIFI_LIST[0]),
                 WIFI_RETRY_INTERVAL_MS, WIFI_CONNECT_TIMEOUT_MS, WIFI_VERIFY_MS);
MqttManager mqtt(MQTT_BROKER, MQTT_PORT, MQTT_RETRY_INTERVAL_MS);

LedService wifiLed(PIN_LED_WIFI);
LedService mqttLed(PIN_LED_MQTT);
BatteryService battery(PIN_BATTERY_ADC);
GridService grid(PIN_GRID_ADC);
TankService tank(PIN_TANK_TRIG, PIN_TANK_ECHO);
SoilService soil(PIN_SOIL_ADC);
AutomationService automation(battery, grid, tank, soil);
ChannelService channels;

unsigned long lastInfoPublish = 0;
unsigned long lastStatusPublish = 0;
bool infoDue = false;             // something changed: send a details report soon (INFO_MIN_GAP_MS)
uint16_t stateDue = 0;            // bit n-1 set: ch/<n>/state could not be sent yet, retry
unsigned long lastStateRetry = 0;
unsigned long restartAt = 0;
bool lastGrid = false, lastGridSensor = false, lastCharging = false, lastPs = false;   // millis() when a dashboard-requested reboot is due (0 = none)

// A publish fails when the link is too slow (send buffer full) or down. The message is then kept
// as "due" and sent again from loop(), so the dashboard never keeps a wrong ON/OFF.
void publishChannelState(const Channel& c) {
  String topic = String(MQTT_TOPIC_CH_PREFIX) + c.id + "/state";
  uint16_t bit = 1 << (c.id - 1);
  if (mqtt.publish(topic.c_str(), c.on ? "ON" : "OFF", true)) stateDue &= ~bit;
  else stateDue |= bit;
}

void publishInfo() {
  // Re-assert "online" every report interval: heals a stale retained "offline" (e.g. a last-will
  // that the broker published late after a quick WiFi drop). Not with every change-triggered
  // report, to keep traffic low when an output switches often.
  if (!restartAt && (!lastStatusPublish || millis() - lastStatusPublish >= INFO_PUBLISH_INTERVAL_MS)) {
    mqtt.publish(MQTT_TOPIC_STATUS, "online", true);
    lastStatusPublish = millis();
  }
  String json = DeviceInfoService::buildJson(mqtt, wifi, battery, channels, grid, tank, soil, automation);
  lastInfoPublish = millis();
  if (mqtt.publish(MQTT_TOPIC_INFO, json.c_str(), true)) {
    infoDue = false;
  } else {
    infoDue = true;   // retried after INFO_MIN_GAP_MS
    LOG("MAIN", "Info publish failed (%u bytes), will retry", json.length());
  }
}

void handleWifiMessage(const String& topic, const String& payload) {
  String err;
  if (topic == MQTT_TOPIC_WIFI_SCAN) {
    if (!wifi.requestScan(err)) wifi.queueResult("scan", "", false, err);
  } else if (topic == MQTT_TOPIC_WIFI_CONNECT) {
    int nl = payload.indexOf('\n');
    String ssid = nl < 0 ? payload : payload.substring(0, nl);
    String pass = nl < 0 ? "" : payload.substring(nl + 1);
    // Result comes later (after the board has tried the network and is back on MQTT)
    if (!wifi.requestJoin(ssid, pass, err)) wifi.queueResult("connect", ssid, false, err);
  } else if (topic == MQTT_TOPIC_WIFI_FORGET) {
    bool ok = wifi.forget(payload, err);
    wifi.queueResult("forget", payload, ok, ok ? "Forgotten" : err);
    if (ok) publishInfo();
  }
}

void handleRestartMessage(const String& payload) {
  if (payload != "restart") { LOG("MAIN", "Restart ignored: payload must be \"restart\""); return; }
  if (restartAt) return;
  LOG("MAIN", "Restart requested from dashboard, rebooting in %lu ms", RESTART_DELAY_MS);
  // Tell the dashboard now instead of waiting for the broker to notice the dropped connection
  mqtt.publish(MQTT_TOPIC_STATUS, "offline", true);
  restartAt = millis() + RESTART_DELAY_MS;
  if (!restartAt) restartAt = 1;
}

// Topic looks like "aj-farm-pilot/ch/2/set" or "aj-farm-pilot/ch/2/config"
void handleMessage(const String& topic, const String& payload) {
  if (topic.startsWith(MQTT_TOPIC_BASE "/wifi/")) { handleWifiMessage(topic, payload); return; }
  if (topic == MQTT_TOPIC_RESTART) { handleRestartMessage(payload); return; }
  if (topic == MQTT_TOPIC_AUTO_CONFIG) {
    String err;
    if (automation.configure(payload, err)) publishInfo();
    else LOG("MAIN", "Automation config rejected: %s", err.c_str());
    return;
  }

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
  LOG("MAIN", "%s (model %s) v%s starting... board ID '%s'", DEVICE_NAME, BOARD_MODEL, FIRMWARE_VERSION, BOARD_ID);
  LOG("MAIN", "Light outputs: %s", RELAY_ATTACHED_LIGHT ? "RELAY board (pin LOW = ON)" : "LED test, no relays (pin HIGH = ON) - set RELAY_ATTACHED_LIGHT true for relays");
  LOG("MAIN", "Pump outputs: %s", RELAY_ATTACHED_PUMP ? "RELAY board (pin LOW = ON)" : "LED test, no relays (pin HIGH = ON) - set RELAY_ATTACHED_PUMP true for relays");

  TimeService::setZone();  // before channels.begin(): saved date/time rules need the time zone

  wifiLed.begin();
  mqttLed.begin();
  battery.begin();
  grid.begin();
  tank.begin();
  soil.begin();
  automation.begin();
  channels.setPolicy([](Channel& c, bool& want, String& block) { automation.apply(c, want, block); });
  channels.begin();

  wifi.begin();
  TimeService::begin();   // after WiFi init; syncs once the network is up
  mqtt.begin();

  mqtt.subscribe(MQTT_TOPIC_CH_SET);
  mqtt.subscribe(MQTT_TOPIC_CH_CONFIG);
  mqtt.subscribe(MQTT_TOPIC_WIFI_SCAN);
  mqtt.subscribe(MQTT_TOPIC_WIFI_CONNECT);
  mqtt.subscribe(MQTT_TOPIC_WIFI_FORGET);
  mqtt.subscribe(MQTT_TOPIC_RESTART);
  mqtt.subscribe(MQTT_TOPIC_AUTO_CONFIG);
  mqtt.onMessage(handleMessage);
  mqtt.onConnected([]() {
    lastStatusPublish = millis();   // connect() has just published "online"
    for (uint8_t i = 0; i < channels.count(); i++) publishChannelState(channels.get(i));
    publishInfo();
  });

  // Any slot change (manual, schedule or config): the small ON/OFF state goes out at once,
  // the full details report follows within INFO_MIN_GAP_MS (several quick changes share one)
  channels.onChange([](const Channel& c) {
    publishChannelState(c);
    infoDue = true;
  });
}

void loop() {
  if (restartAt && (long)(millis() - restartAt) >= 0) {
    LOG("MAIN", "Restarting now");
    // Clean MQTT disconnect: without it the broker keeps the old session and publishes its
    // last-will "offline" when the rebooted board reconnects - possibly AFTER the new "online",
    // which leaves the dashboard showing a running board as offline.
    mqtt.disconnectClean();
    delay(100);
    Serial.flush();
    ESP.restart();
  }

  wifi.loop();
  bool wifiUp = wifi.isConnected();

  mqtt.loop(wifiUp);
  bool mqttUp = wifiUp && mqtt.isConnected();

  wifiLed.set(wifiUp);   // GPIO 18
  mqttLed.set(mqttUp);   // GPIO 19

  battery.loop();        // GPIO 34, every 2 s
  grid.loop();           // GPIO 35, every 2 s
  tank.loop();           // GPIO 4/36, every 1 s
  soil.loop();           // GPIO 39, every 1 s
  automation.loop();     // power saving on/off
  channels.loop();       // modes + safety blocks, every 1 s (works offline once the clock is set)

  if (mqttUp) {
    wifi.confirmOnline();   // a network picked on the dashboard is only saved once MQTT works on it

    String out;
    if (wifi.takeScanJson(out))   mqtt.publish(MQTT_TOPIC_WIFI_NETWORKS, out.c_str());
    if (wifi.takeResultJson(out)) { mqtt.publish(MQTT_TOPIC_WIFI_RESULT, out.c_str()); publishInfo(); }

    bool g = grid.present(), gs = grid.sensor(), ch = automation.charging(), ps = automation.powerSaving();
    bool flipped = g != lastGrid || gs != lastGridSensor || ch != lastCharging || ps != lastPs;
    lastGrid = g; lastGridSensor = gs; lastCharging = ch; lastPs = ps;
    // ON/OFF messages that did not go out (latest state of each output)
    if (stateDue && millis() - lastStateRetry >= 500) {
      lastStateRetry = millis();
      for (uint8_t i = 0; i < channels.count(); i++) {
        if (stateDue & (1 << i)) publishChannelState(channels.get(i));
      }
    }

    unsigned long sinceInfo = millis() - lastInfoPublish;
    if (flipped || (infoDue && sinceInfo >= INFO_MIN_GAP_MS) || sinceInfo >= INFO_PUBLISH_INTERVAL_MS) publishInfo();
  }
}
