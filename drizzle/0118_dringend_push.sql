ALTER TABLE "chores" ADD COLUMN "urgent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "note_push_at" text DEFAULT '06:30';--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "urgent_again_at" text DEFAULT '16:00';