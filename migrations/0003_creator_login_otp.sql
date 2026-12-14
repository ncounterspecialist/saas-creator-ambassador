-- Email OTP for approved creators signing into the brand creator portal.

CREATE TABLE IF NOT EXISTS creator_login_otps (
  email TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
