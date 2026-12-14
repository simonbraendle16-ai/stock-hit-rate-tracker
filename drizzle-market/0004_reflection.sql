-- Apply separately to the personal daily store before enabling JOURNAL_REFLECTION.
CREATE TABLE IF NOT EXISTS journal_mood_day (
  user_id text NOT NULL,
  local_day date NOT NULL,
  states text[] NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  PRIMARY KEY (user_id, local_day)
);
