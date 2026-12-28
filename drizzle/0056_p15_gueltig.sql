ALTER TABLE "evening_plans" ADD COLUMN "dst_ease" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pack_rules" ADD COLUMN "valid_from" text;--> statement-breakpoint
ALTER TABLE "pack_rules" ADD COLUMN "valid_until" text;--> statement-breakpoint
ALTER TABLE "timetable_entries" ADD COLUMN "valid_from" text;--> statement-breakpoint
ALTER TABLE "timetable_entries" ADD COLUMN "valid_until" text;