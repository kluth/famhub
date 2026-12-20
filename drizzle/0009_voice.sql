ALTER TABLE "families" ADD COLUMN "voice_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "voice_wake_word" text DEFAULT 'hallo tablet' NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "voice_by_name" boolean DEFAULT false NOT NULL;