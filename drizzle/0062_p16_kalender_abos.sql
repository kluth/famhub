ALTER TABLE "calendars" ADD COLUMN "ics_url" text;--> statement-breakpoint
ALTER TABLE "calendars" ADD COLUMN "ics_mode" text DEFAULT 'full' NOT NULL;--> statement-breakpoint
ALTER TABLE "calendars" ADD COLUMN "ics_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "calendars" ADD COLUMN "ics_error" text;