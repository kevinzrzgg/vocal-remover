-- Shipsite measurement contract: one row per recorded step.
-- id is a unique text id; occurred_at is ISO-8601 time; props is JSON text.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL
);
