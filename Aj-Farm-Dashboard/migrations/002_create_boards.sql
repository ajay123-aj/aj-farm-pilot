-- ESP32 boards the dashboard connects to (added by the master admin on the Boards page).
--   board_id : same value as BOARD_ID in the firmware's Config.h; MQTT topics are "aj-farm/<board_id>/..."
--   mqtt_*   : the broker this board uses (same as MQTT_BROKER / PORT / USERNAME / PASSWORD in Config.h).
--              The dashboard opens one MQTT connection per board with these.
--   mqtt_password_enc : AES-256-GCM encrypted with ENCRYPTION_KEY from .env.local (NULL = no password).

CREATE TABLE IF NOT EXISTS boards (
  id                INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  board_id          VARCHAR(32)       NOT NULL,
  name              VARCHAR(60)       NOT NULL,
  mqtt_host         VARCHAR(253)      NOT NULL,
  mqtt_port         SMALLINT UNSIGNED NOT NULL DEFAULT 1883,
  mqtt_username     VARCHAR(64)       NOT NULL DEFAULT '',
  mqtt_password_enc VARCHAR(512)      NULL,
  created_at        DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_boards_board_id (board_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
