#include "MqttManager.h"
#include "../../config/Config.h"
#include "../../utils/Logger.h"

MqttManager* MqttManager::_instance = nullptr;

MqttManager::MqttManager(const char* host, uint16_t port, unsigned long retryMs)
  : _client(_net), _host(host), _port(port), _retryMs(retryMs) {
  _instance = this;
}

void MqttManager::begin() {
  // Unique client id from chip MAC
  uint64_t mac = ESP.getEfuseMac();
  char id[13];
  snprintf(id, sizeof(id), "%04X%08lX", (unsigned)(uint16_t)(mac >> 32), (unsigned long)(uint32_t)mac);
  _clientId = String(MQTT_CLIENT_PREFIX) + id;

  _client.setServer(_host, _port);
  _client.setCallback(MqttManager::handleRaw);
  _client.setBufferSize(MQTT_BUFFER_SIZE);
  _client.setKeepAlive(30);
  _client.setSocketTimeout(5);   // limit how long connect() can block
}

void MqttManager::subscribe(const char* topic) {
  if (_subCount < MAX_SUBS) _subs[_subCount++] = topic;
  if (_client.connected()) _client.subscribe(topic);
}

void MqttManager::connect() {
  _lastAttempt = millis();
  _attemptedOnce = true;
  setState(ConnectionState::Connecting);

  const char* user = strlen(MQTT_USERNAME) ? MQTT_USERNAME : nullptr;
  const char* pass = strlen(MQTT_PASSWORD) ? MQTT_PASSWORD : nullptr;

  // Last-will: broker publishes "offline" if the device drops unexpectedly
  bool ok = _client.connect(_clientId.c_str(), user, pass,
                            MQTT_TOPIC_STATUS, 1, true, "offline");
  if (ok) {
    _connectedSince = millis();
    _reconnects++;
    _net.setNoDelay(true);   // send small messages (ch/<n>/state) at once instead of batching them
    setState(ConnectionState::Connected);
    _client.publish(MQTT_TOPIC_STATUS, "online", true);
    for (uint8_t i = 0; i < _subCount; i++) {
      _client.subscribe(_subs[i]);
      LOG("MQTT", "Subscribed to %s", _subs[i]);
    }
    if (_onConnected) _onConnected();
  } else {
    setState(ConnectionState::Disconnected);
    int rc = _client.state();
    const char* why =
      rc == -4 ? "timeout - broker did not answer" :
      rc == -3 ? "connection lost" :
      rc == -2 ? "cannot reach broker (wrong IP, different network, or firewall)" :
      rc == -1 ? "disconnected" :
      rc ==  1 ? "bad protocol version" :
      rc ==  2 ? "client ID rejected" :
      rc ==  3 ? "broker unavailable" :
      rc ==  4 ? "bad username/password" :
      rc ==  5 ? "not authorized" : "unknown";
    LOG("MQTT", "Connect to %s:%u failed, rc=%d (%s). My IP: %s. Retry in %lu ms",
        _host, _port, rc, why, WiFi.localIP().toString().c_str(), _retryMs);
  }
}

void MqttManager::loop(bool wifiConnected) {
  if (!wifiConnected) {
    if (_state != ConnectionState::Disconnected) {
      _client.disconnect();
      setState(ConnectionState::Disconnected);
    }
    _attemptedOnce = false;   // connect immediately once WiFi is back
    return;
  }

  if (_client.connected()) {
    _client.loop();
    return;
  }

  if (_state == ConnectionState::Connected) {
    LOG("MQTT", "Connection lost!");
    setState(ConnectionState::Disconnected);
  }

  if (!_attemptedOnce || millis() - _lastAttempt >= _retryMs) {
    connect();
  }
}

bool MqttManager::isConnected() {
  return _client.connected();
}

void MqttManager::disconnectClean() {
  if (!_client.connected()) return;
  _client.disconnect();   // sends DISCONNECT, so a later reconnect can't trigger a stale "offline" will
  _net.stop();
  setState(ConnectionState::Disconnected);
}

bool MqttManager::publish(const char* topic, const char* payload, bool retained) {
  if (!_client.connected()) return false;
  return _client.publish(topic, payload, retained);
}

void MqttManager::setState(ConnectionState s) {
  if (s == _state) return;
  _state = s;
  LOG("MQTT", "State -> %s", toString(s));
}

void MqttManager::handleRaw(char* topic, uint8_t* payload, unsigned int length) {
  String msg;
  msg.reserve(length);
  for (unsigned int i = 0; i < length; i++) msg += (char)payload[i];
  LOG("MQTT", "Message [%s]: %s", topic, msg.c_str());
  if (_instance && _instance->_onMessage) _instance->_onMessage(String(topic), msg);
}
