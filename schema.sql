-- Apis D1 schema (the API also creates these tables on first use).
CREATE TABLE IF NOT EXISTS applications (id TEXT PRIMARY KEY, submitted TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', data TEXT NOT NULL, slip_key TEXT, slip_name TEXT, ip TEXT);
CREATE TABLE IF NOT EXISTS permissions (id TEXT PRIMARY KEY, submitted TEXT NOT NULL, data TEXT NOT NULL, pdf_key TEXT);
CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, submitted TEXT NOT NULL, data TEXT NOT NULL);
-- Everything typed into Apis (roster, roll, cards, settings), as one document with a version number.
CREATE TABLE IF NOT EXISTS store (k TEXT PRIMARY KEY, v INTEGER NOT NULL, data TEXT NOT NULL, by TEXT, at TEXT);
-- Public form limit: hashed addresses, kept for an hour.
CREATE TABLE IF NOT EXISTS sent (who TEXT NOT NULL, at INTEGER NOT NULL);
