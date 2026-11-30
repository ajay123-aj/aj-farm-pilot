#include "TimeService.h"
#include "../config/Config.h"
#include "../utils/Logger.h"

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
