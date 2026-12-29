ALTER TABLE "members" ADD COLUMN "hard_day_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "recognition_paused" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "alone_home" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "hide_points" boolean DEFAULT false NOT NULL;