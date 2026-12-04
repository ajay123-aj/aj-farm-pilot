export type OnOff = "ON" | "OFF";
/** level = tank-fill pump runs from the tank level (start / stop %). */
export type ChannelMode = "manual" | "schedule" | "level";
export type ChannelKind = "light" | "drip" | "fill";
/** Why the board is holding an output OFF. */
export type ChannelBlock = "" | "power-saving" | "tank-empty" | "tank-full" | "rest" | "no-sensor";

/**
 * Schedule rules (times are the board's local time, IST).
 *  daily : on/off every chosen weekday; days bit 0 = Sunday ... bit 6 = Saturday (127 = every day);
 *          optional from/to date "YYYY-MM-DD".
 *  once  : on at start, off at end ("YYYY-MM-DDTHH:MM:SS").
 *  cycle : from start, every `every` seconds stay on for `for` seconds, optionally until a date-time.
 */
export type DailyRule = { type: "daily"; on: string; off: string; days: number; from?: string; to?: string };
export type OnceRule = { type: "once"; start: string; end: string };
export type CycleRule = { type: "cycle"; start: string; every: number; for: number; until?: string };
export type ScheduleRule = DailyRule | OnceRule | CycleRule;

export type Channel = {
  id: number;
  pin: number;
  name: string;
  state: OnOff;
  mode: ChannelMode;
  rules: ScheduleRule[];
  kind?: ChannelKind;      // firmware 2.0+
  want?: boolean;          // what the mode asks for, before safety blocks
  block?: ChannelBlock;
  onSec?: number;          // seconds since it turned on
};

export type AutomationSettings = {
  powerSaving: { enabled: boolean; active: boolean; limit: number; resume: number };
  tank: { emptyCm: number; fullCm: number; litres: number };
  fill: { start: number; stop: number; maxMin: number; restMin: number; restLeftSec: number };
  drip: { dryRun: number };
};

/** What the dashboard sends to change automation settings (flat, matches the board's keys). */
export type AutomationInput = {
  ps: boolean;
  psLimit: number;
  psResume: number;
  tankEmpty: number;
  tankFull: number;
  tankL: number;
  fillStart: number;
  fillStop: number;
  dryRun: number;
  fillMax: number;
  fillRest: number;
};

// Shape of the JSON the ESP32 publishes on <base>/info (firmware 1.4+)
export type DeviceInfo = {
  device: {
    name: string;
    id: string;
    firmware: string;
    chip: string;
    cpuMhz: number;
    uptimeSec: number;
    freeHeap: number;
  };
  wifi: {
    ssid: string;
    ip: string;
    gateway: string;
    subnet: string;
    dns: string;
    mac: string;
    bssid: string;
    rssi: number;
    channel: number;
    hostname: string;
    saved?: string[];    // added from the dashboard, stored on the board (firmware 1.5+)
    builtin?: string[];  // from Config.h
  };
  mqtt: {
    broker: string;
    port: number;
    clientId: string;
    connectedSec: number;
    connectCount: number;
  };
  battery?: {
    present: boolean;
    voltage: number;
    percent: number;
    low: boolean;
    charging?: boolean;  // firmware 2.0+
    pin: number;
  };
  /** Mains (light) present - ZMPT101B, firmware 2.0+ */
  grid?: { present: boolean; volts: number; rmsMv: number; pin: number };
  /** Tank level - JSN-SR04T, firmware 2.0+. percent = -1 when there is no reading. */
  tank?: { ok: boolean; distanceCm: number; percent: number; litres: number };
  automation?: AutomationSettings;
  time?: { synced: boolean; local: string; tz: string };
  channels?: Channel[];
};

// <base>/wifi/networks - result of a scan the dashboard asked for
export type WifiNetwork = { ssid: string; rssi: number; channel: number; secure: boolean; known: boolean };
// <base>/wifi/result - outcome of scan / connect / forget
export type WifiResult = { action: "scan" | "connect" | "forget"; ssid: string; ok: boolean; message: string };

// What the dashboard server streams to the browser
export type Snapshot = {
  wifi: {
    scan: { at: number; networks: WifiNetwork[] } | null;
    result: (WifiResult & { at: number }) | null;
  };
  broker: {
    url: string;
    connected: boolean;
    error: string | null;
    since: number | null;
  };
  device: {
    status: "online" | "offline" | "unknown";
    statusAt: number | null;
    info: DeviceInfo | null;
    infoAt: number | null;
  };
  topics: { status: string; info: string; channelSet: string; channelConfig: string; automation: string };
  serverTime: number;
};
