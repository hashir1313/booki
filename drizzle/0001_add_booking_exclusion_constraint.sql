CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_end_after_start" CHECK ("end_time" > "start_time");
--> statement-breakpoint
ALTER TABLE "blocked_slots"
  ADD CONSTRAINT "blocked_slots_end_after_start" CHECK ("end_time" > "start_time");
--> statement-breakpoint
ALTER TABLE "bookings"
  ADD CONSTRAINT "no_overlapping_active_bookings"
  EXCLUDE USING gist (
    "console_id" WITH =,
    tstzrange("start_time", "end_time", '[)') WITH &&
  )
  WHERE ("status" IN ('booked', 'playing', 'completed'));
