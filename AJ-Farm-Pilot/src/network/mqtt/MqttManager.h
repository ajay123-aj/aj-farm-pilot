#pragma once
#include <WiFi.h>
#include <PubSubClient.h>
#include <functional>
#include "../../models/ConnectionState.h"

class MqttManager {
public:
  using MessageHandler   = std::function<void(const String& topic, const String& payload)>;
  using ConnectedHandler = std::function<void()>;

  MqttManager(const char* host, uint16_t port, unsigned long retryMs);

  void begin();
  void loop(bool wifiConnected);   // call every loop()
  bool isConnected();
  bool publish(const char* topic, const char* payload, bool retained = false);
  void subscribe(const char* topic);
  void disconnectClean();          // proper MQTT DISCONNECT: broker drops the last-will ("offline")

  void onMessage(MessageHandler h)     { _onMessage = h; }
  void onConnected(ConnectedHandler h) { _onConnected = h; }

  ConnectionState state() const { return _state; }
  const String& clientId() const { return _clientId; }
  const char* host() const { return _host; }
  uint16_t port() const { return _port; }
  unsigned long connectedSince() const { return _connectedSince; }
  uint32_t reconnectCount() const { return _reconnects; }

private:
  void connect();
  void setState(ConnectionState s);
  static void handleRaw(char* topic, uint8_t* payload, unsigned int length);
  static MqttManager* _instance;

  WiFiClient _net;
  PubSubClient _client;
  const char* _host;
  uint16_t _port;
  unsigned long _retryMs;
  unsigned long _lastAttempt = 0;
  unsigned long _connectedSince = 0;
  uint32_t _reconnects = 0;
  bool _attemptedOnce = false;
  String _clientId;
  ConnectionState _state = ConnectionState::Disconnected;

  static const uint8_t MAX_SUBS = 8;
  const char* _subs[MAX_SUBS];
  uint8_t _subCount = 0;

  MessageHandler _onMessage;
  ConnectedHandler _onConnected;
};
