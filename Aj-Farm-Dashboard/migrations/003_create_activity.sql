-- Activity history and the data behind the Reports page.
-- Written by the dashboard server (src/lib/recorder.ts and src/lib/activity.ts) while it runs.
-- Times are the farm's local wall-clock time (FARM_TZ in .env.local, default Asia/Kolkata).

-- Everything that happened: board events (output on/off, power cut, offline, reboot ...)
-- and user actions (switch, schedule change, settings, login, board / user changes).
--   board_id NULL = not about one board (login, user management).
--   source   : board | user | system
--   category : output | power | water | board | network | settings | admin | auth
CREATE TABLE IF NOT EXISTS activity_log (
  id         BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  at         DATETIME         NOT NULL,
  board_id   VARCHAR(32)      NULL,
  source     VARCHAR(8)       NOT NULL,
  category   VARCHAR(16)      NOT NULL,
  type       VARCHAR(32)      NOT NULL,
  level      VARCHAR(8)       NOT NULL DEFAULT 'info',   -- info | warn | bad | ok
  channel_id TINYINT UNSIGNED NULL,
  user_id    INT UNSIGNED     NULL,
  username   VARCHAR(32)      NULL,
  message    VARCHAR(255)     NOT NULL,
  details    JSON             NULL,
  PRIMARY KEY (id),
  KEY ix_activity_board_at (board_id, at),
  KEY ix_activity_at (at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Time spans, for run-time and outage reports.
--   kind: output (a light or pump was ON) | grid-off (mains cut) | offline (board unreachable)
--         | power-saving (pumps held off by low battery)
--   ended_at NULL = still going. last_seen_at is refreshed every few minutes, so a span left open
--   when the dashboard stopped is closed at the last time it was seen.
CREATE TABLE IF NOT EXISTS activity_periods (
  id           BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  board_id     VARCHAR(32)      NOT NULL,
  kind         VARCHAR(16)      NOT NULL,
  channel_id   TINYINT UNSIGNED NULL,
  label        VARCHAR(60)      NOT NULL DEFAULT '',
  started_at   DATETIME         NOT NULL,
  ended_at     DATETIME         NULL,
  last_seen_at DATETIME         NOT NULL,
  PRIMARY KEY (id),
  KEY ix_periods_board_start (board_id, started_at),
  KEY ix_periods_open (board_id, kind, ended_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sensor readings, one row per board every few minutes (READING_EVERY_MIN, default 5).
CREATE TABLE IF NOT EXISTS board_readings (
  id          BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  board_id    VARCHAR(32)       NOT NULL,
  at          DATETIME          NOT NULL,
  tank_pct    TINYINT           NULL,      -- NULL = no reading
  tank_litres INT               NULL,
  battery_v   DECIMAL(5,2)      NULL,
  battery_pct TINYINT UNSIGNED  NULL,
  charging    TINYINT(1)        NULL,
  grid_on     TINYINT(1)        NULL,
  grid_v      SMALLINT UNSIGNED NULL,
  rssi        SMALLINT          NULL,
  free_heap   INT UNSIGNED      NULL,
  outputs_on  TINYINT UNSIGNED  NULL,
  PRIMARY KEY (id),
  KEY ix_readings_board_at (board_id, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
