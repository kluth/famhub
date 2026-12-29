ALTER TABLE "escort_plan" ALTER COLUMN "escort_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "escort_changes" ADD COLUMN "driver" text;--> statement-breakpoint
ALTER TABLE "escort_changes" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "escort_plan" ADD COLUMN "driver" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "escort_drivers" text[] DEFAULT '{}'::text[] NOT NULL;