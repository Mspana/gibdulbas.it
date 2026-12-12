CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cohort TEXT NOT NULL,
  name TEXT NOT NULL,
  worth INTEGER NOT NULL,
  picks TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (cohort, name, picks)
);
CREATE INDEX IF NOT EXISTS scores_rank ON scores (cohort, worth DESC, id);
