ALTER TABLE "families" ADD COLUMN "voice_stt" text DEFAULT 'server' NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "voice_tts" text DEFAULT 'server' NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "voice_eleven_key" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "voice_eleven_voice" text;