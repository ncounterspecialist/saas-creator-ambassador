-- Magic-link tokens for approved creators signing into the brand creator portal.

CREATE TABLE IF NOT EXISTS creator_login_tokens (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS creator_login_tokens_email_idx ON creator_login_tokens (email);
