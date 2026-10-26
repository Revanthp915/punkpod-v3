-- Activity is deliberately additive.  The first five migrations are used by
-- older local databases, so every column added here is nullable until the
-- existing rows have been backfilled below.  Existing rows are never turned
-- into activity events: events are evidence of a new, server-observed action.

ALTER TABLE tasks ADD COLUMN date_bucket TEXT;
ALTER TABLE tasks ADD COLUMN completed_at TEXT;
ALTER TABLE tasks ADD COLUMN client_event_id TEXT;

UPDATE tasks
SET date_bucket = substr(
  CASE WHEN due_date IS NOT NULL AND trim(due_date) <> '' THEN due_date ELSE created_at END,
  1,
  10
)
WHERE date_bucket IS NULL OR trim(date_bucket) = '';

ALTER TABLE focus_sessions ADD COLUMN active_seconds INTEGER;
ALTER TABLE focus_sessions ADD COLUMN planned_seconds INTEGER;
ALTER TABLE focus_sessions ADD COLUMN status TEXT;
ALTER TABLE focus_sessions ADD COLUMN mode TEXT;
ALTER TABLE focus_sessions ADD COLUMN task_id TEXT;
ALTER TABLE focus_sessions ADD COLUMN client_event_id TEXT;

-- Legacy records retain their recorded minute value, while exposing a
-- truthful second-based representation for the canonical API.  They do not
-- get activity_events or achievement awards as part of this migration.
UPDATE focus_sessions
SET active_seconds = CASE WHEN active_seconds IS NULL THEN minutes * 60 ELSE active_seconds END,
    planned_seconds = CASE WHEN planned_seconds IS NULL THEN minutes * 60 ELSE planned_seconds END,
    status = CASE WHEN status IS NULL THEN 'completed' ELSE status END,
    mode = CASE WHEN mode IS NULL THEN 'standard' ELSE mode END
WHERE active_seconds IS NULL
   OR planned_seconds IS NULL
   OR status IS NULL
   OR mode IS NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_user_date_bucket
  ON tasks(user_id, date_bucket, completed, completed_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_user_client_event
  ON tasks(user_id, client_event_id)
  WHERE client_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sessions_user_started_activity
  ON focus_sessions(user_id, started_at, kind, status);
CREATE INDEX IF NOT EXISTS idx_sessions_user_task
  ON focus_sessions(user_id, task_id, started_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_user_client_event
  ON focus_sessions(user_id, client_event_id)
  WHERE client_event_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, event_type, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_activity_events_user_time
  ON activity_events(user_id, occurred_at, event_type);

CREATE TABLE IF NOT EXISTS achievement_awards (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  award_key TEXT NOT NULL,
  source_event_id TEXT,
  metadata TEXT,
  awarded_at TEXT NOT NULL,
  UNIQUE(user_id, award_key)
);

CREATE INDEX IF NOT EXISTS idx_achievement_awards_user_time
  ON achievement_awards(user_id, awarded_at);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  timer_settings TEXT NOT NULL,
  daily_goal_seconds INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

-- Short aliases make the storage contract discoverable to tools that refer to
-- the logical names (events, awards and preferences), while application code
-- uses the explicit names above.
CREATE VIEW IF NOT EXISTS events AS
  SELECT id,user_id,event_type,entity_id,occurred_at,created_at FROM activity_events;
CREATE VIEW IF NOT EXISTS awards AS
  SELECT id,user_id,award_key,source_event_id,metadata,awarded_at FROM achievement_awards;
CREATE VIEW IF NOT EXISTS preferences AS
  SELECT user_id,version,timer_settings,daily_goal_seconds,updated_at FROM user_preferences;
