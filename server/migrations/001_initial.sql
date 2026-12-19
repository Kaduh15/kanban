CREATE TABLE users (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (name <> '' AND name = regexp_replace(name, '^[[:space:]]+|[[:space:]]+$', '', 'g')),
  email text NOT NULL UNIQUE CHECK (email <> '' AND email = lower(regexp_replace(email, '^[[:space:]]+|[[:space:]]+$', '', 'g'))),
  password_hash text NOT NULL,
  theme text CHECK (theme IN ('light', 'dark'))
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE tasks (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id),
  title text NOT NULL CHECK (title <> '' AND title = regexp_replace(title, '^[[:space:]]+|[[:space:]]+$', '', 'g')),
  column_key text NOT NULL CHECK (column_key IN ('backlog', 'today', 'doing', 'done')),
  position bigint NOT NULL,
  UNIQUE (user_id, column_key, position)
);

CREATE TABLE operations (
  user_id uuid NOT NULL REFERENCES users (id),
  operation_id uuid NOT NULL,
  request_hash text NOT NULL,
  result jsonb NOT NULL,
  PRIMARY KEY (user_id, operation_id)
);
