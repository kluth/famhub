CREATE TYPE "public"."waste_type" AS ENUM('rest', 'bio', 'paper', 'plastic', 'glass', 'bulky', 'other');--> statement-breakpoint
CREATE TABLE "waste_pickups" (
	"family_id" uuid NOT NULL,
	"date" text NOT NULL,
	"type" "waste_type" NOT NULL,
	"label" text NOT NULL,
	CONSTRAINT "waste_pickups_family_id_date_type_pk" PRIMARY KEY("family_id","date","type")
);
--> statement-breakpoint
CREATE TABLE "waste_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"type" "waste_type" NOT NULL,
	"start_date" text NOT NULL,
	"interval_weeks" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "waste_ical_url" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "waste_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "waste_error" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "notify_waste" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "waste_pickups" ADD CONSTRAINT "waste_pickups_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waste_rules" ADD CONSTRAINT "waste_rules_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "waste_rules_family_idx" ON "waste_rules" USING btree ("family_id");