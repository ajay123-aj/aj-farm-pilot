#pragma once

enum class ConnectionState {
  Disconnected,
  Connecting,
  Connected
};

inline const char* toString(ConnectionState s) {
  switch (s) {
    case ConnectionState::Disconnected: return "DISCONNECTED";
    case ConnectionState::Connecting:   return "CONNECTING";
    case ConnectionState::Connected:    return "CONNECTED";
  }
  return "UNKNOWN";
}
