export type OnOff = "ON" | "OFF";
/**
 * level    = a pump with the water sensor runs from the tank level (start / stop %).
 * moisture = a pump with the soil sensor waters when the soil is dry (dry / wet %), firmware 2.3+.
 */
export type ChannelMode = "manual" | "schedule" | "level" | "moisture";
/** Firmware 2.2+: light | pump. Older boards: drip / fill for their two fixed pumps. */
export type ChannelKind = "light" | "pump" | "drip" | "fill";
/** Water sensor a pump follows (firmware 2.2+). */
export type WaterSensor = "none" | "tank";
/** One pump's own water-sensor and safety settings (firmware 2.2+). */
export type PumpWater = {
  sensor: WaterSensor;
  low: number;      // % - with the sensor: won't run below this (0 = off)
  high: number;     // % - with the sensor: stops at or above this (100 = off)
  start: number;    // % - level mode starts at or below this
  maxRun: number;   // minutes per run, then rests (0 = no limit)
  rest: number;     // minutes
  /** Soil moisture sensor (firmware 2.3+; absent on older boards). */
  soil?: boolean;   // follow the soil sensor: schedule skips watering wet soil
  dry?: number;     // % - moisture mode starts at or below this
  wet?: number;     // % - stops / skips watering at or above this
};
/** Why the board is holding an output OFF. */
export type ChannelBlock = "" | "power-saving" | "tank-empty" | "tank-full" | "rest" | "no-sensor" | "soil-wet" | "no-soil-sensor";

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
} & Partial<PumpWater> & {
  restSec?: number;        // pump resting after max run: seconds left
};

export type AutomationSettings = {
  powerSaving: { enabled: boolean; active: boolean; limit: number; resume: number };
  tank: { emptyCm: number; fullCm: number; litres: number };
  /** Firmware 2.1 and older only: one shared fill / drip setting. 2.2+ has them per pump. */
  fill?: { start: number; stop: number; maxMin: number; restMin: number; restLeftSec: number };
  drip?: { dryRun: number };
  /** Pumps ignore the tank-level and battery guards (firmware 2.1+). */
  bypass?: boolean;
  /** Soil sensor calibration: reading in dry soil (= 0 %) and in water (= 100 %), firmware 2.3+. */
  soil?: { dryMv: number; wetMv: number };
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
  bypass: boolean;
  /** Soil sensor calibration (only sent to boards that report it, firmware 2.3+). */
  soilDryMv?: number;
  soilWetMv?: number;
};

// Shape of the JSON the ESP32 publishes on <base>/info (firmware 1.4+)
export type DeviceInfo = {
  device: {
    name: string;
    id: string;
    firmware: string;
    /** BOARD_MODEL in Config.h ("m1"), firmware 2.2.1+ */
    model?: string;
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
  /**
   * Mains (light) present - ZMPT101B, firmware 2.0+.
   * sensor = false (firmware 2.2.1+): no module on the pin, present / volts mean nothing. Use mainsGrid().
   */
  grid?: { sensor?: boolean; present: boolean; volts: number; rmsMv: number; biasMv?: number; pin: number };
  /** Tank level - JSN-SR04T, firmware 2.0+. percent = -1 when there is no reading. */
  tank?: { ok: boolean; distanceCm: number; percent: number; litres: number };
  /** Soil moisture - capacitive sensor, firmware 2.3+. percent = -1 when there is no reading (0 = dry, 100 = wet). */
  soil?: { ok: boolean; mv: number; percent: number; pin: number };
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

/* ---------------- dashboard users ---------------- */

/**
 * master = super admin from .env.local: everything, incl. sub-admins and visitor leads.
 * admin  = sub-admin: manages clients and every board.
 * client = signed up on the main page: sees only the boards they own.
 */
export type Role = "master" | "admin" | "client";

/** A user as shown on the Users page (never includes the password hash). */
export type UserView = {
  id: number;
  username: string;
  fullName: string;
  mobile: string;
  email: string | null;
  role: Role;
  active: boolean;
  lastLoginAt: string | null;   // "2026-12-05 14:00:00" (database time)
  createdAt: string;
  createdBy: string | null;     // username of the admin who added it; null = signed up / env
  boards: number;               // boards this user owns
  signupSource: string | null;  // clients: where they came from ("Direct", "google.com", utm_source)
};

/** Everything about one user, for the super admin / sub-admin detail page. */
export type UserDetail = UserView & {
  signupIp: string | null;
  signupReferrer: string | null;
  /** Main-page visits by this person's browser (before and after signing up). */
  visits: { at: string; path: string; source: string; device: string | null; browser: string | null; os: string | null; ip: string | null }[];
  visitCount: number;
  firstVisitAt: string | null;
};

/* ---------------- boards ---------------- */

/** A board as shown in the dashboard (the MQTT password is never sent to the browser). */
export type BoardView = {
  id: number;
  boardId: string;       // BOARD_ID in the firmware's Config.h
  name: string;
  mqttHost: string;
  mqttPort: number;
  mqttUsername: string;
  hasPassword: boolean;
  createdAt: string;
  ownerId: number | null;        // client who owns it; null = not given to a client
  ownerName: string | null;      // owner's username
  modelId: number | null;        // board_models.id (null only if the database predates models)
  modelCode: string | null;      // "m1" = BOARD_MODEL in Config.h
  modelName: string | null;      // "M1"
};

/** A board model / hardware version (M1, M2...). Managed by the super admin. */
export type BoardModel = {
  id: number;
  code: string;          // "m1" = BOARD_MODEL in the firmware's Config.h
  name: string;          // "M1"
  description: string;
  active: boolean;       // false = retired: not offered for new boards
  createdAt: string;
  boards: number;        // boards using it
};

/** Board list entry with its live state (Boards page and board picker). */
export type BoardSummary = Pick<BoardView, "boardId" | "name" | "ownerName" | "modelCode" | "modelName"> & {
  /** Model the board itself reports (firmware 2.2.1+); differs from modelCode = flashed with the wrong firmware. */
  reportedModel: string | null;
  status: "online" | "offline" | "unknown";
  brokerConnected: boolean;
  /** When the board's last report arrived (server ms); null = none yet. Details below are from it. */
  infoAt: number | null;
  firmware: string | null;
  uptimeSec: number | null;
  wifi: { ssid: string; rssi: number } | null;
  battery: { percent: number; charging: boolean; low: boolean } | null;
  /** Mains (light) present; null = no sensor reading. */
  mains: boolean | null;
  /** Tank % (null = no reading). */
  tank: number | null;
  /** Soil moisture % (null = no reading / no sensor). */
  soil: number | null;
  lights: { on: number; total: number } | null;
  pumps: { on: number; total: number } | null;
  /** Short warnings from the last report ("Mains off", "Battery low"...). */
  warnings: string[];
};

/* ---------------- activity history & reports ---------------- */

export type ActivitySource = "board" | "user" | "system";
export type ActivityCategory = "output" | "power" | "water" | "board" | "network" | "settings" | "admin" | "auth";
export type ActivityLevel = "info" | "ok" | "warn" | "bad";

/** One line of the activity log. at = farm local time "2026-12-05 14:00:00". */
export type ActivityItem = {
  id: number;
  at: string;
  boardId: string | null;
  source: ActivitySource;
  category: ActivityCategory;
  type: string;
  level: ActivityLevel;
  channelId: number | null;
  username: string | null;
  message: string;
};

/** A page of the log, newest first. next = pass as ?before= for older items (null = no more). */
export type ActivityPage = { items: ActivityItem[]; next: number | null };

/** Report range: last 24 hours (hourly buckets) or last 7 / 30 days (daily buckets). */
export type ReportRange = "24h" | "7d" | "30d";

/** Reports page data for one board (times are farm local). */
export type Analytics = {
  range: ReportRange;
  from: string;
  to: string;
  /** Bucket labels: "14:00" (24h) or "2026-12-05" (days). */
  buckets: string[];
  bucketSec: number;
  outputs: {
    id: number;
    name: string;
    kind: ChannelKind;
    totalSec: number;
    runs: number;
    longestSec: number;
    perBucket: number[];   // seconds ON in each bucket
  }[];
  tank: {
    points: { at: string; pct: number | null }[];
    minPct: number | null;
    maxPct: number | null;
    filledL: number | null;   // ≈ litres that came in (level going up)
    usedL: number | null;     // ≈ litres that went out (level going down)
  };
  /** Soil moisture (0 = dry, 100 = wet); all null when the board has no soil sensor readings in the range. */
  soil: { points: { at: string; pct: number | null }[]; minPct: number | null; maxPct: number | null; avgPct: number | null };
  battery: { points: { at: string; pct: number | null; v: number | null }[]; minPct: number | null; avgPct: number | null };
  grid: {
    outages: number;
    offSec: number;
    longestSec: number;
    recent: { start: string; end: string | null; sec: number }[];
  };
  board: {
    offlineSec: number;
    offlineCount: number;
    reboots: number;
    avgRssi: number | null;
    /** Share of the range the board was online, of the time the dashboard was watching (null = no data). */
    onlinePct: number | null;
  };
  powerSavingSec: number;
  userActions: number;
  readingsCount: number;
};

/* ---------------- main-page visitors & leads (super admin) ---------------- */

export type LeadsRange = "7d" | "30d" | "90d";

export type ContactStatus = "new" | "contacted" | "closed";

/** One "Contact us" request from the main page. */
export type ContactRequest = {
  id: number; at: string; fullName: string; mobile: string; email: string; message: string | null;
  source: string; ip: string | null; status: ContactStatus; updatedAt: string | null;
  /** Account made later from the same browser (or with the same email / mobile). */
  user: { id: number; username: string } | null;
};

/** One page of a table: items, total rows, 1-based page number and rows per page. */
export type Paged<T> = { items: T[]; total: number; page: number; size: number };

export type LeadTable = "visits" | "signups" | "contacts";

/** One recorded main-page visit. */
export type LeadVisit = {
  id: number; at: string; source: string; device: string | null; browser: string | null; os: string | null;
  ip: string | null; path: string; referrer: string | null; user: { id: number; username: string } | null;
};

/** One public sign-up (client created on the main page). */
export type LeadSignup = {
  id: number; username: string; fullName: string; email: string | null; mobile: string; createdAt: string;
  source: string | null; visitsBefore: number; boards: number; lastLoginAt: string | null; active: boolean;
};

/** Contact requests page, with how many there are of each status. */
export type ContactPage = Paged<ContactRequest> & { counts: Record<ContactStatus | "all", number> };

export type LeadsReport = {
  range: LeadsRange;
  days: string[];                 // "2026-12-05", oldest first
  visitsPerDay: number[];
  signupsPerDay: number[];
  contactsPerDay: number[];
  totals: { visits: number; visitors: number; signups: number; conversionPct: number | null; today: number; contacts: number; contactsNew: number };
  sources: { name: string; visits: number; signups: number }[];
  devices: { name: string; visits: number }[];
  browsers: { name: string; visits: number }[];
  /** First page of each table; the pages after it come from GET /api/leads/[table]. */
  visits: Paged<LeadVisit>;
  signups: Paged<LeadSignup>;
  contacts: ContactPage;
};
