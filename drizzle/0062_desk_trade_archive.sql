CREATE TABLE IF NOT EXISTS desk_trade_archive (
  trade_id integer PRIMARY KEY REFERENCES trade(id) ON DELETE CASCADE,
  owner_id text NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now()
);
