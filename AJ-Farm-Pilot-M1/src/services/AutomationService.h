#pragma once
#include <Arduino.h>
#include "../models/Channel.h"
#include "BatteryService.h"
#include "GridService.h"
#include "TankService.h"
#include "SoilService.h"

/*
 * Pump safety + automation, applied on top of each output's manual / schedule / level mode.
 *
 *  Power saving : when enabled and battery <= psLimit %, all pumps are forced OFF (only the ESP32,
 *                 router and sensors stay powered). Released at >= psResume % or while charging.
 *
 *  Each pump has its own settings (ChannelService: sensor, low, high, start, maxRun, rest):
 *   sensor=tank : blocked below `low` % (dry-run guard, 0 = off) and at or above `high` %
 *                 (overflow guard, 100 = off). Level mode: on at <= `start` %, off at >= `high` %.
 *   maxRun      : after maxRun minutes ON the pump rests `rest` minutes (any sensor setting).
 *   soil=1      : schedule mode skips watering while soil moisture >= `wet` % (resumes SOIL_HYST %
 *                 below it). Moisture mode: on at <= `dry` %, off at >= `wet` %. Manual: not affected.
 *                 No soil reading: schedule runs as normal, moisture mode stays off.
 *
 *  Sensor bypass: bypass=1 skips the tank-level and battery guards above, so the pumps simply
 *                 follow their schedule / manual switch. The max-run rest still applies,
 *                 level mode still needs the tank sensor and moisture mode the soil sensor.
 *
 *  Config payload (MQTT <base>/auto/config), ';' separated, any subset:
 *    ps=1;psLimit=30;psResume=35;tankEmpty=150;tankFull=30;tankL=1000;bypass=0;soilDryMv=2600;soilWetMv=1200
 *  (fillStart / fillStop / dryRun / fillMax / fillRest of firmware 2.1 are accepted and ignored:
 *   those limits are per pump now.)  Saved in flash.
 */
struct AutoSettings {
  bool psEnabled = AUTO_PS_ENABLED;
  uint8_t psLimit = AUTO_PS_LIMIT;
  uint8_t psResume = AUTO_PS_RESUME;
  uint16_t tankEmptyCm = AUTO_TANK_EMPTY_CM;
  uint16_t tankFullCm = AUTO_TANK_FULL_CM;
  uint32_t tankLitres = AUTO_TANK_LITRES;
  bool bypass = false;               // ignore tank-level and battery guards for the pumps
  uint16_t soilDryMv = SOIL_DRY_MV;   // soil sensor reading = 0 % (dry)
  uint16_t soilWetMv = SOIL_WET_MV;   // soil sensor reading = 100 % (wet)
};

class AutomationService {
public:
  AutomationService(BatteryService& b, GridService& g, TankService& t, SoilService& s) : _bat(b), _grid(g), _tank(t), _soil(s) {}

  void begin();
  void loop();                                         // updates the power-saving state
  bool configure(const String& payload, String& err);

  // Called by ChannelService once a second for every channel. May change `want` (level mode)
  // and sets `block` to the reason the output must stay off (empty = allowed).
  void apply(Channel& c, bool& want, String& block);

  bool powerSaving() const { return _psActive; }
  bool charging() const { return _bat.charging(_grid.present()); }
  const AutoSettings& settings() const { return _s; }
  String toJson() const;

private:
  bool parse(const String& payload, AutoSettings& s, String& err) const;
  String serialize(const AutoSettings& s) const;
  void save();

  BatteryService& _bat;
  GridService& _grid;
  TankService& _tank;
  SoilService& _soil;
  AutoSettings _s;
  bool _psActive = false;
};
