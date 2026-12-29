ALTER TABLE "chore_completions" ADD COLUMN "status" text DEFAULT 'ok' NOT NULL;--> statement-breakpoint
ALTER TABLE "chore_completions" ADD COLUMN "full_points" integer;--> statement-breakpoint
ALTER TABLE "chore_completions" ADD COLUMN "review_note" text;--> statement-breakpoint
ALTER TABLE "chore_completions" ADD COLUMN "reviewed_by" uuid;--> statement-breakpoint
ALTER TABLE "chore_completions" ADD COLUMN "photo" "bytea";--> statement-breakpoint
ALTER TABLE "chore_completions" ADD COLUMN "photo_mime" text;--> statement-breakpoint
ALTER TABLE "chore_completions" ADD COLUMN "photo_before" "bytea";--> statement-breakpoint
ALTER TABLE "chore_completions" ADD COLUMN "photo_before_mime" text;--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "proof" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "spot_check" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "points_private" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "points_factor" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "week_goal" integer;--> statement-breakpoint
ALTER TABLE "rewards" ADD COLUMN "per_day" integer;--> statement-breakpoint
ALTER TABLE "rewards" ADD COLUMN "per_week" integer;--> statement-breakpoint
ALTER TABLE "rewards" ADD COLUMN "from_time" text;--> statement-breakpoint
ALTER TABLE "rewards" ADD COLUMN "to_time" text;--> statement-breakpoint
ALTER TABLE "rewards" ADD COLUMN "bed_lock" integer;--> statement-breakpoint
ALTER TABLE "chore_completions" ADD CONSTRAINT "chore_completions_reviewed_by_members_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;