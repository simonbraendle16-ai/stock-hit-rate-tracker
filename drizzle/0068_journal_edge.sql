CREATE TABLE journal_edge (
 owner text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
 key text NOT NULL,
 trade_id integer REFERENCES trade(id) ON DELETE CASCADE,
 revision integer NOT NULL DEFAULT 1,
 checked timestamptz,
 body jsonb NOT NULL,
 PRIMARY KEY(owner,key),
 UNIQUE(owner,trade_id)
);