#include "WiFiManager.h"
#include "../../utils/Logger.h"

WiFiManager::WiFiManager(const char* ssid, const char* password, unsigned long retryMs)
  : _ssid(ssid), _password(password), _retryMs(retryMs) {}

void WiFiManager::begin() {
  WiFi.mode(WIFI_STA);
  WiFi.persistent(false);
  WiFi.setAutoReconnect(true);   // ESP32 core also retries on its own
  connect();
}

void WiFiManager::connect() {
  LOG("WIFI", "Connecting to '%s' ...", _ssid);
  WiFi.disconnect();
  WiFi.begin(_ssid, _password);
  _lastAttempt = millis();
  setState(ConnectionState::Connecting);
}

void WiFiManager::loop() {
  if (WiFi.status() == WL_CONNECTED) {
    if (_state != ConnectionState::Connected) {
      setState(ConnectionState::Connected);
      LOG("WIFI", "Connected. IP: %s  RSSI: %d dBm",
          WiFi.localIP().toString().c_str(), WiFi.RSSI());
    }
    return;
  }

  // Not connected
  if (_state == ConnectionState::Connected) {
    LOG("WIFI", "Connection lost!");
    setState(ConnectionState::Disconnected);
  }

  // Non-blocking retry every _retryMs
  if (millis() - _lastAttempt >= _retryMs) {
    connect();
  }
}

bool WiFiManager::isConnected() const {
  return WiFi.status() == WL_CONNECTED;
}

void WiFiManager::setState(ConnectionState s) {
  if (s == _state) return;
  _state = s;
  LOG("WIFI", "State -> %s", toString(s));
}
