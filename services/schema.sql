PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS accounts(
 id INTEGER PRIMARY KEY, name TEXT UNIQUE, secret TEXT, role TEXT NOT NULL DEFAULT 'trader',
 initial INTEGER NOT NULL, cash INTEGER NOT NULL CHECK(cash>=0), realized INTEGER NOT NULL DEFAULT 0,
 halted INTEGER NOT NULL DEFAULT 0, limits TEXT NOT NULL DEFAULT '{}',
 day INTEGER DEFAULT 0, opening INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(
 token TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS private_devices(
 digest TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS positions(
 account INTEGER REFERENCES accounts, symbol TEXT, qty INTEGER CHECK(qty>0),
 cost INTEGER CHECK(cost>0), PRIMARY KEY(account,symbol));
CREATE TABLE IF NOT EXISTS orders(
 account INTEGER REFERENCES accounts, id TEXT, ts INTEGER, symbol TEXT, side TEXT,
 qty INTEGER, remaining INTEGER, price INTEGER, policy TEXT, mode TEXT,
 status TEXT, reason TEXT, note TEXT, PRIMARY KEY(account,id));
CREATE INDEX IF NOT EXISTS pending ON orders(status,account);
CREATE TABLE IF NOT EXISTS fills(
 id INTEGER PRIMARY KEY, account INTEGER REFERENCES accounts, ref TEXT, ts INTEGER,
 symbol TEXT, side TEXT, qty INTEGER, price INTEGER, fee INTEGER, pnl INTEGER);
CREATE TABLE IF NOT EXISTS events(
 account INTEGER REFERENCES accounts, seq INTEGER, uuid TEXT UNIQUE, ts INTEGER,
 kind TEXT, correlation TEXT, body TEXT, version INTEGER, digest TEXT,
 PRIMARY KEY(account,seq));
CREATE TABLE IF NOT EXISTS alerts(
 id INTEGER PRIMARY KEY, account INTEGER REFERENCES accounts, symbol TEXT,
 metric TEXT, direction TEXT, threshold REAL, fired INTEGER);
CREATE TABLE IF NOT EXISTS studies(
 id INTEGER PRIMARY KEY, account INTEGER REFERENCES accounts, ts INTEGER,
 config TEXT, result TEXT);
CREATE TABLE IF NOT EXISTS replay_inputs(
 study INTEGER PRIMARY KEY REFERENCES studies, bars BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS marks(
 account INTEGER REFERENCES accounts, ts INTEGER, equity INTEGER, PRIMARY KEY(account,ts));
