ALTER TABLE "families" ADD COLUMN "greet_style" text DEFAULT 'nice' NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "face_watch" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "tease_ok" boolean DEFAULT true NOT NULL;