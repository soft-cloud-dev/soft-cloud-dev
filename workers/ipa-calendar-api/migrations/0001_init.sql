-- SoftCloud FreeIPA BFF & Calendar Sync D1 schema

CREATE TABLE IF NOT EXISTS sessions (
  session_hash TEXT PRIMARY KEY,
  csrf_token   TEXT NOT NULL,
  uid          TEXT NOT NULL,
  principal    TEXT NOT NULL,
  display_name TEXT NOT NULL,
  email        TEXT NOT NULL,
  groups_json  TEXT NOT NULL DEFAULT '[]',
  timezone     TEXT NOT NULL DEFAULT 'UTC',
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_expires_at
  ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS login_rate_limits (
  bucket_key   TEXT PRIMARY KEY,
  attempts     INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS calendar_meta (
  principal    TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  timezone     TEXT NOT NULL DEFAULT 'UTC',
  current_rev  INTEGER NOT NULL DEFAULT 0,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS calendar_events (
  principal    TEXT    NOT NULL,
  event_id     TEXT    NOT NULL,
  uid          TEXT    NOT NULL,
  title        TEXT    NOT NULL,
  description  TEXT    NOT NULL DEFAULT '',
  location     TEXT    NOT NULL DEFAULT '',
  all_day      INTEGER NOT NULL DEFAULT 0,
  start_iso    TEXT    NOT NULL,
  end_iso      TEXT    NOT NULL,
  time_zone    TEXT    NOT NULL DEFAULT 'UTC',
  category     TEXT    NOT NULL DEFAULT 'work',
  version      INTEGER NOT NULL DEFAULT 1,
  rev          INTEGER NOT NULL,
  deleted      INTEGER NOT NULL DEFAULT 0,
  updated_at   TEXT    NOT NULL,
  PRIMARY KEY (principal, event_id)
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_rev
  ON calendar_events (principal, rev);
