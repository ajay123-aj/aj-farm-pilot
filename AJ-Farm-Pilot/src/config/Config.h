#pragma once

// ================== Device ==================
#define FIRMWARE_VERSION       "1.5.0"
#define DEVICE_NAME            "AJ Farm Pilot"

// ================== WiFi ==================
// Must be the SAME router as the MQTT broker (192.168.29.x), and 2.4 GHz (ESP32 has no 5 GHz)
// Add as many networks as you want: { "SSID", "PASSWORD" }.
// The board scans, then connects to the strongest one in range. If it fails, it tries the
// next one. If none are in range it stays disconnected and rescans every WIFI_RETRY_INTERVAL_MS.
// More networks can be added from the dashboard (header WiFi button); those are saved in flash
// and tried together with these.
#define WIFI_NETWORKS { \
  { "Aj-AHM-Home-2ghz","Aj@26052000" },  /* WiFi 3 */ \
  { "Galaxy S25 1C4B", "Aj@26052000" },  /* WiFi 1 */ \
  { "JioFiber-RRXyL_5G","aighai6OuHoo3aht" },  /* WiFi 2 */ \
}
#define WIFI_RETRY_INTERVAL_MS   5000UL    // rescan every 5 s while no network is connected
#define WIFI_CONNECT_TIMEOUT_MS  10000UL   // give each network 10 s before trying the next one
// ---- Long range ----
#define WIFI_TX_POWER            WIFI_POWER_19_5dBm  // max transmit power. If the board resets when WiFi
                                                     // starts (weak supply), try WIFI_POWER_17dBm
#define WIFI_SCAN_MS_PER_CHANNEL 400       // listen longer on each channel to find weak networks (default 300/100)
#define WIFI_BEACON_TIMEOUT_S    15        // keep a weak link through short fades (ESP32 default: 6 s)
#define WIFI_WEAK_RSSI           (-80)     // at or below this, give the handshake twice as long
#define WIFI_VERIFY_MS           25000UL   // new network from dashboard: MQTT must connect within 25 s
                                           // or the board goes back and does not save it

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
#define MQTT_TOPIC_WIFI_SCAN    MQTT_TOPIC_BASE "/wifi/scan"     // dashboard -> board: any payload = scan now
#define MQTT_TOPIC_WIFI_CONNECT MQTT_TOPIC_BASE "/wifi/connect"  // dashboard -> board: "<ssid>" newline "<password>"
#define MQTT_TOPIC_WIFI_FORGET  MQTT_TOPIC_BASE "/wifi/forget"   // dashboard -> board: "<ssid>"
#define MQTT_TOPIC_WIFI_NETWORKS MQTT_TOPIC_BASE "/wifi/networks" // board -> dashboard: scan result JSON
#define MQTT_TOPIC_WIFI_RESULT  MQTT_TOPIC_BASE "/wifi/result"   // board -> dashboard: {action,ssid,ok,message}
#define MQTT_TOPIC_RESTART      MQTT_TOPIC_BASE "/restart"       // dashboard -> board: "restart" = reboot the ESP32
#define RESTART_DELAY_MS        1000UL                           // wait before rebooting so "offline" reaches the broker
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
