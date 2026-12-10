CREATE TABLE IF NOT EXISTS page_events (
  id INTEGER PRIMARY KEY,
  visited_at TEXT NOT NULL,
  path TEXT NOT NULL,
  ip TEXT,
  country TEXT,
  region TEXT
);
CREATE INDEX IF NOT EXISTS page_events_time ON page_events(visited_at);
