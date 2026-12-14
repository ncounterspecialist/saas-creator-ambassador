-- Brand Invite Demo. The worker is the only database client.
-- Anonymous visitors insert applications through the worker.
-- Admin reads and writes happen only after a server-side role check.

CREATE TABLE IF NOT EXISTS user_roles (
  email TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS affiliate_applications (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  country TEXT NOT NULL,
  instagram_handle TEXT NOT NULL,
  instagram_followers INTEGER NOT NULL,
  tiktok_handle TEXT NOT NULL,
  youtube_channel TEXT NOT NULL,
  website TEXT NOT NULL,
  content_category TEXT NOT NULL,
  status TEXT NOT NULL,
  admin_notes TEXT NOT NULL,
  reviewed_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS application_audit_log (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  admin_email TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vyral_app_credentials (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  client_id TEXT NOT NULL,
  client_secret TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vyral_installs (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  access_token TEXT NOT NULL,
  org_id TEXT NOT NULL,
  org_name TEXT NOT NULL,
  install_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  token_expires_at TEXT NOT NULL,
  connected_at TEXT NOT NULL,
  active INTEGER NOT NULL,
  webhook_id TEXT NOT NULL,
  webhook_url TEXT NOT NULL,
  signing_secret TEXT NOT NULL,
  webhook_registered_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vyral_oauth_states (
  state TEXT PRIMARY KEY,
  admin_email TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS vyral_partnership_requests (
  id TEXT PRIMARY KEY,
  vyral_request_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  instagram_username TEXT,
  creator_email TEXT,
  vyral_status TEXT,
  raw_payload TEXT NOT NULL,
  received_at TEXT NOT NULL,
  processing_state TEXT NOT NULL,
  application_id TEXT,
  decision_method TEXT NOT NULL,
  decision_path TEXT NOT NULL,
  decision_body TEXT NOT NULL,
  decision_response TEXT NOT NULL,
  decision_http_status INTEGER,
  decision_sent_at TEXT NOT NULL
);
