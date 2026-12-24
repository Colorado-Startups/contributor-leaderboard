-- D1 schema for Colorado Contributor Leaderboard World Impact Karma ratings.
-- Zero raw email addresses or PII stored; rater_hash holds a one-way salted digest.
-- No proof_vault_submissions table is required because contributor line counts
-- sync directly from public Colorado-Startups GitHub repositories with zero manual proof uploads.

CREATE TABLE IF NOT EXISTS verified_ratings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  edition TEXT NOT NULL,
  target_id TEXT NOT NULL,
  rater_hash TEXT NOT NULL,
  scores_json TEXT NOT NULL,
  weighted_score REAL NOT NULL CHECK (weighted_score >= 1.0 AND weighted_score <= 5.0),
  note TEXT,
  UNIQUE (edition, target_id, rater_hash)
);

CREATE INDEX IF NOT EXISTS idx_contributor_ratings_target
  ON verified_ratings (target_id, updated_at DESC);
