ALTER TABLE "escort_changes" ADD COLUMN "holiday" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "holiday_care" ADD COLUMN "bring_time" text;--> statement-breakpoint
ALTER TABLE "holiday_care" ADD COLUMN "pick_time" text;--> statement-breakpoint
ALTER TABLE "pack_items" ADD COLUMN "prep" text;