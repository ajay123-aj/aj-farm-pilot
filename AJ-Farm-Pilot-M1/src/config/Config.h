#pragma once

// ================== Device ==================
// Board model: this folder is the firmware for model M1 (ESP32, 4 lights + 4 pumps, tank / mains /
// battery sensors). A future M2 gets its own folder (AJ-Farm-Pilot-M2). Pick the same model when
// adding the board on the dashboard; the board reports it in its info message.
#define BOARD_MODEL            "m1"
#define FIRMWARE_VERSION       "2.3.0"
#define DEVICE_NAME            "AJ Farm Pilot M1"

// ================== Board ID ==================
// Every board needs its own ID. Add the board on the dashboard first (Boards page): it gives you the
// ID and the MQTT settings to paste here. Must be the SAME ID as on the dashboard.
// Lowercase letters, digits and '-', 3-32 characters. All MQTT topics start with "aj-farm/<BOARD_ID>/".
#define BOARD_ID               "farm-7mus"

// ================== WiFi ==================
// Must be the SAME router as the MQTT broker (192.168.29.x), and 2.4 GHz (ESP32 has no 5 GHz)
// Add as many networks as you want: { "SSID", "PASSWORD" }, separated by commas, all on ONE line.
// The board scans, then connects to the strongest one in range. If it fails, it tries the
// next one. If none are in range it stays disconnected and rescans every WIFI_RETRY_INTERVAL_MS.
// More networks can be added from the dashboard (header WiFi button); those are saved in flash
// and tried together with these.
// One line on purpose: no "\" line continuations that an editor or copy-paste can break.
#define WIFI_NETWORKS { { "Aj-AHM-Home-2ghz", "Aj@26052000" }, { "Galaxy S25 1C4B", "Aj@26052000" }, { "JioFiber-RRXyL_5G", "aighai6OuHoo3aht" } }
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
// Same broker, port, username and password as entered for this board on the dashboard.
#define MQTT_BROKER            "192.168.29.137"
#define MQTT_PORT              1883
#define MQTT_USERNAME          ""        // leave empty if broker has no auth
#define MQTT_PASSWORD          ""
#define MQTT_CLIENT_PREFIX     "aj-farm-" BOARD_ID "-"   // + chip MAC, unique per board
#define MQTT_RETRY_INTERVAL_MS 5000UL
#define MQTT_BUFFER_SIZE       12288     // info JSON with 8 channels x 6 rules is up to ~8 KB

// Topics: "aj-farm/<BOARD_ID>/..." - the dashboard builds the same ones from the board ID
#define MQTT_TOPIC_BASE        "aj-farm/" BOARD_ID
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
#define MQTT_TOPIC_AUTO_CONFIG  MQTT_TOPIC_BASE "/auto/config"  // dashboard -> board: power saving + tank settings
#define MQTT_TOPIC_RESTART      MQTT_TOPIC_BASE "/restart"       // dashboard -> board: "restart" = reboot the ESP32
#define RESTART_DELAY_MS        1000UL                           // wait before rebooting so "offline" reaches the broker
#define INFO_PUBLISH_INTERVAL_MS 10000UL                        // send details every 10 s
#define INFO_MIN_GAP_MS          1000UL                         // after a change: at most one details report per second
                                                                // (the small ch/<n>/state message is still sent at once)

// ================== Relay outputs (channels) ==================
//  1-4 : 230 V lights      (relay module A, 4 ch)        "Light 1".."Light 4"
//  5-8 : water pumps       (relay module B, 4 ch)        "Pump 1".."Pump 4"
// Each pump can use the tank water sensor, with its own settings (dashboard: pump settings ->
// Water sensor): don't run below X %, stop at Y %, "auto by level" start %, max run time.
// Each pump can also use the soil moisture sensor: skip watering while the soil is wet, or
// "auto by moisture" (water when soil <= dry %, stop at >= wet %).
#define CHANNEL_COUNT          8
#define CHANNEL_PINS           { 23, 25, 26, 27, 16, 17, 32, 33 }
#define CHANNEL_KINDS          "LLLLPPPP"       // one letter per output: L = light, P = pump
// Factory water-sensor setup (same as firmware 2.1; change it per pump on the dashboard):
#define SENSOR_DRIP_ID         5    // Pump 1 uses the tank sensor: won't run below AUTO_DRY_RUN %
#define SENSOR_FILL_ID         6    // Pump 2 uses the tank sensor to fill it: stops at AUTO_FILL_STOP %,
                                    // max run AUTO_FILL_MAX_MIN, auto-by-level start AUTO_FILL_START %
#define CHANNEL_MAX_RULES      6                // schedule rules per channel (daily, one-time, repeat)
// ---- Relay or LED on the output pins? (change before uploading) ----
// Set separately for the light outputs (relay module A) and the pump outputs (relay module B):
//   true  = relay board connected (Electrobot): pin LOW = relay ON
//   false = testing with plain LEDs on the pins: pin HIGH = LED ON
// If the dashboard says ON but the relay is OFF (or the other way round), this is set wrong.
#define RELAY_ATTACHED_LIGHT   true           // outputs marked L in CHANNEL_KINDS
#define RELAY_ATTACHED_PUMP    false            // outputs marked P in CHANNEL_KINDS

// ================== Time (needed for schedules) ==================
#define TIME_ZONE              "IST-5:30"       // POSIX TZ; India = UTC+5:30
#define NTP_SERVER_1           "pool.ntp.org"
#define NTP_SERVER_2           "time.google.com"

// ================== Pins ==================
#define PIN_LED_WIFI           18       // ON = WiFi connected
#define PIN_LED_MQTT           19       // ON = MQTT connected
#define PIN_BATTERY_ADC        34       // battery voltage via divider (ADC1 pin - works with WiFi on)
#define PIN_GRID_ADC           35       // ZMPT101B OUT (module powered from 3.3 V)
#define PIN_TANK_TRIG          4        // JSN-SR04T Trig
#define PIN_TANK_ECHO          36       // JSN-SR04T Echo through 1k / 2k divider (5 V -> 3.3 V)
#define PIN_SOIL_ADC           39       // capacitive soil moisture sensor AOUT (sensor powered from 3.3 V),
                                        // + 100k from GPIO 39 to GND so "no sensor" reads 0 V

// ================== Battery (12 V lead-acid through voltage divider) ==================
//   Battery + (after fuse) ── R1 100k ──┬── GPIO 34
//                                      R2 22k  (+ 100 nF to GND)
//   GND ───────────────────────────────┘
// 14.7 V while charging -> 2.65 V on the pin (ADC limit ~3.1 V).
#define BATTERY_R1_OHMS        100000.0f
#define BATTERY_R2_OHMS        22000.0f
#define BATTERY_CALIBRATION    1.00f    // multimeter reading / dashboard reading, if they differ
#define BATTERY_PRESENT_MIN_V  6.0f     // below this = no battery (e.g. running on USB)
#define BATTERY_LOW_PERCENT    20       // flag as low at or below this
#define BATTERY_SAMPLE_MS      2000UL   // read the battery every 2 s
#define BATTERY_CHARGING_V     13.3f    // at or above this a charger must be pushing current in
#define BATTERY_CHARGE_NEEDS_GRID true  // true = also require mains (230 V charger). false for solar

// ================== Grid / mains detection (ZMPT101B) ==================
#define GRID_SAMPLE_MS         2000UL   // check mains every 2 s (takes ~40 ms)
#define GRID_PRESENT_MV        60.0f    // ZMPT output above this (mV RMS) = mains present
#define GRID_VOLTS_PER_MV      0.33f    // calibration: mains V / ZMPT mV RMS. Measure mains with a multimeter,
                                        // read rmsMv on the dashboard, set this = volts / rmsMv
// Sensor-attached check. GPIO 35 has no internal pull resistor, so with no ZMPT101B it floats and
// picks up noise that looks like AC. A real module (powered from 3.3 V) sits at a ~1.65 V DC bias and
// a real mains wave crosses that bias ~4 times in the 40 ms sample (50 Hz). Anything else = no sensor.
// For a rock-solid "no sensor" reading add a 100k resistor from GPIO 35 to GND (doesn't affect the module).
#define GRID_BIAS_MIN_MV       1000     // module DC bias must be inside this window...
#define GRID_BIAS_MAX_MV       2300     // ...or the board reports "no sensor"

// ================== Tank level (JSN-SR04T) ==================
#define TANK_SAMPLE_MS         1000UL   // one ping per second, median of the last 5
#define TANK_MIN_CM            20       // sensor blind zone - closer readings are rejected
#define TANK_MAX_CM            600
// Sensor-attached check. GPIO 36 has no internal pull resistor, so with no sensor it floats and noise
// looks like echoes. A ping only counts if Echo is LOW before the trigger and rises within
// TANK_ECHO_START_US after it; a reading only counts if 3 of the last 5 pings agree within
// TANK_AGREE_CM. The 1k/2k Echo divider also pulls the pin to GND, so keep it on the board.
#define TANK_ECHO_START_US     6000UL   // JSN-SR04T raises Echo ~1-2 ms after the trigger
#define TANK_AGREE_CM          8        // pings this close to the median agree (water ripples)

// ================== Soil moisture (capacitive sensor v1.2 / v2.0) ==================
// Power the sensor from 3.3 V (at 5 V its output can go above what the ESP32 pin can read).
// Calibrate on the dashboard (Water settings -> Soil moisture): dry mV = sensor in dry soil or air,
// wet mV = sensor in water. These are only the defaults.
#define SOIL_SAMPLE_MS         1000UL   // read the soil sensor every second
#define SOIL_DRY_MV            2600     // default: reading in dry soil / air   (= 0 %)
#define SOIL_WET_MV            1200     // default: reading in water            (= 100 %)
#define SOIL_MIN_MV            150      // below this = no sensor (100k pull-down to GND reads ~0)
#define SOIL_MAX_MV            3100     // above this = not a valid reading
#define SOIL_NOISE_MV          250      // readings in one sample spread more than this = floating pin
#define SOIL_PUMP_DRY          35       // % - default for a pump: "auto by moisture" starts at or below
#define SOIL_PUMP_WET          60       // % - default for a pump: stops / skips watering at or above
#define SOIL_HYST              5        // % - schedule skipped as wet resumes once soil is this much below wet %

// ================== Automation defaults (all changeable from the dashboard) ==================
// The fill / dry-run / max-run values are the defaults for each pump's own water-sensor settings.
#define AUTO_PS_ENABLED        false    // power saving off until switched on
#define AUTO_PS_LIMIT          30       // % - pumps blocked at or below this
#define AUTO_PS_RESUME         35       // % - pumps allowed again at or above this (or when charging)
#define AUTO_TANK_EMPTY_CM     150      // sensor -> tank bottom
#define AUTO_TANK_FULL_CM      30       // sensor -> full water line (keep >= 25 cm)
#define AUTO_TANK_LITRES       1000     // 0 = don't show litres
#define AUTO_FILL_START        30       // % - level mode starts the fill pump at or below this
#define AUTO_FILL_STOP         95       // % - fill pump always stops at or above this (overflow guard)
#define AUTO_DRY_RUN           10       // % - drip pumps blocked below this (dry-run guard)
#define AUTO_FILL_MAX_MIN      60       // fill pumps safety: max minutes per run, then 30 min rest
#define AUTO_FILL_REST_MIN     30

// ================== Serial ==================
#define SERIAL_BAUD            115200
