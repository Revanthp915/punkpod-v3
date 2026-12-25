ALTER TABLE tasks ADD COLUMN position INTEGER;

UPDATE tasks SET position = (
  SELECT COUNT(*)
  FROM tasks AS earlier
  WHERE earlier.user_id = tasks.user_id
    AND earlier.period = tasks.period
    AND (
      earlier.created_at < tasks.created_at
      OR (earlier.created_at = tasks.created_at AND earlier.id < tasks.id)
    )
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_period_position
  ON tasks(user_id, period, position);
