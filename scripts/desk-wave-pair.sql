CREATE TABLE IF NOT EXISTS desk_wave_pair (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 host_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
 guest_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
 CHECK(host_id<>guest_id)
);
