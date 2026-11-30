#pragma once

// ================== Device ==================
#define FIRMWARE_VERSION       "1.4.0"
#define DEVICE_NAME            "AJ Farm Pilot"

// ================== WiFi ==================
// Must be the SAME router as the MQTT broker (192.168.29.x), and 2.4 GHz (ESP32 has no 5 GHz)
#define WIFI_SSID              "Galaxy S25 1C4B"
#define WIFI_PASSWORD          "Aj@26052000"
#define WIFI_RETRY_INTERVAL_MS 5000UL   // retry every 5 s while disconnected

// ================== MQTT ==================
#define MQTT_BROKER            "192.168.29.137"
#define MQTT_PORT              1883
#define MQTT_USERNAME          ""        // leave empty if broker has no auth
#define MQTT_PASSWORD          ""
#define MQTT_CLIENT_PREFIX     "aj-farm-pilot-"
#define MQTT_RETRY_INTERVAL_MS 5000UL
#define MQTT_BUFFER_SIZE       4096      // info JSON with 3 slots x 6 rules is up to ~3 KB

// Topics (dashboard uses the same ones - keep in sync with its MQTT_TOPIC_BASE in .env)
#define MQTT_TOPIC_BASE        "aj-farm-pilot"
#define MQTT_TOPIC_STATUS      MQTT_TOPIC_BASE "/status"        // "online"/"offline" (retained, LWT)
#define MQTT_TOPIC_INFO        MQTT_TOPIC_BASE "/info"          // JSON: device/WiFi/MQTT/battery/channels (retained)
#define MQTT_TOPIC_CH_PREFIX   MQTT_TOPIC_BASE "/ch/"           // + "<n>/set" | "<n>/config" | "<n>/state"
#define MQTT_TOPIC_CH_SET      MQTT_TOPIC_CH_PREFIX "+/set"     // dashboard -> board: "ON"/"OFF"/"TOGGLE" (manual mode)
#define MQTT_TOPIC_CH_CONFIG   MQTT_TOPIC_CH_PREFIX "+/config"  // dashboard -> board: mode, name, schedule (see ChannelService)
#define INFO_PUBLISH_INTERVAL_MS 10000UL                        // send details every 10 s

// ================== Control LED slots (channels) ==================
#define CHANNEL_COUNT          3
#define CHANNEL_PINS           { 23, 25, 26 }   // slot 1, 2, 3
#define CHANNEL_MAX_RULES      6                // schedule rules per slot (daily, one-time, repeat)

// ================== Time (needed for schedules) ==================
#define TIME_ZONE              "IST-5:30"       // POSIX TZ; India = UTC+5:30
#define NTP_SERVER_1           "pool.ntp.org"
#define NTP_SERVER_2           "time.google.com"

// ================== Pins ==================
#define PIN_LED_WIFI           18       // ON = WiFi connected
#define PIN_LED_MQTT           19       // ON = MQTT connected
#define PIN_BATTERY_ADC        34       // battery voltage via divider (ADC1 pin - works with WiFi on)

// ================== Battery (9V through voltage divider) ==================
//   Battery + ── R1 100k ──┬── GPIO 34
//                          R2 33k
//   GND ───────────────────┘
#define BATTERY_R1_OHMS        100000.0f
#define BATTERY_R2_OHMS        33000.0f
#define BATTERY_CALIBRATION    1.00f    // multimeter reading / dashboard reading, if they differ
#define BATTERY_PRESENT_MIN_V  3.0f     // below this = no battery (e.g. running on USB)
#define BATTERY_LOW_PERCENT    20       // flag as low at or below this
#define BATTERY_SAMPLE_MS      2000UL   // read the battery every 2 s

// ================== Serial ==================
#define SERIAL_BAUD            115200
