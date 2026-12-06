import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db } from "./db";
import { env } from "./env";
import { logActivity, type ActivityEntry } from "./activity";
import { farmStamp, spoken, wallMs, wallStamp } from "./farm-time";
import { blockLabel, dryRunLevel, kindOf, mainsGrid, soilPct, soilUsed } from "./channels";
import type { Channel, DeviceInfo, WifiResult } from "./types";

/**
 * Turns one board's live MQTT reports into history (migrations/003_create_activity.sql):
 *   activity_log     every change: output on/off, mains cut, battery low, board offline / restarted ...
 *   activity_periods spans of time: output ON, mains off, board offline, power saving
 *   board_readings   tank / soil / battery / mains / WiFi every READING_EVERY_MIN minutes
 *
 * It runs inside the dashboard server, one per board hub (src/lib/mqtt.ts), started for every
 * board when the server starts (src/instrumentation.ts). Nothing is recorded while the server is down.
 * Only live reports count: a retained message is the broker's old copy, not something that just happened.
 */

export type RecorderEvents = {
  on(event: "info", fn: (info: DeviceInfo, retained: boolean) => void): unknown;
  on(event: "status", fn: (status: string, retained: boolean) => void): unknown;
  on(event: "wifi-result", fn: (r: WifiResult) => void): unknown;
  on(event: "closed", fn: () => void): unknown;
};

/** How long an "offline" from the broker must last before it counts (it can be a stale last-will). */
const OFFLINE_CONFIRM_MS = 20_000;
/** No live report for this long while "online" = treat the board as offline (board reports every 10 s). */
const SILENT_MS = 90_000;
/** Tank "nearly empty" warning re-arms after rising this much above the dry-run level. */
const TANK_REARM_PCT = 5;
/**
 * An output that switches more than FLAP_LIMIT times in FLAP_WINDOW_MS (e.g. a cycle rule of
 * "every 5 s for 2 s") is summarised: one line per window and one span holding its ON time,
 * instead of a line and a span per switch.
 */
const FLAP_LIMIT = 10;
const FLAP_WINDOW_MS = 10 * 60_000;

type PeriodKind = "output" | "grid-off" | "offline" | "power-saving";
const pkey = (kind: PeriodKind, ch?: number) => (ch ? `${kind}:${ch}` : kind);

const modeLabel = (c: Channel) =>
  c.mode === "manual" ? "manual" : c.mode === "level" ? "auto by tank level" : c.mode === "moisture" ? "auto by soil moisture" : "schedule";

export function attachRecorder(boardId: string, events: RecorderEvents, brokerUp: () => boolean): void {
  let queue: Promise<unknown> = Promise.resolve();
  /** DB writes run one after another, so a span is always opened before it is closed. */
  const run = (fn: () => Promise<unknown>) => {
    queue = queue.then(fn).catch((e) => console.error(`[recorder ${boardId}]`, (e as Error).message));
  };
  const log = (e: Omit<ActivityEntry, "boardId" | "source"> & { source?: ActivityEntry["source"] }) =>
    run(() => logActivity({ boardId, source: "board", ...e }));

  const open = new Map<string, number>();   // period key -> activity_periods.id
  let prev: DeviceInfo | null = null;       // last live report
  let lastLiveAt = 0;                       // real ms
  let online = false;
  let baselineDone = false;
  let pendingOffline: ReturnType<typeof setTimeout> | null = null;
  let prevLiveAt = 0;                       // real ms of the report before the current one
  let lastReading = 0;
  let tankLowArmed = true;
  let stopped = false;
  /** Per output: recent switch times, and the running summary while it is flapping. */
  type Flap = { flips: number[]; sum: null | { start: number; switches: number; onMs: number; onAt: number | null; name: string } };
  const flaps = new Map<number, Flap>();
  const flapOf = (id: number) => { let f = flaps.get(id); if (!f) flaps.set(id, (f = { flips: [], sum: null })); return f; };

  /* ---------------- spans ---------------- */

  const openPeriod = (kind: PeriodKind, startedAt: string, ch?: number, label = "") => {
    const key = pkey(kind, ch);
    if (open.has(key)) return;
    open.set(key, -1);   // reserved until the INSERT returns
    run(async () => {
      const [r] = await db().query<ResultSetHeader>(
        "INSERT INTO activity_periods (board_id, kind, channel_id, label, started_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)",
        [boardId, kind, ch ?? null, label.slice(0, 60), startedAt, farmStamp()],
      );
      if (open.get(key) === -1) open.set(key, r.insertId);
    });
  };

  const closePeriod = (kind: PeriodKind, endedAt: string, ch?: number) => {
    const key = pkey(kind, ch);
    if (!open.has(key)) return;
    open.delete(key);
    run(async () => {
      // Closes the newest open span of this kind (its id may not be known yet when this was queued)
      await db().query(
        `UPDATE activity_periods SET ended_at = GREATEST(started_at, ?), last_seen_at = ?
          WHERE board_id = ? AND kind = ? AND channel_id <=> ? AND ended_at IS NULL`,
        [endedAt, endedAt, boardId, kind, ch ?? null],
      );
    });
  };

  const touchOpenPeriods = () => {
    if (!open.size) return;
    run(() => db().query("UPDATE activity_periods SET last_seen_at = ? WHERE board_id = ? AND ended_at IS NULL", [farmStamp(), boardId]));
  };

  /* ---------------- first live report: pick up where the last run stopped ---------------- */

  async function reconcile(info: DeviceInfo, nowMs: number) {
    type P = RowDataPacket & { id: number; kind: PeriodKind; channel_id: number | null; started_at: string; last_seen_at: string };
    const [rows] = await db().query<P[]>(
      "SELECT id, kind, channel_id, started_at, last_seen_at FROM activity_periods WHERE board_id = ? AND ended_at IS NULL",
      [boardId],
    );
    const onNow = new Set((info.channels ?? []).filter((c) => c.state === "ON").map((c) => c.id));
    const bootStamp = farmStamp(nowMs - info.device.uptimeSec * 1000);
    for (const r of rows) {
      const still =
        r.kind === "output" ? r.channel_id !== null && onNow.has(r.channel_id) :
        r.kind === "grid-off" ? mainsGrid(info)?.present === false :
        r.kind === "power-saving" ? !!info.automation?.powerSaving.active :
        false; // "offline": the board is talking again
      if (still) {
        open.set(pkey(r.kind, r.channel_id ?? undefined), r.id);
        continue;
      }
      // Ended while the dashboard was not watching: best guess is the last time it was seen
      // (for "offline", when the board booted, if that is later).
      const end = r.kind === "offline" && wallMs(bootStamp) > wallMs(r.last_seen_at) ? bootStamp : r.last_seen_at;
      await db().query("UPDATE activity_periods SET ended_at = GREATEST(started_at, ?) WHERE id = ?", [end, r.id]);
      if (r.kind === "offline") {
        const sec = (wallMs(end) - wallMs(r.started_at)) / 1000;
        await logActivity({ boardId, source: "board", category: "board", type: "online", level: "ok", message: `Board is back online (was offline about ${spoken(sec)})` });
      }
    }
  }

  /** Opens spans for whatever is on right now (outputs, mains cut, power saving). */
  function openCurrent(info: DeviceInfo, nowMs: number) {
    for (const c of info.channels ?? []) {
      if (c.state === "ON" && !flaps.get(c.id)?.sum) openPeriod("output", farmStamp(nowMs - (c.onSec ?? 0) * 1000), c.id, c.name);
    }
    const g = mainsGrid(info);
    if (g && !g.present) openPeriod("grid-off", farmStamp(nowMs));
    if (info.automation?.powerSaving.active) openPeriod("power-saving", farmStamp(nowMs));
  }

  /* ---------------- outputs switching very often ---------------- */

  /** Handles one switch. Returns true when the output is (now) summarised, so the caller logs nothing. */
  function flapSwitch(c: Channel, nowMs: number): boolean {
    const f = flapOf(c.id);
    f.flips.push(nowMs);
    while (f.flips.length && f.flips[0] < nowMs - FLAP_WINDOW_MS) f.flips.shift();
    const onAt = c.state === "ON" ? nowMs - (c.onSec ?? 0) * 1000 : null;

    if (!f.sum) {
      if (f.flips.length <= FLAP_LIMIT) return false;
      // Start summarising: end the normal span, count ON time from here
      closePeriod("output", farmStamp(nowMs), c.id);
      f.sum = { start: nowMs, switches: 0, onMs: 0, onAt, name: c.name };
      log({
        category: "output", type: "flapping", level: "warn", channelId: c.id,
        message: `${c.name} is switching on and off very often (${f.flips.length} times in ${FLAP_WINDOW_MS / 60_000} min). Showing a summary every ${FLAP_WINDOW_MS / 60_000} min instead of each switch.`,
      });
      return true;
    }
    const sm = f.sum;
    sm.switches++;
    sm.name = c.name;
    if (c.state === "ON") sm.onAt = onAt;
    else if (sm.onAt !== null) { sm.onMs += Math.max(0, nowMs - sm.onAt); sm.onAt = null; }
    return true;
  }

  /** Writes the summary of each flapping output whose window is over (or all, when end = true). */
  function flapFlush(nowMs: number, info: DeviceInfo | null, end = false) {
    for (const [id, f] of flaps) {
      const sm = f.sum;
      if (!sm || (!end && nowMs - sm.start < FLAP_WINDOW_MS)) continue;
      if (sm.onAt !== null) { sm.onMs += Math.max(0, nowMs - sm.onAt); sm.onAt = nowMs; }
      // ON time as one span at the start of the window (reports add up time per hour / day)
      if (sm.onMs >= 1000) {
        const s0 = farmStamp(sm.start), s1 = farmStamp(sm.start + sm.onMs);
        run(() => db().query(
          "INSERT INTO activity_periods (board_id, kind, channel_id, label, started_at, ended_at, last_seen_at) VALUES (?, 'output', ?, ?, ?, ?, ?)",
          [boardId, id, sm.name.slice(0, 60), s0, s1, s1],
        ));
      }
      log({
        category: "output", type: "flapping-summary", channelId: id,
        message: `${sm.name}: switched ${sm.switches} times in ${spoken((nowMs - sm.start) / 1000)}, ON for ${spoken(sm.onMs / 1000)} in total`,
        details: { switches: sm.switches, onSec: Math.round(sm.onMs / 1000) },
      });
      const calm = f.flips.filter((t) => t >= nowMs - FLAP_WINDOW_MS).length <= FLAP_LIMIT / 2;
      if (end || calm) {
        f.sum = null;
        const ch = info?.channels?.find((c) => c.id === id);
        if (!end) {
          log({ category: "output", type: "flapping-end", level: "ok", channelId: id, message: `${sm.name} switches normally again` });
          if (ch?.state === "ON") openPeriod("output", farmStamp(nowMs), id, ch.name);
        }
      } else {
        f.sum = { ...sm, start: nowMs, switches: 0, onMs: 0 };
      }
    }
  }

  /* ---------------- offline ---------------- */

  function goOffline(atMs: number, why: string) {
    if (!online) return;
    online = false;
    const at = farmStamp(atMs);
    flapFlush(atMs, null, true);
    // Outputs, mains and power saving are unknown while the board is away: end their spans here.
    for (const key of [...open.keys()]) {
      const [kind, ch] = key.split(":") as [PeriodKind, string | undefined];
      if (kind !== "offline") closePeriod(kind, at, ch ? Number(ch) : undefined);
    }
    openPeriod("offline", at);
    log({ category: "board", type: "offline", level: "bad", message: `Board went offline${why}`, at });
  }

  function comeOnline(info: DeviceInfo, nowMs: number) {
    online = true;
    if (open.has("offline")) {
      closePeriod("offline", farmStamp(nowMs));
      const away = lastLiveAt ? ` after ${spoken((nowMs - lastLiveAt) / 1000)}` : "";
      const rebooted = lastLiveAt && info.device.uptimeSec * 1000 < nowMs - lastLiveAt ? ", it restarted" : "";
      log({ category: "board", type: "online", level: "ok", message: `Board is back online${away}${rebooted}` });
    }
    openCurrent(info, nowMs);
  }

  /* ---------------- live report ---------------- */

  function onInfo(info: DeviceInfo, nowMs: number) {
    if (!baselineDone) {
      baselineDone = true;
      online = true;
      run(() => reconcile(info, nowMs).then(() => openCurrent(info, nowMs)));
      prev = info;
      lastLiveAt = nowMs;
      tankLowArmed = !(info.tank?.ok && info.tank.percent >= 0 && info.tank.percent <= (dryRunLevel(info) ?? -1));
      sample(info, nowMs);
      return;
    }
    if (!online) {
      // Fresh start after being away: what is on now opens new spans, no before/after compare
      comeOnline(info, nowMs);
      prev = info;
      lastLiveAt = nowMs;
      sample(info, nowMs);
      return;
    }
    const p = prev;
    prev = info;
    lastLiveAt = nowMs;
    if (!p) return;
    const now = farmStamp(nowMs);

    // Board
    if (info.device.uptimeSec + 30 < p.device.uptimeSec) {
      log({ category: "board", type: "reboot", level: "warn", message: `Board restarted (was up ${spoken(p.device.uptimeSec)})` });
    }
    if (info.device.firmware !== p.device.firmware) {
      log({ category: "board", type: "firmware", message: `Firmware changed from ${p.device.firmware} to ${info.device.firmware}` });
    }
    if (info.wifi.ssid !== p.wifi.ssid) {
      log({ category: "network", type: "wifi-change", message: `Board moved to WiFi "${info.wifi.ssid}" (was "${p.wifi.ssid}")` });
    }

    // Outputs
    const before = new Map((p.channels ?? []).map((c) => [c.id, c]));
    for (const c of info.channels ?? []) {
      const o = before.get(c.id);
      if (!o) continue;
      if (c.state !== o.state && flapSwitch(c, nowMs)) {
        // summarised, see flapFlush
      } else if (c.state !== o.state) {
        if (c.state === "ON") {
          openPeriod("output", farmStamp(nowMs - (c.onSec ?? 0) * 1000), c.id, c.name);
          log({ category: "output", type: "on", level: "ok", channelId: c.id, message: `${c.name} turned ON (${modeLabel(c)})`, details: { mode: c.mode } });
        } else {
          closePeriod("output", now, c.id);
          const ran = o.onSec !== undefined ? ` after ${spoken(o.onSec + (nowMs - (prevLiveAt || nowMs)) / 1000)}` : "";
          const why = c.block && c.want ? ` (${blockLabel(c.block)})` : "";
          log({ category: "output", type: "off", channelId: c.id, message: `${c.name} turned OFF${ran}${why}`, details: { mode: c.mode, block: c.block || null } });
        }
      }
      if ((c.kind ?? kindOf(c.id)) !== "light" && (c.block ?? "") !== (o.block ?? "")) {
        const stoppedByIt = c.state === "OFF" && o.state === "ON";   // the OFF line already says why
        if (c.block && !stoppedByIt) log({ category: "water", type: "held-off", level: "warn", channelId: c.id, message: `${c.name} held off: ${blockLabel(c.block)}`, details: { block: c.block } });
        else if (!c.block) log({ category: "water", type: "released", level: "ok", channelId: c.id, message: `${c.name} no longer held off` });
      }
    }

    flapFlush(nowMs, info);

    // Mains (only while a ZMPT101B is attached: without one there is nothing to report)
    const g = mainsGrid(info), pg = mainsGrid(p);
    if (g && pg && g.present !== pg.present) {
      if (!g.present) {
        openPeriod("grid-off", now);
        log({ category: "power", type: "grid-off", level: "bad", message: "Light (mains) went OFF, running on battery" });
      } else {
        closePeriod("grid-off", now);
        log({ category: "power", type: "grid-on", level: "ok", message: `Light (mains) came back (≈ ${g.volts} V)` });
      }
    } else if (pg && !pg.present && !g) {
      closePeriod("grid-off", now);   // sensor unplugged during a cut: stop counting it
    }
    if (info.grid?.sensor === false && p.grid && p.grid.sensor !== false) {
      log({ category: "power", type: "grid-sensor", level: "warn", message: "Mains sensor (ZMPT101B) not detected" });
    } else if (info.grid && info.grid.sensor !== false && p.grid?.sensor === false) {
      log({ category: "power", type: "grid-sensor", level: "ok", message: `Mains sensor (ZMPT101B) detected, light is ${info.grid.present ? "ON" : "OFF"}` });
    }

    // Battery
    if (info.battery?.present && p.battery?.present && info.battery.low !== p.battery.low) {
      log(info.battery.low
        ? { category: "power", type: "battery-low", level: "warn", message: `Battery low: ${info.battery.percent}% (${info.battery.voltage.toFixed(2)} V)` }
        : { category: "power", type: "battery-ok", level: "ok", message: `Battery recovered: ${info.battery.percent}%` });
    }

    // Power saving
    const ps = info.automation?.powerSaving, pps = p.automation?.powerSaving;
    if (ps && pps && ps.active !== pps.active) {
      if (ps.active) {
        openPeriod("power-saving", now);
        log({ category: "power", type: "power-saving-on", level: "warn", message: `Power saving started: battery at ${info.battery?.percent ?? "?"}%, pumps held off` });
      } else {
        closePeriod("power-saving", now);
        log({ category: "power", type: "power-saving-off", level: "ok", message: "Power saving ended, pumps allowed again" });
      }
    }

    // Tank
    if (info.tank && p.tank && info.tank.ok !== p.tank.ok) {
      log(info.tank.ok
        ? { category: "water", type: "tank-sensor-ok", level: "ok", message: "Tank sensor is reading again" }
        : { category: "water", type: "tank-sensor-lost", level: "warn", message: "No reading from the tank sensor" });
    }
    // Soil moisture sensor (firmware 2.3+)
    if (info.soil && p.soil && info.soil.ok !== p.soil.ok) {
      log(info.soil.ok
        ? { category: "water", type: "soil-sensor-ok", level: "ok", message: `Soil moisture sensor is reading again (${info.soil.percent}%)` }
        : { category: "water", type: "soil-sensor-lost", level: soilUsed(info) ? "warn" : "info", message: "No reading from the soil moisture sensor" });
    }
    const dry = dryRunLevel(info);
    if (info.tank?.ok && info.tank.percent >= 0 && dry !== undefined) {
      if (tankLowArmed && info.tank.percent <= dry) {
        tankLowArmed = false;
        log({ category: "water", type: "tank-empty", level: "warn", message: `Tank nearly empty: ${info.tank.percent}%` });
      } else if (!tankLowArmed && info.tank.percent > dry + TANK_REARM_PCT) {
        tankLowArmed = true;
      }
    }

    sample(info, nowMs);
  }


  function sample(info: DeviceInfo, nowMs: number) {
    if (nowMs - lastReading < env.readingEveryMin * 60_000 - 2_000) return;
    lastReading = nowMs;
    const t = info.tank, b = info.battery, g = mainsGrid(info);
    run(() => db().query(
      `INSERT INTO board_readings (board_id, at, tank_pct, tank_litres, soil_pct, battery_v, battery_pct, charging, grid_on, grid_v, rssi, free_heap, outputs_on)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        boardId, farmStamp(nowMs),
        t?.ok && t.percent >= 0 ? Math.round(t.percent) : null,
        t?.ok && t.percent >= 0 && t.litres ? Math.round(t.litres) : null,
        soilPct(info),
        b?.present ? b.voltage : null,
        b?.present ? Math.round(b.percent) : null,
        b?.present && b.charging !== undefined ? (b.charging ? 1 : 0) : null,
        g ? (g.present ? 1 : 0) : null,
        g ? Math.round(g.volts) : null,
        info.wifi.rssi,
        info.device.freeHeap,
        (info.channels ?? []).filter((c) => c.state === "ON").length,
      ],
    ));
    touchOpenPeriods();
  }

  /* ---------------- wiring ---------------- */

  events.on("info", (info, retained) => {
    if (stopped || retained) return;
    if (pendingOffline) { clearTimeout(pendingOffline); pendingOffline = null; }
    const nowMs = Date.now();
    prevLiveAt = lastLiveAt;
    onInfo(info, nowMs);
  });

  events.on("status", (status, retained) => {
    if (stopped || status !== "offline") return;
    if (retained && !baselineDone) {
      // Dashboard just started and the board is already gone: start (or continue) the offline span.
      baselineDone = true;
      run(async () => {
        type P = RowDataPacket & { n: number };
        // Outputs, mains cut etc. left open ended when the board went away (best guess: last seen)
        await db().query(
          "UPDATE activity_periods SET ended_at = GREATEST(started_at, last_seen_at) WHERE board_id = ? AND kind <> 'offline' AND ended_at IS NULL",
          [boardId],
        );
        const [r] = await db().query<P[]>("SELECT COUNT(*) AS n FROM activity_periods WHERE board_id = ? AND kind = 'offline' AND ended_at IS NULL", [boardId]);
        if (r[0].n) {
          open.set("offline", -1);
          // A live report may have arrived while this ran: the board is back
          if (lastLiveAt) closePeriod("offline", farmStamp(lastLiveAt));
        } else if (!lastLiveAt) {
          online = true;
          goOffline(Date.now(), " (seen when the dashboard started)");
        }
      });
      return;
    }
    if (pendingOffline || !online) return;
    const at = Date.now();
    pendingOffline = setTimeout(() => {
      pendingOffline = null;
      if (lastLiveAt < at) goOffline(lastLiveAt || at, "");
    }, OFFLINE_CONFIRM_MS);
  });

  events.on("wifi-result", (r) => {
    if (stopped || r.action === "scan") return;
    const what = r.action === "connect" ? `join WiFi "${r.ssid}"` : `forget WiFi "${r.ssid}"`;
    log({ category: "network", type: `wifi-${r.action}`, level: r.ok ? "ok" : "warn", message: r.ok ? `Board did ${what}` : `Board could not ${what}: ${r.message}` });
  });

  // Silence watchdog: no last-will arrived, but the board stopped reporting.
  const watchdog = setInterval(() => {
    if (online && baselineDone && lastLiveAt && brokerUp() && Date.now() - lastLiveAt > SILENT_MS) {
      goOffline(lastLiveAt, " (stopped reporting)");
    }
  }, 30_000);
  watchdog.unref?.();

  events.on("closed", () => {
    stopped = true;
    if (online) flapFlush(Date.now(), prev, true);
    clearInterval(watchdog);
    if (pendingOffline) clearTimeout(pendingOffline);
    touchOpenPeriods();
  });

  scheduleCleanup();
}

/* ---------------- old history ---------------- */

const g = globalThis as unknown as { __ajfCleanup?: ReturnType<typeof setInterval> };

/** Once a day, deletes history older than ACTIVITY_KEEP_DAYS (one timer per server). */
function scheduleCleanup() {
  if (g.__ajfCleanup) return;
  const clean = async () => {
    const days = env.activityKeepDays;
    if (!days) return;
    const cutoff = wallStamp(wallMs(farmStamp()) - days * 86_400_000);
    try {
      await db().query("DELETE FROM activity_log WHERE at < ? LIMIT 50000", [cutoff]);
      await db().query("DELETE FROM board_readings WHERE at < ? LIMIT 50000", [cutoff]);
      await db().query("DELETE FROM activity_periods WHERE ended_at IS NOT NULL AND ended_at < ? LIMIT 50000", [cutoff]);
    } catch (e) {
      console.error("[recorder] cleanup:", (e as Error).message);
    }
  };
  g.__ajfCleanup = setInterval(clean, 24 * 3600_000);
  g.__ajfCleanup.unref?.();
  setTimeout(clean, 60_000).unref?.();
}
