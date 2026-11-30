#pragma once
#include <WiFi.h>
#include "../../models/ConnectionState.h"

class WiFiManager {
public:
  WiFiManager(const char* ssid, const char* password, unsigned long retryMs);

  void begin();
  void loop();                 // call every loop(): handles auto-reconnect
  bool isConnected() const;
  ConnectionState state() const { return _state; }

private:
  void connect();
  void setState(ConnectionState s);

  const char* _ssid;
  const char* _password;
  unsigned long _retryMs;
  unsigned long _lastAttempt = 0;
  ConnectionState _state = ConnectionState::Disconnected;
};
