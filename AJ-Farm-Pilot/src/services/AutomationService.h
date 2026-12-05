#pragma once
#include <Arduino.h>
#include "../models/Channel.h"
#include "BatteryService.h"
#include "GridService.h"
#include "TankService.h"

/*
 * Pump safety + automation, applied on top of each channel's manual / schedule / level mode.
 *
 *  Power saving : when enabled and battery <= psLimit %, both pumps are forced OFF (only the ESP32,
 *                 router and sensors stay powered). Released at >= psResume % or while charging.
 *  Drip pump    : blocked while the tank is below dryRun % (dry-run guard).
 *  Fill pump    : stops at fillStop % in every mode (overflow guard).
 *                 Level mode: starts at <= fillStart %, runs until fillStop %.
 *                 Safety: max fillMaxMin minutes per run, then rests fillRestMin minutes.
 *
 *  Sensor bypass: bypass=1 skips the tank-level and battery guards above, so both pumps simply
 *                 follow their schedule / manual switch. The fill max-run rest still applies,
 *                 and level mode still needs the tank sensor.
 *
 *  Config payload (MQTT <base>/auto/config), ';' separated, any subset:
 *    ps=1;psLimit=30;psResume=35;tankEmpty=150;tankFull=30;tankL=1000;
 *    fillStart=30;fillStop=95;dryRun=10;fillMax=60;fillRest=30;bypass=0
 *  Saved in flash.
 */
struct AutoSettings {
  bool psEnabled = AUTO_PS_ENABLED;
  uint8_t psLimit = AUTO_PS_LIMIT;
  uint8_t psResume = AUTO_PS_RESUME;
  uint16_t tankEmptyCm = AUTO_TANK_EMPTY_CM;
  uint16_t tankFullCm = AUTO_TANK_FULL_CM;
  uint32_t tankLitres = AUTO_TANK_LITRES;
  uint8_t fillStart = AUTO_FILL_START;
  uint8_t fillStop = AUTO_FILL_STOP;
  uint8_t dryRun = AUTO_DRY_RUN;
  uint16_t fillMaxMin = AUTO_FILL_MAX_MIN;
  uint16_t fillRestMin = AUTO_FILL_REST_MIN;
  bool bypass = false;               // ignore tank-level and battery guards for the pumps
};

class AutomationService {
public:
  AutomationService(BatteryService& b, GridService& g, TankService& t) : _bat(b), _grid(g), _tank(t) {}

  void begin();
  void loop();                                         // updates the power-saving state
  bool configure(const String& payload, String& err);

  // Called by ChannelService once a second for every channel. May change `want` (level mode)
  // and sets `block` to the reason the output must stay off (empty = allowed).
  void apply(const Channel& c, bool& want, String& block);

  bool powerSaving() const { return _psActive; }
  bool charging() const { return _bat.charging(_grid.present()); }
  long restLeftSec() const;
  const AutoSettings& settings() const { return _s; }
  String toJson() const;

private:
  bool parse(const String& payload, AutoSettings& s, String& err) const;
  String serialize(const AutoSettings& s) const;
  void save();

  BatteryService& _bat;
  GridService& _grid;
  TankService& _tank;
  AutoSettings _s;
  bool _psActive = false;
  bool _fillLevelWant = false;       // level-mode hysteresis state
  unsigned long _restUntil = 0;      // millis() when the fill pump may run again (0 = no rest)
};
