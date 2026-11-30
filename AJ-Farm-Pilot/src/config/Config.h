#pragma once

// ================== Device ==================
#define FIRMWARE_VERSION       "1.1.0"
#define DEVICE_NAME            "AJ Farm Pilot"

// ================== WiFi ==================
// Must be the SAME router as the MQTT broker (192.168.29.x), and 2.4 GHz (ESP32 has no 5 GHz)
#define WIFI_SSID              "JioFiber-RRXyL"
#define WIFI_PASSWORD          "YOUR_JIOFIBER_PASSWORD"
#define WIFI_RETRY_INTERVAL_MS 5000UL   // retry every 5 s while disconnected

// ================== MQTT ==================
#define MQTT_BROKER            "192.168.29.137"
#define MQTT_PORT              1883
#define MQTT_USERNAME          ""        // leave empty if broker has no auth
#define MQTT_PASSWORD          ""
#define MQTT_CLIENT_PREFIX     "aj-farm-pilot-"
#define MQTT_RETRY_INTERVAL_MS 5000UL
#define MQTT_BUFFER_SIZE       1024      // info JSON is ~600 bytes

// Topics (dashboard uses the same ones - keep in sync with its .env)
#define MQTT_TOPIC_STATUS      "aj-farm-pilot/status"     // "online"/"offline" (retained, LWT)
#define MQTT_TOPIC_INFO        "aj-farm-pilot/info"       // JSON: WiFi + MQTT + device (retained)
#define MQTT_TOPIC_LED_SET     "aj-farm-pilot/led/set"    // dashboard -> board: "ON"/"OFF"/"TOGGLE"
#define MQTT_TOPIC_LED_STATE   "aj-farm-pilot/led/state"  // board -> dashboard: "ON"/"OFF" (retained)
#define INFO_PUBLISH_INTERVAL_MS 10000UL                  // send WiFi/MQTT details every 10 s

// ================== Pins ==================
#define PIN_LED_WIFI           18       // ON = WiFi connected
#define PIN_LED_MQTT           19       // ON = MQTT connected
#define PIN_LED_CONTROL        23       // controlled from dashboard

// ================== Serial ==================
#define SERIAL_BAUD            115200
