CREATE TABLE IF NOT EXISTS public.desk_position_view (
 trade_id integer PRIMARY KEY REFERENCES public.trade(id) ON DELETE CASCADE,
 owner_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
 snapshot jsonb, manual jsonb, revision integer NOT NULL DEFAULT 0
);