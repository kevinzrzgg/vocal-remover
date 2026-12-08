-- Vocal Remover: the Worker's own tables (sessions, orders, contact messages).
-- No audio, no file name is ever stored here.
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT,
  name TEXT,
  google_sub TEXT UNIQUE,
  customer_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  customer_id TEXT,
  email TEXT,
  tier_id TEXT NOT NULL,
  period TEXT NOT NULL,
  amount_usd REAL,
  status TEXT NOT NULL,
  provider_ref TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  tier_id TEXT NOT NULL,
  period TEXT NOT NULL,
  status TEXT NOT NULL,
  provider_ref TEXT,
  current_period_end INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT NOT NULL,
  subject TEXT,
  message TEXT NOT NULL,
  page TEXT,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE INDEX IF NOT EXISTS idx_contact_created ON shipsite_contact_messages (created_at);
