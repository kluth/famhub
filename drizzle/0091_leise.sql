ALTER TABLE "families" ADD COLUMN "quiet_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "quiet_member_id" uuid;