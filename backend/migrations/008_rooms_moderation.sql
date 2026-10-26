-- Room moderation additions are deliberately additive.  In particular, the
-- reports table from 002_safety_and_profiles.sql is left in place so existing
-- report statuses and audit history remain readable.
ALTER TABLE reports ADD COLUMN details TEXT;
ALTER TABLE reports ADD COLUMN idempotency_key TEXT;

CREATE INDEX IF NOT EXISTS idx_reports_reporter_created
  ON reports(reporter_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_reporter_idempotency
  ON reports(reporter_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Account suspensions are separate from room_restrictions: a room decision
-- must never turn into an account ban by rebuilding or changing reports.
CREATE TABLE IF NOT EXISTS account_suspensions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK(scope IN ('account','rtc','chat','room')),
  reason TEXT NOT NULL,
  evidence TEXT,
  note TEXT,
  starts_at TEXT NOT NULL,
  expires_at TEXT,
  revoked_at TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_account_suspensions_active
  ON account_suspensions(user_id, scope, starts_at, expires_at, revoked_at);

CREATE TABLE IF NOT EXISTS moderation_appeals (
  id TEXT PRIMARY KEY,
  suspension_id TEXT NOT NULL REFERENCES account_suspensions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK(status IN ('open','approved','denied','dismissed')),
  decision_note TEXT,
  decided_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  decided_at TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_moderation_appeals_open
  ON moderation_appeals(suspension_id, user_id)
  WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_moderation_appeals_status
  ON moderation_appeals(status, created_at);
