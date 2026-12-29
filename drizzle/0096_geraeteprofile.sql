ALTER TABLE "device_pairings" ADD COLUMN "replaces_device_id" uuid;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "profile" jsonb;