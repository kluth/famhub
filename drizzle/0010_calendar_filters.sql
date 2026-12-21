CREATE TYPE "public"."calendar_filter_scope" AS ENUM('private', 'kiosk');--> statement-breakpoint
CREATE TABLE "calendar_filters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"pattern" text NOT NULL,
	"scope" "calendar_filter_scope" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "calendar_filters" ADD CONSTRAINT "calendar_filters_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_filters" ADD CONSTRAINT "calendar_filters_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_filters_family_idx" ON "calendar_filters" USING btree ("family_id");