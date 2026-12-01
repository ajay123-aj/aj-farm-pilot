export type OnOff = "ON" | "OFF";
export type ChannelMode = "manual" | "schedule";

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
    pin: number;
  };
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
  topics: { status: string; info: string; channelSet: string; channelConfig: string };
  serverTime: number;
};
