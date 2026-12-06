-- Board models (hardware versions): M1, M2, ... Only the super admin adds / edits / removes them
-- (/dashboard/models). Whoever adds or edits a board picks its model.
--   code   : same as BOARD_MODEL in the firmware's Config.h ("m1"); the firmware folder is
--            AJ-Farm-Pilot-<CODE> (AJ-Farm-Pilot-M1). The board reports it in its info message.
--   active : 0 = retired, not offered for new boards (boards that already use it keep it).
CREATE TABLE IF NOT EXISTS board_models (
  id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  code        VARCHAR(16)   NOT NULL,
  name        VARCHAR(60)   NOT NULL,
  description VARCHAR(300)  NOT NULL DEFAULT '',
  active      TINYINT(1)    NOT NULL DEFAULT 1,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_board_models_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO board_models (code, name, description)
VALUES ('m1', 'M1', 'ESP32 · 4 lights + 4 pumps · tank level, mains and battery sensors');

-- Every board has a model. Boards from before this get M1 (the only model so far).
-- A model in use can't be deleted (RESTRICT); retire it instead.
ALTER TABLE boards
  ADD COLUMN model_id INT UNSIGNED NULL AFTER name,
  ADD KEY ix_boards_model (model_id),
  ADD CONSTRAINT fk_boards_model FOREIGN KEY (model_id) REFERENCES board_models (id) ON DELETE RESTRICT;

UPDATE boards SET model_id = (SELECT id FROM board_models WHERE code = 'm1') WHERE model_id IS NULL;
