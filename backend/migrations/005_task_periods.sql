ALTER TABLE tasks ADD COLUMN period TEXT NOT NULL DEFAULT 'today'
  CHECK(period IN ('today', 'week', 'month'));

CREATE INDEX IF NOT EXISTS idx_tasks_user_period
  ON tasks(user_id, period, completed, due_date, created_at);
