ALTER TABLE "families" ADD COLUMN "voice_follow_up" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "voice_ai_key" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "voice_ai_model" text DEFAULT 'claude-opus-5-6' NOT NULL;