import "server-only";
import type { RowDataPacket } from "mysql2";
import { db } from "./db";
import { env } from "./env";
import { wallMs, wallNow, wallStamp } from "./farm-time";
import { CHANNEL_COUNT, defaultName, kindOf } from "./channels";
import type { Analytics, Channel, ReportRange } from "./types";

export const RANGES: ReportRange[] = ["24h", "7d", "30d"];

const HOUR = 3600_000;
const DAY = 24 * HOUR;
/** Tank changes smaller than this (in %) are treated as sensor noise for the water estimate. */
const TANK_NOISE_PCT = 3;

type PeriodRow = RowDataPacket & { kind: string; channel_id: number | null; label: string; started_at: string; ended_at: string | null };
type ReadingRow = RowDataPacket & { at: string; tank_pct: number | null; tank_litres: number | null; soil_pct: number | null; battery_v: string | null; battery_pct: number | null; rssi: number | null };

/**
 * Reports for one board over the last 24 h (hourly buckets) or 7 / 30 days (daily buckets, farm days).
 * channels = what the board reports now, for current output names.
 */
export async function boardAnalytics(boardId: string, range: ReportRange, channels: Channel[] | undefined): Promise<Analytics> {
  const nowW = wallNow();
  const hourly = range === "24h";
  const bucketMs = hourly ? HOUR : DAY;
  const n = hourly ? 24 : range === "7d" ? 7 : 30;
  const startW = Math.floor(nowW / bucketMs) * bucketMs - (n - 1) * bucketMs;
  const from = wallStamp(startW), to = wallStamp(nowW);
  const buckets = Array.from({ length: n }, (_, i) => {
    const s = wallStamp(startW + i * bucketMs);
    return hourly ? s.slice(11, 16) : s.slice(0, 10);
  });

  const pool = db();
  const [[periods], [readings], [counts], [firstSeen]] = await Promise.all([
    pool.query<PeriodRow[]>(
      `SELECT kind, channel_id, label, started_at, ended_at FROM activity_periods
        WHERE board_id = ? AND started_at < ? AND (ended_at IS NULL OR ended_at > ?) ORDER BY started_at`,
      [boardId, to, from],
    ),
    pool.query<ReadingRow[]>(
      "SELECT at, tank_pct, tank_litres, soil_pct, battery_v, battery_pct, rssi FROM board_readings WHERE board_id = ? AND at >= ? ORDER BY at",
      [boardId, from],
    ),
    pool.query<(RowDataPacket & { reboots: string | null; actions: string | null })[]>(
      `SELECT SUM(type = 'reboot') AS reboots, SUM(source = 'user') AS actions
         FROM activity_log WHERE board_id = ? AND at >= ?`,
      [boardId, from],
    ),
    pool.query<(RowDataPacket & { first: string | null })[]>(
      "SELECT MIN(at) AS first FROM board_readings WHERE board_id = ?",
      [boardId],
    ),
  ]);

  /* ---------- spans ---------- */
  const clip = (p: PeriodRow) => {
    const s = Math.max(wallMs(p.started_at), startW);
    const e = Math.min(p.ended_at ? wallMs(p.ended_at) : nowW, nowW);
    return [s, Math.max(s, e)] as const;
  };

  const outs = new Map<number, Analytics["outputs"][number]>();
  const output = (id: number) => {
    let o = outs.get(id);
    if (!o) {
      o = { id, name: defaultName(id), kind: kindOf(id), totalSec: 0, runs: 0, longestSec: 0, perBucket: new Array(n).fill(0) };
      outs.set(id, o);
    }
    return o;
  };
  for (const c of channels ?? []) { const o = output(c.id); o.name = c.name; if (c.kind) o.kind = c.kind; }

  let gridOff = 0, gridLongest = 0, gridCount = 0, offline = 0, offlineCount = 0, psSec = 0;
  const outages: Analytics["grid"]["recent"] = [];

  for (const p of periods) {
    const [s, e] = clip(p);
    const sec = (e - s) / 1000;
    if (p.kind === "output" && p.channel_id && p.channel_id <= CHANNEL_COUNT) {
      const o = output(p.channel_id);
      if (!channels?.length && p.label) o.name = p.label;
      o.totalSec += sec;
      o.longestSec = Math.max(o.longestSec, sec);
      if (wallMs(p.started_at) >= startW) o.runs++;
      // Split over buckets
      for (let b = Math.floor((s - startW) / bucketMs); b < n && startW + b * bucketMs < e; b++) {
        const bs = startW + b * bucketMs, be = bs + bucketMs;
        o.perBucket[b] += Math.max(0, Math.min(e, be) - Math.max(s, bs)) / 1000;
      }
    } else if (p.kind === "grid-off") {
      gridOff += sec;
      gridLongest = Math.max(gridLongest, sec);
      gridCount++;
      const full = ((p.ended_at ? wallMs(p.ended_at) : nowW) - wallMs(p.started_at)) / 1000;
      outages.push({ start: p.started_at, end: p.ended_at, sec: Math.round(full) });
    } else if (p.kind === "offline") {
      offline += sec;
      offlineCount++;
    } else if (p.kind === "power-saving") {
      psSec += sec;
    }
  }

  /* ---------- readings ---------- */
  const tankPts: Analytics["tank"]["points"] = [];
  const batPts: Analytics["battery"]["points"] = [];
  const soilPts: Analytics["soil"]["points"] = [];
  const pointMs = hourly ? env.readingEveryMin * 60_000 : range === "7d" ? HOUR : 3 * HOUR;
  type Acc = { t: number; tank: number[]; soil: number[]; bat: number[]; v: number[] };
  const groups: Acc[] = [];
  let minPct: number | null = null, maxPct: number | null = null;
  let filled = 0, used = 0, haveLitres = false;
  let ref: { pct: number; l: number | null } | null = null;
  let batMin: number | null = null, batSum = 0, batN = 0, rssiSum = 0, rssiN = 0;
  let soilMin: number | null = null, soilMax: number | null = null, soilSum = 0, soilN = 0;

  for (const r of readings) {
    const t = wallMs(r.at);
    const key = Math.floor(t / pointMs) * pointMs;
    let gAcc = groups[groups.length - 1];
    if (!gAcc || gAcc.t !== key) groups.push((gAcc = { t: key, tank: [], soil: [], bat: [], v: [] }));

    if (r.tank_pct !== null) {
      const pct = r.tank_pct;
      gAcc.tank.push(pct);
      minPct = minPct === null ? pct : Math.min(minPct, pct);
      maxPct = maxPct === null ? pct : Math.max(maxPct, pct);
      // Water in / out: count a change once it is bigger than sensor noise
      if (!ref) ref = { pct, l: r.tank_litres };
      else if (Math.abs(pct - ref.pct) >= TANK_NOISE_PCT) {
        if (r.tank_litres !== null && ref.l !== null) {
          haveLitres = true;
          const d = r.tank_litres - ref.l;
          if (d > 0) filled += d; else used -= d;
        }
        ref = { pct, l: r.tank_litres };
      }
    }
    if (r.soil_pct !== null) {
      gAcc.soil.push(r.soil_pct);
      soilMin = soilMin === null ? r.soil_pct : Math.min(soilMin, r.soil_pct);
      soilMax = soilMax === null ? r.soil_pct : Math.max(soilMax, r.soil_pct);
      soilSum += r.soil_pct;
      soilN++;
    }
    if (r.battery_pct !== null) {
      gAcc.bat.push(r.battery_pct);
      batMin = batMin === null ? r.battery_pct : Math.min(batMin, r.battery_pct);
      batSum += r.battery_pct;
      batN++;
    }
    if (r.battery_v !== null) gAcc.v.push(Number(r.battery_v));
    if (r.rssi !== null) { rssiSum += r.rssi; rssiN++; }
  }

  const avg = (a: number[]) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null);
  let lastT: number | null = null;
  for (const gr of groups) {
    // A gap (board or dashboard off) breaks the line instead of drawing across it
    if (lastT !== null && gr.t - lastT > 2.5 * pointMs) {
      const at = wallStamp(lastT + pointMs);
      tankPts.push({ at, pct: null });
      soilPts.push({ at, pct: null });
      batPts.push({ at, pct: null, v: null });
    }
    const at = wallStamp(gr.t);
    tankPts.push({ at, pct: avg(gr.tank) });
    soilPts.push({ at, pct: avg(gr.soil) });
    batPts.push({ at, pct: avg(gr.bat), v: avg(gr.v) });
    lastT = gr.t;
  }

  /* ---------- totals ---------- */
  const first = firstSeen[0]?.first ? wallMs(firstSeen[0].first) : null;
  const watched = first === null ? 0 : (nowW - Math.max(startW, first)) / 1000;
  const onlinePct = watched > 60 ? Math.max(0, Math.min(100, Math.round((1 - offline / watched) * 1000) / 10)) : null;

  return {
    range, from, to, buckets, bucketSec: bucketMs / 1000,
    outputs: [...outs.values()]
      .sort((a, b) => a.id - b.id)
      .map((o) => ({ ...o, totalSec: Math.round(o.totalSec), longestSec: Math.round(o.longestSec), perBucket: o.perBucket.map(Math.round) })),
    tank: {
      points: tankPts, minPct, maxPct,
      filledL: haveLitres ? Math.round(filled) : null,
      usedL: haveLitres ? Math.round(used) : null,
    },
    soil: { points: soilPts, minPct: soilMin, maxPct: soilMax, avgPct: soilN ? Math.round(soilSum / soilN) : null },
    battery: { points: batPts, minPct: batMin, avgPct: batN ? Math.round(batSum / batN) : null },
    grid: {
      outages: gridCount, offSec: Math.round(gridOff), longestSec: Math.round(gridLongest),
      recent: outages.reverse().slice(0, 8),
    },
    board: {
      offlineSec: Math.round(offline), offlineCount,
      reboots: Number(counts[0]?.reboots ?? 0),
      avgRssi: rssiN ? Math.round(rssiSum / rssiN) : null,
      onlinePct,
    },
    powerSavingSec: Math.round(psSec),
    userActions: Number(counts[0]?.actions ?? 0),
    readingsCount: readings.length,
  };
}
