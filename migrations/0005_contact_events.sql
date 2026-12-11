-- Align contact and measurement tables with the inbox and analytics contract.
-- Existing tables keep their rows; new columns are added only when missing.

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);

-- sid is required by the measurement kit. Ignore the error when the column already exists.
ALTER TABLE shipsite_events ADD COLUMN sid TEXT;
