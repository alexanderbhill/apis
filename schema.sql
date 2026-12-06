-- Apis D1 schema (the API also creates this table on first use).
CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  submitted TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  data TEXT NOT NULL,
  slip_key TEXT,
  slip_name TEXT,
  ip TEXT
);
