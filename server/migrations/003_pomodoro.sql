ALTER TABLE tasks
  ADD COLUMN focus_cycles integer NOT NULL DEFAULT 0 CHECK (focus_cycles >= 0),
  ADD CONSTRAINT tasks_owner_id_unique UNIQUE (user_id, id);

ALTER TABLE users ADD COLUMN timer_revision bigint NOT NULL DEFAULT 0;

CREATE TABLE task_timers (
  user_id uuid NOT NULL,
  task_id uuid NOT NULL,
  mode text NOT NULL CHECK (mode IN ('focus', 'break')),
  state text NOT NULL CHECK (state IN ('running', 'paused', 'finished')),
  remaining_ms integer,
  ends_at timestamptz,
  PRIMARY KEY (user_id, task_id),
  FOREIGN KEY (user_id, task_id) REFERENCES tasks (user_id, id) ON DELETE CASCADE,
  CHECK (
    (state = 'running' AND ends_at IS NOT NULL AND remaining_ms IS NULL)
    OR (state = 'paused' AND ends_at IS NULL AND remaining_ms IS NOT NULL
        AND remaining_ms BETWEEN 1 AND CASE mode WHEN 'focus' THEN 1500000 ELSE 300000 END)
    OR (state = 'finished' AND ends_at IS NULL AND remaining_ms IS NOT NULL AND remaining_ms = 0)
  )
);

CREATE UNIQUE INDEX task_timers_one_running ON task_timers (user_id) WHERE state = 'running';
