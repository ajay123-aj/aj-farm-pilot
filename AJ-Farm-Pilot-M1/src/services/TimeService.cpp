#include "TimeService.h"
#include "../config/Config.h"
#include "../utils/Logger.h"

void TimeService::setZone() {
  setenv("TZ", TIME_ZONE, 1);
  tzset();
}

void TimeService::begin() {
  configTzTime(TIME_ZONE, NTP_SERVER_1, NTP_SERVER_2);
  LOG("TIME", "SNTP started (%s)", TIME_ZONE);
}

bool TimeService::now(struct tm& out) {
  time_t t = time(nullptr);
  if (t < 1700000000) return false;   // before Nov 2023 = clock not set yet
  localtime_r(&t, &out);
  return true;
}

bool TimeService::synced() {
  struct tm t;
  return now(t);
}

String TimeService::localString() {
  struct tm t;
  if (!now(t)) return "";
  char buf[24];
  strftime(buf, sizeof(buf), "%Y-%m-%d %H:%M:%S", &t);
  return String(buf);
}

time_t TimeService::parseLocal(const String& s) {
  int y, mo, d, h = 0, mi = 0, se = 0;
  int n = sscanf(s.c_str(), "%d-%d-%dT%d:%d:%d", &y, &mo, &d, &h, &mi, &se);
  if (n < 5 || y < 2020 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31 ||
      h < 0 || h > 23 || mi < 0 || mi > 59 || se < 0 || se > 59) return 0;
  struct tm t = {};
  t.tm_year = y - 1900;
  t.tm_mon = mo - 1;
  t.tm_mday = d;
  t.tm_hour = h;
  t.tm_min = mi;
  t.tm_sec = se;
  t.tm_isdst = -1;
  return mktime(&t);
}

String TimeService::formatLocal(time_t v) {
  struct tm t;
  localtime_r(&v, &t);
  char buf[24];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%S", &t);
  return String(buf);
}
