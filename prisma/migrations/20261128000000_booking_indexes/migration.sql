CREATE INDEX IF NOT EXISTS "bookings_court_id_starts_at_ends_at_status_idx"
ON "bookings"("court_id", "starts_at", "ends_at", "status");

CREATE INDEX IF NOT EXISTS "bookings_user_id_starts_at_ends_at_status_idx"
ON "bookings"("user_id", "starts_at", "ends_at", "status");
