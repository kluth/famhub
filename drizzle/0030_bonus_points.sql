ALTER TYPE "public"."ledger_kind" ADD VALUE 'bonus';--> statement-breakpoint
CREATE TABLE "bonus_credits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"key" text NOT NULL,
	"day" text NOT NULL,
	"member_id" uuid NOT NULL,
	"points" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "evening_plans" ADD COLUMN "points" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "escort_points" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "bonus_credits" ADD CONSTRAINT "bonus_credits_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bonus_credits" ADD CONSTRAINT "bonus_credits_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bonus_credits_uq" ON "bonus_credits" USING btree ("family_id","key","day");--> statement-breakpoint
CREATE INDEX "bonus_credits_family_idx" ON "bonus_credits" USING btree ("family_id","created_at");