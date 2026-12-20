CREATE TABLE IF NOT EXISTS public.watchlist_layout (
  "userId" text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
  titles text[] NOT NULL DEFAULT '{}',
  revision integer NOT NULL DEFAULT 0
);
