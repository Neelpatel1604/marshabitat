-- Bases that people saved online. cloudflare/bases.js makes the same table by itself the first time it is needed.
CREATE TABLE IF NOT EXISTS bases (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, name TEXT NOT NULL, plan TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
