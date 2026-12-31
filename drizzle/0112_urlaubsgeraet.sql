ALTER TABLE "device_pairings" ADD COLUMN "device_kind" text;--> statement-breakpoint
ALTER TABLE "device_pairings" ADD COLUMN "device_last_day" text;--> statement-breakpoint
ALTER TABLE "device_pairings" ADD COLUMN "device_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "last_day" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "expires_at" timestamp with time zone;