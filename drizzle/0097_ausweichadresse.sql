ALTER TABLE "devices" ADD COLUMN "alt_token_hash" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "handoff_hash" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "handoff_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "local_url" text;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_alt_token_hash_unique" UNIQUE("alt_token_hash");--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_handoff_hash_unique" UNIQUE("handoff_hash");