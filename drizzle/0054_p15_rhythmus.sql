ALTER TYPE "public"."chore_recurrence" ADD VALUE 'interval';--> statement-breakpoint
ALTER TYPE "public"."chore_recurrence" ADD VALUE 'monthly';--> statement-breakpoint
ALTER TYPE "public"."chore_recurrence" ADD VALUE 'yearly';--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "every_days" integer;--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "anchor" text;--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "months" integer[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "until" text;--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "skip_rain" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "project" text;