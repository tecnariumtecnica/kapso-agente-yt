-- Initial schema for conversational memory.
-- One row per WhatsApp message; users are identified by phone number.

CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX idx_messages_phone_time ON messages(phone, created_at DESC);

CREATE TABLE users (
  phone TEXT PRIMARY KEY,
  name TEXT,
  first_seen INTEGER NOT NULL DEFAULT (unixepoch()),
  last_seen INTEGER NOT NULL DEFAULT (unixepoch()),
  total_messages INTEGER NOT NULL DEFAULT 0
);
