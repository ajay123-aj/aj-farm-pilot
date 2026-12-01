#pragma once
#include <WiFi.h>
#include "../../models/ConnectionState.h"

struct WiFiCredential {
  const char* ssid;
  const char* password;
};

// Multi-network WiFi.
//  - Known networks = built-in ones (Config.h) + ones added from the dashboard (saved in flash).
//  - Scans, connects to the strongest known network in range, falls through to the next one on
//    failure, and rescans automatically when the link drops.
//  - Dashboard can ask for a scan, join a new network (saved only if the MQTT broker is reachable
//    from it, otherwise the board goes back to its previous network), or forget a saved one.
class WiFiManager {
public:
  static constexpr int MAX_BUILTIN = 10;
  static constexpr int MAX_SAVED   = 8;
  static constexpr int MAX_KNOWN   = MAX_BUILTIN + MAX_SAVED;

  WiFiManager(const WiFiCredential* builtin, int count,
              unsigned long retryMs, unsigned long connectTimeoutMs, unsigned long verifyMs);

  void begin();
  void loop();                 // call every loop(): handles scan / connect / failover
  bool isConnected() const;
  ConnectionState state() const { return _state; }

  // ---- dashboard requests ----
  bool requestScan(String& err);                                    // result -> takeScanJson()
  bool requestJoin(const String& ssid, const String& pass, String& err);
  bool forget(const String& ssid, String& err);
  void confirmOnline();        // call when MQTT is connected (finishes a join)

  // ---- outputs for the main loop to publish (each returns true once) ----
  bool takeScanJson(String& out);
  bool takeResultJson(String& out);
  void queueResult(const char* action, const String& ssid, bool ok, const String& msg);

  String knownJson() const;    // "saved":[...],"builtin":[...]  (no passwords)

private:
  enum class Phase { Waiting, Scanning, Connecting, Connected, Joining, Verifying };

  int  knownCount() const { return _savedCount + _builtinCount; }
  const char* ssidAt(int i) const;   // saved first, then built-in
  const char* passAt(int i) const;
  bool isSaved(int i) const { return i < _savedCount; }
  int  findSaved(const String& ssid) const;
  bool isKnown(const String& ssid) const;
  bool lookupPassword(const String& ssid, String& pass) const;

  void loadSaved();
  void storeSaved();
  void addSaved(const String& ssid, const String& pass);

  void applyRadioSettings();
  void startScan();
  void handleScanResult(int found);
  void logNearby(int found);
  void connectCandidate();
  void rememberLink(const String& pass);
  unsigned long timeoutFor(int rssi) const;
  void finishUserScan(int found);
  void failJoin(const String& why);
  void setState(ConnectionState s);

  const WiFiCredential* _builtin;
  int _builtinCount;
  String _savedSsid[MAX_SAVED];
  String _savedPass[MAX_SAVED];
  int _savedCount = 0;

  unsigned long _retryMs;
  unsigned long _connectTimeoutMs;
  unsigned long _verifyMs;

  Phase _phase = Phase::Waiting;
  unsigned long _phaseStart = 0;

  int _candidates[MAX_KNOWN];   // indexes into known list, strongest signal first
  int _candRssi[MAX_KNOWN];
  int _candChannel[MAX_KNOWN];  // channel + access point of the strongest AP seen for that SSID,
  uint8_t _candBssid[MAX_KNOWN][6];  // so the board joins it directly (no second scan at the edge)
  int _candidateCount = 0;
  int _candidatePos = 0;
  bool _passiveNext = false;    // alternate active / passive scans while nothing is found

  // Last working link: on a drop the board first rejoins it directly before a full rescan
  bool _rejoin = false;
  bool _haveLast = false;
  String _lastSsid, _lastPass;
  uint8_t _lastBssid[6];
  int _lastChannel = 0;

  bool _userScan = false;       // a dashboard scan is running (while connected)
  unsigned long _userScanStart = 0;

  String _joinSsid, _joinPass;  // network being tried from the dashboard
  bool _online = false;         // set by confirmOnline() while verifying

  String _scanJson;   bool _scanReady = false;
  String _resultJson; bool _resultReady = false;

  ConnectionState _state = ConnectionState::Disconnected;
};
