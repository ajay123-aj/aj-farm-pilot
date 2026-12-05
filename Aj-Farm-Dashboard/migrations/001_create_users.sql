-- Dashboard login users.
--   role = 'master' : exactly one row, created and kept in sync from .env.local
--                     (MASTER_ADMIN_USERNAME / _PASSWORD / _MOBILE) by `npm run migrate`.
--                     Only the master admin can add, edit, disable or delete users.
--   role = 'admin'  : created by the master admin on the Users page; can use the whole farm dashboard.
-- session_version is stored in the login cookie; bumping it (password change, disable) logs that user out.

CREATE TABLE IF NOT EXISTS users (
  id              INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  username        VARCHAR(50)      NOT NULL,
  full_name       VARCHAR(100)     NOT NULL DEFAULT '',
  mobile          VARCHAR(16)      NOT NULL,
  password_hash   VARCHAR(255)     NOT NULL,
  role            ENUM('master', 'admin') NOT NULL DEFAULT 'admin',
  is_active       TINYINT(1)       NOT NULL DEFAULT 1,
  session_version INT UNSIGNED     NOT NULL DEFAULT 1,
  last_login_at   DATETIME         NULL,
  created_at      DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_mobile (mobile),
  KEY ix_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
