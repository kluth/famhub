ALTER TYPE "public"."member_role" ADD VALUE 'guest';--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "active_member_via" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "guest_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "guest_token_hash" text;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_guest_token_hash_unique" UNIQUE("guest_token_hash");