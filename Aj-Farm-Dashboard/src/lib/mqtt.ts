import "server-only";
import { EventEmitter } from "node:events";
import mqtt, { type MqttClient } from "mqtt";
import type { AutomationInput, BoardSummary, ChannelMode, PumpWater, DeviceInfo, OnOff, ScheduleRule, Snapshot, WifiNetwork, WifiResult } from "./types";
import { kindOf, mainsGrid, ruleToWire, soilPct, soilUsed, tankUsed } from "./channels";
import { topicBase } from "./board-rules.mjs";
import type { BoardConn } from "./boards";
import { attachRecorder } from "./recorder";
import { env } from "./env";

/**
 * One MQTT connection per board, with that board's broker and credentials (Boards page).
 * Created on first use, replaced when the board's MQTT settings change, closed when it is deleted.
 * Kept on globalThis so dev hot-reload does not open new connections each time.
 */
export type Hub = {
  boardId: string;
  key: string;           // connection settings this client was made with
  client: MqttClient;
  events: EventEmitter;
  state: Omit<Snapshot, "serverTime" | "topics">;
};

const g = globalThis as unknown as { __ajfHubs?: Map<string, Hub> };
const hubs = (): Map<string, Hub> => (g.__ajfHubs ??= new Map());

/** Topics of one board: "aj-farm/<boardId>/..." (same as the firmware's Config.h). */
export function topicsFor(boardId: string) {
  const base = topicBase(boardId);
  return {
    status: `${base}/status`,
    info: `${base}/info`,
    channelSet: (id: number) => `${base}/ch/${id}/set`,
    channelState: `${base}/ch/+/state`,
    channelConfig: (id: number) => `${base}/ch/${id}/config`,
    wifiScan: `${base}/wifi/scan`,
    wifiConnect: `${base}/wifi/connect`,
    wifiForget: `${base}/wifi/forget`,
    wifiNetworks: `${base}/wifi/networks`,
    wifiResult: `${base}/wifi/result`,
    restart: `${base}/restart`,
    automation: `${base}/auto/config`,
  };
}

const brokerUrl = (b: BoardConn) => `mqtt://${b.mqttHost}:${b.mqttPort}`;
const connKey = (b: BoardConn) => JSON.stringify([b.mqttHost, b.mqttPort, b.mqttUsername, b.mqttPassword ?? ""]);

function createHub(board: BoardConn): Hub {
  const events = new EventEmitter();
  events.setMaxListeners(100);
  const topics = topicsFor(board.boardId);

  const state: Hub["state"] = {
    broker: { url: brokerUrl(board), connected: false, error: null, since: null },
    device: { status: "unknown", statusAt: null, info: null, infoAt: null },
    wifi: { scan: null, result: null },
  };
  const changed = () => events.emit("update");
  const tag = `[mqtt ${board.boardId}]`;

  const client = mqtt.connect(brokerUrl(board), {
    clientId: `aj-farm-dashboard-${board.boardId}-${Math.random().toString(16).slice(2, 10)}`,
    username: board.mqttUsername || undefined,
    password: board.mqttPassword || undefined,
    reconnectPeriod: 3000,
    connectTimeout: 8000,
    clean: true,
  });

  client.on("connect", () => {
    state.broker = { ...state.broker, connected: true, error: null, since: Date.now() };
    // info first: the small retained ch/<n>/state messages (sent before each info) then correct it
    client.subscribe([topics.status, topics.info, topics.channelState, topics.wifiNetworks, topics.wifiResult], { qos: 1 });
    console.log(`${tag} connected to ${state.broker.url}`);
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
    console.error(`${tag} error:`, err.message);
    down(err.message);
  });

  const chPrefix = `${topicBase(board.boardId)}/ch/`;
  /** "aj-farm/<id>/ch/3/state" -> 3, else null */
  const stateTopicId = (topic: string): number | null => {
    if (!topic.startsWith(chPrefix) || !topic.endsWith("/state")) return null;
    const n = Number(topic.slice(chPrefix.length, -"/state".length));
    return Number.isInteger(n) && n > 0 ? n : null;
  };

  client.on("message", (topic, buf, packet) => {
    const msg = buf.toString().trim();
    const now = Date.now();
    const stateId = stateTopicId(topic);
    if (stateId !== null) {
      // Fast path: the board sends "ON"/"OFF" the moment an output switches, before its full
      // (~2.5 KB) info report. Show it right away instead of waiting for that report.
      const info = state.device.info;
      const ch = info?.channels?.find((c) => c.id === stateId);
      if (!info?.channels || !ch || (msg !== "ON" && msg !== "OFF")) return;
      let dirty = false;
      if (!packet.retain && state.device.status !== "online") {
        state.device.status = "online";   // a live message proves the board is up (see info below)
        state.device.statusAt = now;
        dirty = true;
      }
      if (ch.state !== msg) {
        const channels = info.channels.map((c) =>
          c.id !== stateId ? c : { ...c, state: msg as OnOff, onSec: undefined });
        state.device.info = { ...info, channels };
        dirty = true;
      }
      if (dirty) changed();
      return;
    }
    if (topic === topics.status) {
      state.device.status = msg === "online" ? "online" : msg === "offline" ? "offline" : "unknown";
      state.device.statusAt = now;
      events.emit("status", msg, packet.retain);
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
        events.emit("info", info, packet.retain);
      } catch {
        console.warn(`${tag} bad info JSON:`, msg.slice(0, 120));
      }
    } else if (topic === topics.wifiNetworks) {
      try {
        const { networks } = JSON.parse(msg) as { networks: WifiNetwork[] };
        state.wifi = { ...state.wifi, scan: { at: now, networks } };
      } catch {
        console.warn(`${tag} bad wifi scan JSON:`, msg.slice(0, 120));
      }
    } else if (topic === topics.wifiResult) {
      try {
        const result = JSON.parse(msg) as WifiResult;
        state.wifi = { ...state.wifi, result: { ...result, at: now } };
        if (!packet.retain) events.emit("wifi-result", result);
      } catch {
        console.warn(`${tag} bad wifi result JSON:`, msg.slice(0, 120));
      }
    } else {
      return;
    }
    changed();
  });

  // History: activity log, on/off spans and sensor readings (src/lib/recorder.ts)
  if (env.recordHistory) attachRecorder(board.boardId, events, () => state.broker.connected);

  return { boardId: board.boardId, key: connKey(board), client, events, state };
}

/** The board's connection; reconnects with new settings if they were changed on the Boards page. */
export function getHub(board: BoardConn): Hub {
  const map = hubs();
  const old = map.get(board.boardId);
  if (old && old.key === connKey(board)) return old;
  if (old) retire(old);
  const hub = createHub(board);
  map.set(board.boardId, hub);
  return hub;
}

/** Stops a hub. Its live streams get "closed" and end; the browser reconnects to the new hub. */
function retire(hub: Hub) {
  hub.client.end(true);
  hub.events.emit("closed");
}

/** Call after a board is deleted. */
export function closeHub(boardId: string) {
  const hub = hubs().get(boardId);
  if (!hub) return;
  retire(hub);
  hubs().delete(boardId);
}

export function getSnapshot(hub: Hub): Snapshot {
  const { state } = hub;
  const t = topicsFor(hub.boardId);
  return {
    broker: { ...state.broker },
    device: { ...state.device },
    wifi: { ...state.wifi },
    topics: {
      status: t.status,
      info: t.info,
      channelSet: t.channelSet(0).replace("/0/", "/<n>/"),
      channelConfig: t.channelConfig(0).replace("/0/", "/<n>/"),
      automation: t.automation,
    },
    serverTime: Date.now(),
  };
}

/** Connects to every board, so history is recorded even when nobody has the dashboard open. */
export function startAllHubs(boards: BoardConn[]): void {
  for (const b of boards) getHub(b);
}

/** Name of an output as the board last reported it ("Output 3" if unknown). */
export function channelName(board: BoardConn, id: number): string {
  return hubs().get(board.boardId)?.state.device.info?.channels?.find((c) => c.id === id)?.name ?? `Output ${id}`;
}

/** An output as the board last reported it (null if unknown). */
export function channelInfo(board: BoardConn, id: number) {
  return hubs().get(board.boardId)?.state.device.info?.channels?.find((c) => c.id === id) ?? null;
}

/** Name, live status and the main readings of each board (connects to every board's broker). */
export function summarize(boards: BoardConn[]): BoardSummary[] {
  return boards.map((b) => {
    const { state } = getHub(b);
    const info = state.device.info;
    const chans = info?.channels ?? [];
    const lights = chans.filter((c) => (c.kind ?? kindOf(c.id)) === "light");
    const pumps = chans.filter((c) => (c.kind ?? kindOf(c.id)) !== "light");
    const count = (l: typeof chans) => (l.length ? { on: l.filter((c) => c.state === "ON").length, total: l.length } : null);
    const bat = info?.battery?.present ? info.battery : null;
    const tank = info?.tank;
    const grid = mainsGrid(info);

    const warnings: string[] = [];
    if (grid && !grid.present) warnings.push("Mains off");
    if (info?.automation?.powerSaving?.active) warnings.push("Power saving on");
    if (bat?.low && !bat.charging) warnings.push(`Battery low (${bat.percent}%)`);
    if (tank && !tank.ok && tankUsed(info)) warnings.push("Tank sensor not reading");
    if (info?.soil && !info.soil.ok && soilUsed(info)) warnings.push("Soil sensor not reading");
    if (info?.automation?.bypass) warnings.push("Sensor bypass on");
    const blocked = pumps.filter((c) => c.block).length;
    if (blocked) warnings.push(`${blocked} pump${blocked === 1 ? "" : "s"} held off`);

    return {
      boardId: b.boardId,
      name: b.name,
      ownerName: b.ownerName,
      modelCode: b.modelCode,
      modelName: b.modelName,
      reportedModel: info?.device.model ?? null,
      status: state.device.status,
      brokerConnected: state.broker.connected,
      infoAt: state.device.infoAt,
      firmware: info?.device.firmware ?? null,
      uptimeSec: info?.device.uptimeSec ?? null,
      wifi: info ? { ssid: info.wifi.ssid, rssi: info.wifi.rssi } : null,
      battery: bat ? { percent: bat.percent, charging: !!bat.charging, low: bat.low } : null,
      mains: grid ? grid.present : null,
      tank: tank?.ok && tank.percent >= 0 ? tank.percent : null,
      soil: soilPct(info),
      lights: count(lights),
      pumps: count(pumps),
      warnings,
    };
  });
}

function publish(board: BoardConn, topic: (t: ReturnType<typeof topicsFor>) => string, payload: string): Promise<void> {
  const { client } = getHub(board);
  return new Promise((resolve, reject) => {
    if (!client.connected) return reject(new Error("Dashboard is not connected to this board's MQTT broker"));
    client.publish(topic(topicsFor(board.boardId)), payload, { qos: 1, retain: false }, (err) => (err ? reject(err) : resolve()));
  });
}

/** Manual ON/OFF for one slot (the board ignores it unless the slot is in manual mode). */
export function sendChannelCommand(board: BoardConn, id: number, cmd: OnOff | "TOGGLE"): Promise<void> {
  return publish(board, (t) => t.channelSet(id), cmd);
}

/** Mode, name and schedule rules for one slot, in the board's "key=value;..." format. */
export function sendChannelConfig(
  board: BoardConn,
  id: number,
  cfg: { mode: ChannelMode; name: string; rules: ScheduleRule[]; water?: PumpWater },
): Promise<void> {
  const rules = cfg.rules.map(ruleToWire).join(",");
  const w = cfg.water;   // firmware 2.2+ pumps only
  const soil = w?.soil !== undefined ? `;soil=${w.soil ? 1 : 0};dry=${w.dry};wet=${w.wet}` : "";   // firmware 2.3+
  const water = w ? `;sensor=${w.sensor};low=${w.low};high=${w.high};start=${w.start};maxRun=${w.maxRun};rest=${w.rest}${soil}` : "";
  return publish(board, (t) => t.channelConfig(id), `mode=${cfg.mode};name=${cfg.name};rules=${rules}${water}`);
}

/* ---------------- WiFi on the board ---------------- */

/** Board scans for networks and answers on <base>/wifi/networks. */
export function sendWifiScan(board: BoardConn): Promise<void> {
  return publish(board, (t) => t.wifiScan, "scan");
}

/** Board switches to this network; saves it only if MQTT works there. Empty password = saved one / open network. */
export function sendWifiConnect(board: BoardConn, ssid: string, password: string): Promise<void> {
  return publish(board, (t) => t.wifiConnect, `${ssid}\n${password}`);
}

/** Remove a network that was added from the dashboard. */
export function sendWifiForget(board: BoardConn, ssid: string): Promise<void> {
  return publish(board, (t) => t.wifiForget, ssid);
}

/* ---------------- Automation (power saving, tank, pumps) ---------------- */

/** All settings in the board's "key=value;..." format, see AutomationService.h */
export function sendAutomation(board: BoardConn, a: AutomationInput): Promise<void> {
  const p = [
    `ps=${a.ps ? 1 : 0}`, `psLimit=${a.psLimit}`, `psResume=${a.psResume}`,
    `tankEmpty=${a.tankEmpty}`, `tankFull=${a.tankFull}`, `tankL=${a.tankL}`,
    `fillStart=${a.fillStart}`, `fillStop=${a.fillStop}`, `dryRun=${a.dryRun}`,
    `fillMax=${a.fillMax}`, `fillRest=${a.fillRest}`, `bypass=${a.bypass ? 1 : 0}`,
  ];
  if (a.soilDryMv !== undefined && a.soilWetMv !== undefined) p.push(`soilDryMv=${a.soilDryMv}`, `soilWetMv=${a.soilWetMv}`);
  return publish(board, (t) => t.automation, p.join(";"));
}

/* ---------------- Board control ---------------- */

/** Board reboots ~1 s later (not retained, so it cannot loop on reconnect). */
export function sendRestart(board: BoardConn): Promise<void> {
  return publish(board, (t) => t.restart, "restart");
}
