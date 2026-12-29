ALTER TABLE "letter_scans" ADD COLUMN "sensitive" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "letter_scans" ADD COLUMN "source" text DEFAULT 'letter' NOT NULL;