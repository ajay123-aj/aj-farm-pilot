-- "Contact us" form on the public main page. Only the super admin sees these (Leads page).
--   name, mobile, email : required on the form; message is optional.
--   visitor_id / source : the main-page visitor cookie and where they first came from.
--   status              : new -> contacted -> closed (set by the super admin).
CREATE TABLE IF NOT EXISTS contact_requests (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  at          DATETIME        NOT NULL,
  full_name   VARCHAR(100)    NOT NULL,
  mobile      VARCHAR(20)     NOT NULL,
  email       VARCHAR(190)    NOT NULL,
  message     VARCHAR(2000)   NULL,
  visitor_id  VARCHAR(40)     NULL,
  ip          VARCHAR(45)     NULL,
  source      VARCHAR(100)    NOT NULL DEFAULT 'Direct',
  user_agent  VARCHAR(400)    NULL,
  status      ENUM('new', 'contacted', 'closed') NOT NULL DEFAULT 'new',
  updated_at  DATETIME        NULL,
  PRIMARY KEY (id),
  KEY ix_contact_at (at),
  KEY ix_contact_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
