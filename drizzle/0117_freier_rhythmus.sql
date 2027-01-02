ALTER TYPE "public"."chore_recurrence" ADD VALUE 'weeks' BEFORE 'interval';--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "every_weeks" integer;