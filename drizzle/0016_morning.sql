CREATE TABLE "morning_plans" (
	"member_id" uuid PRIMARY KEY NOT NULL,
	"family_id" uuid NOT NULL,
	"leave_times" text[] DEFAULT '{"","","","","","",""}' NOT NULL,
	"travel_minutes" integer DEFAULT 15 NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "morning_progress" (
	"member_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"day" text NOT NULL,
	"steps" text[] DEFAULT '{}' NOT NULL,
	"packed" text[] DEFAULT '{}' NOT NULL,
	CONSTRAINT "morning_progress_member_id_day_pk" PRIMARY KEY("member_id","day")
);
--> statement-breakpoint
CREATE TABLE "pack_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"member_id" uuid,
	"weekdays" integer[] DEFAULT '{}' NOT NULL,
	"keyword" text,
	"item" text NOT NULL,
	"icon" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "morning_lead_minutes" integer DEFAULT 90 NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "morning_weather" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "morning_announce" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "morning_plans" ADD CONSTRAINT "morning_plans_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "morning_plans" ADD CONSTRAINT "morning_plans_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "morning_progress" ADD CONSTRAINT "morning_progress_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "morning_progress" ADD CONSTRAINT "morning_progress_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_rules" ADD CONSTRAINT "pack_rules_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_rules" ADD CONSTRAINT "pack_rules_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pack_rules_family_idx" ON "pack_rules" USING btree ("family_id");