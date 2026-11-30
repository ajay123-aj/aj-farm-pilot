export type OnOff = "ON" | "OFF";
export type ChannelMode = "manual" | "schedule";

/** days: bit 0 = Sunday ... bit 6 = Saturday (127 = every day) */
export type ScheduleWindow = { on: string; off: string; days: number };

export type Channel = {
  id: number;
  pin: number;
  name: string;
  state: OnOff;
  mode: ChannelMode;
  windows: ScheduleWindow[];
};

// Shape of the JSON the ESP32 publishes on <base>/info (firmware 1.3+)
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

// What the dashboard server streams to the browser
export type Snapshot = {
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
