-- Per-IP request counts, one row per (route group, ip, time bucket).
-- Used when the Worker has no RATE_LIMIT KV namespace bound.
CREATE TABLE IF NOT EXISTS rate_hits (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
