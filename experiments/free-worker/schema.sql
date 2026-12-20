CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  record TEXT NOT NULL,
  last_request TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT NOT NULL,
  request TEXT NOT NULL,
  receipt TEXT NOT NULL,
  PRIMARY KEY(id, request)
);
