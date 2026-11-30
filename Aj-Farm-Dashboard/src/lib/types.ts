// Shape of the JSON the ESP32 publishes on <base>/info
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
    topics: { status: string; info: string; ledSet: string; ledState: string };
  };
  led: { pin: number; state: "ON" | "OFF" };
};

export type LedState = "ON" | "OFF";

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
    led: LedState | null;
    ledAt: number | null;
  };
  topics: { status: string; info: string; ledSet: string; ledState: string };
  serverTime: number;
};
