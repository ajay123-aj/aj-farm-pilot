import "server-only";
import { EventEmitter } from "node:events";
import mqtt, { type MqttClient } from "mqtt";
import { env, topics } from "./env";
import type { DeviceInfo, LedState, Snapshot } from "./types";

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
    device: { status: "unknown", statusAt: null, info: null, infoAt: null, led: null, ledAt: null },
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
    client.subscribe([topics.status, topics.info, topics.ledState], { qos: 1 });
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

  client.on("message", (topic, buf) => {
    const msg = buf.toString().trim();
    const now = Date.now();
    if (topic === topics.status) {
      state.device.status = msg === "online" ? "online" : msg === "offline" ? "offline" : "unknown";
      state.device.statusAt = now;
    } else if (topic === topics.ledState) {
      const v = msg.toUpperCase();
      if (v === "ON" || v === "OFF") {
        state.device.led = v;
        state.device.ledAt = now;
      }
    } else if (topic === topics.info) {
      try {
        const info = JSON.parse(msg) as DeviceInfo;
        state.device.info = info;
        state.device.infoAt = now;
        if (info.led?.state === "ON" || info.led?.state === "OFF") state.device.led = info.led.state;
      } catch {
        console.warn("[mqtt] bad info JSON:", msg.slice(0, 120));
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
    topics: { status: topics.status, info: topics.info, ledSet: topics.ledSet, ledState: topics.ledState },
    serverTime: Date.now(),
  };
}

export function sendLedCommand(cmd: LedState | "TOGGLE"): Promise<void> {
  const { client } = getHub();
  return new Promise((resolve, reject) => {
    if (!client.connected) return reject(new Error("Dashboard is not connected to the MQTT broker"));
    client.publish(topics.ledSet, cmd, { qos: 1, retain: false }, (err) => (err ? reject(err) : resolve()));
  });
}
