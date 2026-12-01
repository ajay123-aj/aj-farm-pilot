#include "WiFiManager.h"
#include <Preferences.h>
#include <esp_wifi.h>
#include "../../config/Config.h"
#include "../../utils/Logger.h"
#include "../../utils/JsonUtil.h"

static const char* PREF_NS = "wifi";      // flash storage for networks added from the dashboard
static const int   MAX_SCAN_LIST = 30;    // networks reported back to the dashboard

WiFiManager::WiFiManager(const WiFiCredential* builtin, int count,
                         unsigned long retryMs, unsigned long connectTimeoutMs, unsigned long verifyMs)
  : _builtin(builtin),
    _builtinCount(count > MAX_BUILTIN ? MAX_BUILTIN : count),
    _retryMs(retryMs),
    _connectTimeoutMs(connectTimeoutMs),
    _verifyMs(verifyMs) {}

void WiFiManager::begin() {
  loadSaved();
  WiFi.mode(WIFI_STA);
  WiFi.persistent(false);
  WiFi.setAutoReconnect(false);   // we pick the network ourselves (failover between SSIDs)
  applyRadioSettings();
  LOG("WIFI", "%d built-in + %d saved network(s)", _builtinCount, _savedCount);
  startScan();
}

// Long-range tuning: full transmit power, radio always awake, tolerant of a few missed beacons.
void WiFiManager::applyRadioSettings() {
  WiFi.setTxPower(WIFI_TX_POWER);
  WiFi.setSleep(false);                            // modem sleep misses beacons on a weak link
  WiFi.setScanMethod(WIFI_ALL_CHANNEL_SCAN);       // when joining without a known AP: look at every channel
  WiFi.setSortMethod(WIFI_CONNECT_AP_BY_SIGNAL);   // several APs with the same name: take the strongest
  WiFi.setScanActiveMinTime(WIFI_SCAN_MS_PER_CHANNEL / 2);
  esp_wifi_set_inactive_time(WIFI_IF_STA, WIFI_BEACON_TIMEOUT_S);  // default 6 s drops weak links too fast
  LOG("WIFI", "Radio: TX %.1f dBm, sleep off, %lu ms/channel scan, beacon timeout %d s",
      WiFi.getTxPower() / 4.0f, (unsigned long)WIFI_SCAN_MS_PER_CHANNEL, WIFI_BEACON_TIMEOUT_S);
}

// Weak networks get more time to finish the handshake
unsigned long WiFiManager::timeoutFor(int rssi) const {
  return rssi <= WIFI_WEAK_RSSI ? _connectTimeoutMs * 2 : _connectTimeoutMs;
}

void WiFiManager::rememberLink(const String& pass) {
  _lastSsid = WiFi.SSID();
  _lastPass = pass;
  memcpy(_lastBssid, WiFi.BSSID(), 6);
  _lastChannel = WiFi.channel();
  _haveLast = true;
}

/* ---------------- known networks ---------------- */

const char* WiFiManager::ssidAt(int i) const {
  return i < _savedCount ? _savedSsid[i].c_str() : _builtin[i - _savedCount].ssid;
}

const char* WiFiManager::passAt(int i) const {
  return i < _savedCount ? _savedPass[i].c_str() : _builtin[i - _savedCount].password;
}

int WiFiManager::findSaved(const String& ssid) const {
  for (int i = 0; i < _savedCount; i++) if (_savedSsid[i] == ssid) return i;
  return -1;
}

bool WiFiManager::isKnown(const String& ssid) const {
  for (int i = 0; i < knownCount(); i++) if (ssid == ssidAt(i)) return true;
  return false;
}

bool WiFiManager::lookupPassword(const String& ssid, String& pass) const {
  for (int i = 0; i < knownCount(); i++) {
    if (ssid == ssidAt(i)) { pass = passAt(i); return true; }
  }
  return false;
}

void WiFiManager::loadSaved() {
  Preferences p;
  if (!p.begin(PREF_NS, true)) return;   // nothing saved yet
  int n = p.getUChar("n", 0);
  _savedCount = 0;
  for (int i = 0; i < n && i < MAX_SAVED; i++) {
    String s = p.getString(("s" + String(i)).c_str(), "");
    if (!s.length()) continue;
    _savedSsid[_savedCount] = s;
    _savedPass[_savedCount] = p.getString(("p" + String(i)).c_str(), "");
    _savedCount++;
  }
  p.end();
}

void WiFiManager::storeSaved() {
  Preferences p;
  if (!p.begin(PREF_NS, false)) {
    LOG("WIFI", "Could not open flash storage");
    return;
  }
  p.clear();
  p.putUChar("n", _savedCount);
  for (int i = 0; i < _savedCount; i++) {
    p.putString(("s" + String(i)).c_str(), _savedSsid[i]);
    p.putString(("p" + String(i)).c_str(), _savedPass[i]);
  }
  p.end();
}

void WiFiManager::addSaved(const String& ssid, const String& pass) {
  // Already built in with the same password: nothing to save
  for (int i = 0; i < _builtinCount; i++) {
    if (ssid == _builtin[i].ssid && pass == _builtin[i].password) return;
  }
  int i = findSaved(ssid);
  if (i >= 0) {
    if (_savedPass[i] == pass) return;
    _savedPass[i] = pass;               // new password for a saved network
  } else {
    if (_savedCount == MAX_SAVED) {     // full: drop the oldest
      for (int k = 1; k < MAX_SAVED; k++) { _savedSsid[k - 1] = _savedSsid[k]; _savedPass[k - 1] = _savedPass[k]; }
      _savedCount--;
    }
    _savedSsid[_savedCount] = ssid;
    _savedPass[_savedCount] = pass;
    _savedCount++;
  }
  storeSaved();
  LOG("WIFI", "Saved '%s' (%d saved)", ssid.c_str(), _savedCount);
}

String WiFiManager::knownJson() const {
  String j = "\"saved\":[";
  for (int i = 0; i < _savedCount; i++) {
    if (i) j += ",";
    j += "\"" + jsonEscape(_savedSsid[i]) + "\"";
  }
  j += "],\"builtin\":[";
  for (int i = 0; i < _builtinCount; i++) {
    if (i) j += ",";
    j += "\"" + jsonEscape(_builtin[i].ssid) + "\"";
  }
  j += "]";
  return j;
}

/* ---------------- automatic connect / failover ---------------- */

void WiFiManager::startScan() {
  _userScan = false;
  _rejoin = false;
  WiFi.disconnect();
  WiFi.scanDelete();
  // Longer listening per channel finds weak access points that a quick scan misses.
  // Active scans ask APs to answer; passive scans just listen for beacons. When nothing
  // known was found, the next scan switches mode (some routers answer probes poorly).
  bool passive = _passiveNext;
  WiFi.scanNetworks(true, false, passive, WIFI_SCAN_MS_PER_CHANNEL);
  _phase = Phase::Scanning;
  _phaseStart = millis();
  setState(ConnectionState::Connecting);
  LOG("WIFI", "Scanning for known networks (%s) ...", passive ? "passive" : "active");
}

void WiFiManager::handleScanResult(int found) {
  _candidateCount = 0;
  _candidatePos = 0;

  // Saved networks come first, so on equal signal (same SSID in both lists) the saved password wins
  for (int k = 0; k < knownCount(); k++) {
    int best = -1;
    for (int i = 0; i < found; i++) {
      if (WiFi.SSID(i) == ssidAt(k) && (best < 0 || WiFi.RSSI(i) > WiFi.RSSI(best))) best = i;
    }
    if (best < 0) continue;  // not in range
    int rssi = WiFi.RSSI(best);

    // insert sorted by RSSI (strongest first)
    int pos = _candidateCount;
    while (pos > 0 && _candRssi[pos - 1] < rssi) {
      _candidates[pos] = _candidates[pos - 1];
      _candRssi[pos] = _candRssi[pos - 1];
      _candChannel[pos] = _candChannel[pos - 1];
      memcpy(_candBssid[pos], _candBssid[pos - 1], 6);
      pos--;
    }
    _candidates[pos] = k;
    _candRssi[pos] = rssi;
    _candChannel[pos] = WiFi.channel(best);
    memcpy(_candBssid[pos], WiFi.BSSID(best), 6);
    _candidateCount++;
    LOG("WIFI", "  found '%s' %d dBm ch %ld %s%s", ssidAt(k), rssi, (long)WiFi.channel(best),
        WiFi.BSSIDstr(best).c_str(), isSaved(k) ? " [saved]" : "");
  }

  if (_candidateCount == 0) {
    logNearby(found);
    WiFi.scanDelete();
    _passiveNext = !_passiveNext;
    LOG("WIFI", "No known network in range (%d seen). Retry in %lu ms", found, _retryMs);
    _phase = Phase::Waiting;
    _phaseStart = millis();
    setState(ConnectionState::Disconnected);
    return;
  }
  WiFi.scanDelete();
  connectCandidate();
}

// Helps tell "too far" from "wrong name": prints the strongest networks the board can hear
void WiFiManager::logNearby(int found) {
  if (found <= 0) {
    LOG("WIFI", "  board hears no WiFi at all - check antenna and power supply");
    return;
  }
  int idx[40];
  int n = found < 40 ? found : 40;
  for (int i = 0; i < n; i++) idx[i] = i;
  for (int a = 1; a < n; a++) {
    int v = idx[a], b = a;
    while (b > 0 && WiFi.RSSI(idx[b - 1]) < WiFi.RSSI(v)) { idx[b] = idx[b - 1]; b--; }
    idx[b] = v;
  }
  for (int k = 0; k < n && k < 5; k++) {
    LOG("WIFI", "  nearby: '%s' %ld dBm ch %ld", WiFi.SSID(idx[k]).c_str(), (long)WiFi.RSSI(idx[k]), (long)WiFi.channel(idx[k]));
  }
}

void WiFiManager::connectCandidate() {
  int p = _candidatePos;
  int k = _candidates[p];
  LOG("WIFI", "Connecting to '%s' %d dBm (%d/%d), timeout %lu ms ...",
      ssidAt(k), _candRssi[p], p + 1, _candidateCount, timeoutFor(_candRssi[p]));
  WiFi.disconnect();
  const char* pass = passAt(k);
  // Join the exact access point + channel from the scan: skips another scan inside begin(),
  // which often fails to see a weak AP a second time
  WiFi.begin(ssidAt(k), pass[0] ? pass : nullptr, _candChannel[p], _candBssid[p]);
  _phase = Phase::Connecting;
  _phaseStart = millis();
  setState(ConnectionState::Connecting);
}

void WiFiManager::loop() {
  unsigned long elapsed = millis() - _phaseStart;

  switch (_phase) {
    case Phase::Waiting:
      if (elapsed >= _retryMs) startScan();
      break;

    case Phase::Scanning: {
      int r = WiFi.scanComplete();
      if (r >= 0) {
        handleScanResult(r);
      } else if (r == WIFI_SCAN_FAILED || elapsed > 30000UL) {
        LOG("WIFI", "Scan failed, retrying");
        _phase = Phase::Waiting;
        _phaseStart = millis();
        setState(ConnectionState::Disconnected);
      }
      break;
    }

    case Phase::Connecting:
      if (WiFi.status() == WL_CONNECTED) {
        rememberLink(_rejoin ? _lastPass : String(passAt(_candidates[_candidatePos])));
        _rejoin = false;
        _passiveNext = false;
        _phase = Phase::Connected;
        setState(ConnectionState::Connected);
        LOG("WIFI", "Connected to '%s' ch %ld. IP: %s  RSSI: %d dBm",
            WiFi.SSID().c_str(), (long)WiFi.channel(), WiFi.localIP().toString().c_str(), WiFi.RSSI());
      } else if (_rejoin) {
        if (elapsed >= _connectTimeoutMs) {
          LOG("WIFI", "Rejoin '%s' failed, scanning for any known network", _lastSsid.c_str());
          startScan();
        }
      } else if (elapsed >= timeoutFor(_candRssi[_candidatePos])) {
        LOG("WIFI", "'%s' failed (status %d)", ssidAt(_candidates[_candidatePos]), (int)WiFi.status());
        if (++_candidatePos < _candidateCount) {
          connectCandidate();     // try the next network
        } else {
          LOG("WIFI", "All networks failed. Retry in %lu ms", _retryMs);
          WiFi.disconnect();
          _phase = Phase::Waiting;
          _phaseStart = millis();
          setState(ConnectionState::Disconnected);
        }
      }
      break;

    case Phase::Connected:
      if (WiFi.status() != WL_CONNECTED) {
        setState(ConnectionState::Disconnected);
        if (_userScan) { _userScan = false; WiFi.scanDelete(); }
        if (_haveLast) {
          // Weak links drop now and then: try the same access point straight away (no scan),
          // and only if that fails do a full rescan, which may pick another network
          LOG("WIFI", "Connection lost! Rejoining '%s' ...", _lastSsid.c_str());
          WiFi.disconnect();
          WiFi.begin(_lastSsid.c_str(), _lastPass.length() ? _lastPass.c_str() : nullptr, _lastChannel, _lastBssid);
          _rejoin = true;
          _phase = Phase::Connecting;
          _phaseStart = millis();
          setState(ConnectionState::Connecting);
        } else {
          LOG("WIFI", "Connection lost! Looking for any known network ...");
          startScan();
        }
        break;
      }
      if (_userScan) {
        int r = WiFi.scanComplete();
        if (r >= 0) {
          finishUserScan(r);
        } else if (r == WIFI_SCAN_FAILED || millis() - _userScanStart > 30000UL) {
          _userScan = false;
          WiFi.scanDelete();
          queueResult("scan", "", false, "Scan failed, try again");
        }
      }
      break;

    // ---- joining a network picked on the dashboard ----
    case Phase::Joining: {
      wl_status_t st = WiFi.status();
      if (st == WL_CONNECTED) {
        LOG("WIFI", "Joined '%s'. IP: %s. Waiting for MQTT ...", _joinSsid.c_str(), WiFi.localIP().toString().c_str());
        _phase = Phase::Verifying;
        _phaseStart = millis();
        _online = false;
        setState(ConnectionState::Connected);
      } else if (elapsed >= _connectTimeoutMs * 2) {   // unknown signal: allow for a weak one
        failJoin(st == WL_NO_SSID_AVAIL   ? "Network not found (out of range or 5 GHz only)" :
                 st == WL_CONNECT_FAILED  ? "Connection refused - check the password" :
                                            "No answer - wrong password or weak signal");
      }
      break;
    }

    case Phase::Verifying:
      if (WiFi.status() != WL_CONNECTED) {
        failJoin("Connected, then lost the network");
      } else if (_online) {
        addSaved(_joinSsid, _joinPass);
        rememberLink(_joinPass);
        queueResult("connect", _joinSsid, true, "Connected and saved");
        LOG("WIFI", "'%s' works, saved", _joinSsid.c_str());
        _joinSsid = ""; _joinPass = "";
        _phase = Phase::Connected;
      } else if (elapsed >= _verifyMs) {
        failJoin("Connected, but the MQTT broker is not reachable from this network - not saved");
      }
      break;
  }
}

/* ---------------- dashboard requests ---------------- */

bool WiFiManager::requestScan(String& err) {
  if (_phase != Phase::Connected) { err = "Board is busy connecting, try again shortly"; return false; }
  if (_userScan) return true;      // already running
  WiFi.scanDelete();
  if (WiFi.scanNetworks(true, false, false, WIFI_SCAN_MS_PER_CHANNEL) == WIFI_SCAN_FAILED) { err = "Scan could not start"; return false; }
  _userScan = true;
  _userScanStart = millis();
  LOG("WIFI", "Scan requested by dashboard");
  return true;
}

void WiFiManager::finishUserScan(int found) {
  _userScan = false;
  int idx[MAX_SCAN_LIST];
  int n = 0;

  for (int i = 0; i < found; i++) {
    String s = WiFi.SSID(i);
    if (!s.length()) continue;                       // hidden network
    int dup = -1;
    for (int k = 0; k < n; k++) if (WiFi.SSID(idx[k]) == s) { dup = k; break; }
    if (dup >= 0) {                                  // same SSID, several access points: keep strongest
      if (WiFi.RSSI(i) > WiFi.RSSI(idx[dup])) idx[dup] = i;
      continue;
    }
    if (n < MAX_SCAN_LIST) idx[n++] = i;
  }
  // strongest first
  for (int a = 1; a < n; a++) {
    int v = idx[a], b = a;
    while (b > 0 && WiFi.RSSI(idx[b - 1]) < WiFi.RSSI(v)) { idx[b] = idx[b - 1]; b--; }
    idx[b] = v;
  }

  String j;
  j.reserve(64 + n * 80);
  j += "{\"networks\":[";
  for (int k = 0; k < n; k++) {
    int i = idx[k];
    if (k) j += ",";
    j += "{\"ssid\":\"" + jsonEscape(WiFi.SSID(i)) + "\"";
    j += ",\"rssi\":" + String(WiFi.RSSI(i));
    j += ",\"channel\":" + String(WiFi.channel(i));
    j += ",\"secure\":" + String(WiFi.encryptionType(i) == WIFI_AUTH_OPEN ? "false" : "true");
    j += ",\"known\":" + String(isKnown(WiFi.SSID(i)) ? "true" : "false");
    j += "}";
  }
  j += "]}";
  WiFi.scanDelete();

  _scanJson = j;
  _scanReady = true;
  LOG("WIFI", "Scan done: %d network(s)", n);
}

bool WiFiManager::requestJoin(const String& ssid, const String& passIn, String& err) {
  if (_phase != Phase::Connected) { err = "Board is busy connecting, try again shortly"; return false; }
  if (ssid.length() < 1 || ssid.length() > 32) { err = "Network name must be 1-32 characters"; return false; }

  String pass = passIn;
  if (!pass.length()) lookupPassword(ssid, pass);   // empty = use the stored password (or open network)
  if (pass.length() && (pass.length() < 8 || pass.length() > 64)) {
    err = "Password must be 8-63 characters"; return false;
  }

  if (_userScan) { _userScan = false; WiFi.scanDelete(); }
  _joinSsid = ssid;
  _joinPass = pass;
  LOG("WIFI", "Dashboard: switching to '%s' ...", ssid.c_str());
  WiFi.disconnect();
  WiFi.begin(_joinSsid.c_str(), _joinPass.length() ? _joinPass.c_str() : nullptr);
  _phase = Phase::Joining;
  _phaseStart = millis();
  setState(ConnectionState::Connecting);
  return true;
}

void WiFiManager::failJoin(const String& why) {
  LOG("WIFI", "Join '%s' failed: %s. Going back to known networks", _joinSsid.c_str(), why.c_str());
  queueResult("connect", _joinSsid, false, why);   // delivered once MQTT is back
  _joinSsid = ""; _joinPass = "";
  startScan();
}

void WiFiManager::confirmOnline() {
  if (_phase == Phase::Verifying) _online = true;
}

bool WiFiManager::forget(const String& ssid, String& err) {
  int i = findSaved(ssid);
  if (i < 0) {
    for (int k = 0; k < _builtinCount; k++) {
      if (ssid == _builtin[k].ssid) { err = "Built-in network - remove it from Config.h"; return false; }
    }
    err = "Not a saved network";
    return false;
  }
  for (int k = i + 1; k < _savedCount; k++) { _savedSsid[k - 1] = _savedSsid[k]; _savedPass[k - 1] = _savedPass[k]; }
  _savedCount--;
  _savedSsid[_savedCount] = ""; _savedPass[_savedCount] = "";
  storeSaved();
  if (_haveLast && _lastSsid == ssid) _haveLast = false;   // don't rejoin it after a drop
  LOG("WIFI", "Forgot '%s'", ssid.c_str());
  return true;
}

/* ---------------- outputs ---------------- */

void WiFiManager::queueResult(const char* action, const String& ssid, bool ok, const String& msg) {
  _resultJson = String("{\"action\":\"") + action + "\",\"ssid\":\"" + jsonEscape(ssid) +
                "\",\"ok\":" + (ok ? "true" : "false") + ",\"message\":\"" + jsonEscape(msg) + "\"}";
  _resultReady = true;
}

bool WiFiManager::takeScanJson(String& out) {
  if (!_scanReady) return false;
  out = _scanJson;
  _scanJson = "";
  _scanReady = false;
  return true;
}

bool WiFiManager::takeResultJson(String& out) {
  if (!_resultReady) return false;
  out = _resultJson;
  _resultJson = "";
  _resultReady = false;
  return true;
}

bool WiFiManager::isConnected() const {
  return WiFi.status() == WL_CONNECTED;
}

void WiFiManager::setState(ConnectionState s) {
  if (s == _state) return;
  _state = s;
  LOG("WIFI", "State -> %s", toString(s));
}
