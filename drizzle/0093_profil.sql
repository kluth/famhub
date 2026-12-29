ALTER TABLE "members" ADD COLUMN "text_scale" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "slow_speech" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "loud_speech" boolean DEFAULT false NOT NULL;