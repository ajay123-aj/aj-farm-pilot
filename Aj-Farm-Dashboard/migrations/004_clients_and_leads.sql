-- Public sign-up (clients), sub-admins, board owners and main-page visitor tracking.
--
-- users.role
--   master : the super admin from .env.local (MASTER_ADMIN_*). Sees and manages everything, incl. leads.
--   admin  : sub-admin, added by the super admin. Manages clients and every board.
--   client : signed up on the main page (or added by an admin). Sees only the boards they own.
-- users.email is required for new users (sign-up and Users page); older rows may have none.
-- users.signup_* : where a client came from (first main-page visit before signing up).

ALTER TABLE users
  MODIFY role ENUM('master', 'admin', 'client') NOT NULL DEFAULT 'client',
  ADD COLUMN email           VARCHAR(190) NULL AFTER mobile,
  ADD COLUMN created_by      INT UNSIGNED NULL AFTER session_version,
  ADD COLUMN signup_visitor  VARCHAR(40)  NULL,
  ADD COLUMN signup_ip       VARCHAR(45)  NULL,
  ADD COLUMN signup_referrer VARCHAR(255) NULL,
  ADD COLUMN signup_source   VARCHAR(100) NULL,
  ADD UNIQUE KEY uq_users_email (email);

-- owner_id NULL = not given to a client (only the super admin and sub-admins see it).
-- Deleting a client keeps their boards, without an owner.
ALTER TABLE boards
  ADD COLUMN owner_id INT UNSIGNED NULL AFTER name,
  ADD KEY ix_boards_owner (owner_id),
  ADD CONSTRAINT fk_boards_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE SET NULL;

-- Visits to the public main page (one row per visitor per page per 30 minutes; bots skipped).
--   visitor_id : random id in the "ajf_vid" cookie, links visits to a later sign-up (user_id).
--   source     : utm_source, else the referring site, else "Direct".
CREATE TABLE IF NOT EXISTS site_visits (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  at           DATETIME        NOT NULL,
  visitor_id   VARCHAR(40)     NOT NULL,
  path         VARCHAR(255)    NOT NULL DEFAULT '/',
  ip           VARCHAR(45)     NULL,
  user_agent   VARCHAR(400)    NULL,
  device       VARCHAR(16)     NULL,
  browser      VARCHAR(32)     NULL,
  os           VARCHAR(32)     NULL,
  referrer     VARCHAR(255)    NULL,
  source       VARCHAR(100)    NOT NULL DEFAULT 'Direct',
  utm_campaign VARCHAR(100)    NULL,
  language     VARCHAR(16)     NULL,
  screen       VARCHAR(16)     NULL,
  user_id      INT UNSIGNED    NULL,
  PRIMARY KEY (id),
  KEY ix_visits_at (at),
  KEY ix_visits_visitor (visitor_id),
  KEY ix_visits_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
