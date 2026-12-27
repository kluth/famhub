ALTER TABLE "devices" ADD COLUMN "status" jsonb;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "status_at" timestamp with time zone;