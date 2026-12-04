import "server-only";
import { EventEmitter } from "node:events";
import mqtt, { type MqttClient } from "mqtt";
import { env, topics } from "./env";
import type { AutomationInput, ChannelMode, DeviceInfo, OnOff, ScheduleRule, Snapshot, WifiNetwork, WifiResult } from "./types";
import { ruleToWire } from "./channels";

/**
 * One MQTT connection for the whole Next.js server process.
 * Kept on globalThis so dev hot-reload does not open a new connection each time.
 */
type Hub = {
  client: MqttClient;
  events: EventEmitter;
  state: Omit<Snapshot, "serverTime" | "topics">;
};

const g = globalThis as unknown as { __ajfMqtt?: Hub };

function safeUrl(url: string): string {
  try {
    const u = new URL(url);
    u.username = "";
    u.password = "";
    return u.toString().replace(/\/$/, "");
  } catch {
    return url;
  }
}

function createHub(): Hub {
  const events = new EventEmitter();
  events.setMaxListeners(100);

  const state: Hub["state"] = {
    broker: { url: safeUrl(env.mqttUrl), connected: false, error: null, since: null },
    device: { status: "unknown", statusAt: null, info: null, infoAt: null },
    wifi: { scan: null, result: null },
  };
  const changed = () => events.emit("update");

  const client = mqtt.connect(env.mqttUrl, {
    clientId: `aj-farm-dashboard-${Math.random().toString(16).slice(2, 10)}`,
    username: env.mqttUsername,
    password: env.mqttPassword,
    reconnectPeriod: 3000,
    connectTimeout: 8000,
    clean: true,
  });

  client.on("connect", () => {
    state.broker = { ...state.broker, connected: true, error: null, since: Date.now() };
    client.subscribe([topics.status, topics.info, topics.wifiNetworks, topics.wifiResult], { qos: 1 });
    console.log(`[mqtt] connected to ${state.broker.url}`);
    changed();
  });

  const down = (reason?: string) => {
    if (state.broker.connected || reason) {
      state.broker = { ...state.broker, connected: false, since: null, error: reason ?? state.broker.error };
      changed();
    }
  };
  client.on("close", () => down());
  client.on("offline", () => down("Broker unreachable"));
  client.on("error", (err) => {
    console.error("[mqtt] error:", err.message);
    down(err.message);
  });

  client.on("message", (topic, buf, packet) => {
    const msg = buf.toString().trim();
    const now = Date.now();
    if (topic === topics.status) {
      state.device.status = msg === "online" ? "online" : msg === "offline" ? "offline" : "unknown";
      state.device.statusAt = now;
    } else if (topic === topics.info) {
      try {
        const info = JSON.parse(msg) as DeviceInfo;
        state.device.info = info;
        state.device.infoAt = now;
        // A live (not retained) report proves the board is up. The broker can publish a stale
        // last-will "offline" after the board has already reconnected (session takeover after a
        // reboot or a quick WiFi drop); without this the dashboard would show a running board
        // as offline and disable its controls.
        if (!packet.retain && state.device.status !== "online") {
          state.device.status = "online";
          state.device.statusAt = now;
        }
      } catch {
        console.warn("[mqtt] bad info JSON:", msg.slice(0, 120));
      }
    } else if (topic === topics.wifiNetworks) {
      try {
        const { networks } = JSON.parse(msg) as { networks: WifiNetwork[] };
        state.wifi = { ...state.wifi, scan: { at: now, networks } };
      } catch {
        console.warn("[mqtt] bad wifi scan JSON:", msg.slice(0, 120));
      }
    } else if (topic === topics.wifiResult) {
      try {
        state.wifi = { ...state.wifi, result: { ...(JSON.parse(msg) as WifiResult), at: now } };
      } catch {
        console.warn("[mqtt] bad wifi result JSON:", msg.slice(0, 120));
      }
    } else {
      return;
    }
    changed();
  });

  return { client, events, state };
}

export function getHub(): Hub {
  if (!g.__ajfMqtt) g.__ajfMqtt = createHub();
  return g.__ajfMqtt;
}

export function getSnapshot(): Snapshot {
  const { state } = getHub();
  return {
    broker: { ...state.broker },
    device: { ...state.device },
    wifi: { ...state.wifi },
    topics: {
      status: topics.status,
      info: topics.info,
      channelSet: topics.channelSet(0).replace("/0/", "/<n>/"),
      channelConfig: topics.channelConfig(0).replace("/0/", "/<n>/"),
      automation: topics.automation,
    },
    serverTime: Date.now(),
  };
}

function publish(topic: string, payload: string): Promise<void> {
  const { client } = getHub();
  return new Promise((resolve, reject) => {
    if (!client.connected) return reject(new Error("Dashboard is not connected to the MQTT broker"));
    client.publish(topic, payload, { qos: 1, retain: false }, (err) => (err ? reject(err) : resolve()));
  });
}

/** Manual ON/OFF for one slot (the board ignores it unless the slot is in manual mode). */
export function sendChannelCommand(id: number, cmd: OnOff | "TOGGLE"): Promise<void> {
  return publish(topics.channelSet(id), cmd);
}

/** Mode, name and schedule rules for one slot, in the board's "key=value;..." format. */
export function sendChannelConfig(
  id: number,
  cfg: { mode: ChannelMode; name: string; rules: ScheduleRule[] },
): Promise<void> {
  const rules = cfg.rules.map(ruleToWire).join(",");
  return publish(topics.channelConfig(id), `mode=${cfg.mode};name=${cfg.name};rules=${rules}`);
}

/* ---------------- WiFi on the board ---------------- */

/** Board scans for networks and answers on <base>/wifi/networks. */
export function sendWifiScan(): Promise<void> {
  return publish(topics.wifiScan, "scan");
}

/** Board switches to this network; saves it only if MQTT works there. Empty password = saved one / open network. */
export function sendWifiConnect(ssid: string, password: string): Promise<void> {
  return publish(topics.wifiConnect, `${ssid}\n${password}`);
}

/** Remove a network that was added from the dashboard. */
export function sendWifiForget(ssid: string): Promise<void> {
  return publish(topics.wifiForget, ssid);
}

/* ---------------- Automation (power saving, tank, pumps) ---------------- */

/** All settings in the board's "key=value;..." format, see AutomationService.h */
export function sendAutomation(a: AutomationInput): Promise<void> {
  const p = [
    `ps=${a.ps ? 1 : 0}`, `psLimit=${a.psLimit}`, `psResume=${a.psResume}`,
    `tankEmpty=${a.tankEmpty}`, `tankFull=${a.tankFull}`, `tankL=${a.tankL}`,
    `fillStart=${a.fillStart}`, `fillStop=${a.fillStop}`, `dryRun=${a.dryRun}`,
    `fillMax=${a.fillMax}`, `fillRest=${a.fillRest}`,
  ];
  return publish(topics.automation, p.join(";"));
}

/* ---------------- Board control ---------------- */

/** Board reboots ~1 s later (not retained, so it cannot loop on reconnect). */
export function sendRestart(): Promise<void> {
  return publish(topics.restart, "restart");
}
