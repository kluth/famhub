CREATE TABLE "deadlines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"title" text NOT NULL,
	"icon" text NOT NULL,
	"due" text NOT NULL,
	"member_id" uuid,
	"note" text,
	"lead_days" integer[] DEFAULT '{30,7,1}' NOT NULL,
	"repeat_months" integer,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "escort_changes" (
	"member_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"day" text NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"escort_id" uuid,
	"changed_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "escort_changes_member_id_day_kind_pk" PRIMARY KEY("member_id","day","kind")
);
--> statement-breakpoint
CREATE TABLE "escort_plan" (
	"member_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"weekday" integer NOT NULL,
	"kind" text NOT NULL,
	"escort_id" uuid NOT NULL,
	"time" text DEFAULT '' NOT NULL,
	CONSTRAINT "escort_plan_member_id_weekday_kind_pk" PRIMARY KEY("member_id","weekday","kind")
);
--> statement-breakpoint
CREATE TABLE "letter_scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"created_by" uuid,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"proposals" jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pack_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"member_id" uuid,
	"day" text NOT NULL,
	"item" text NOT NULL,
	"icon" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "school_holidays" (
	"state" text NOT NULL,
	"name" text NOT NULL,
	"start" text NOT NULL,
	"end" text NOT NULL,
	CONSTRAINT "school_holidays_state_start_name_pk" PRIMARY KEY("state","start","name")
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "state" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "notify_orga" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "morning_plans" ADD COLUMN "holiday_free" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "deadlines" ADD CONSTRAINT "deadlines_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deadlines" ADD CONSTRAINT "deadlines_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "escort_changes" ADD CONSTRAINT "escort_changes_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "escort_changes" ADD CONSTRAINT "escort_changes_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "escort_changes" ADD CONSTRAINT "escort_changes_escort_id_members_id_fk" FOREIGN KEY ("escort_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "escort_changes" ADD CONSTRAINT "escort_changes_changed_by_members_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "escort_plan" ADD CONSTRAINT "escort_plan_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "escort_plan" ADD CONSTRAINT "escort_plan_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "escort_plan" ADD CONSTRAINT "escort_plan_escort_id_members_id_fk" FOREIGN KEY ("escort_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letter_scans" ADD CONSTRAINT "letter_scans_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letter_scans" ADD CONSTRAINT "letter_scans_created_by_members_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_items" ADD CONSTRAINT "pack_items_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_items" ADD CONSTRAINT "pack_items_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deadlines_family_idx" ON "deadlines" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "escort_changes_family_idx" ON "escort_changes" USING btree ("family_id","day");--> statement-breakpoint
CREATE INDEX "letter_scans_family_idx" ON "letter_scans" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "pack_items_family_idx" ON "pack_items" USING btree ("family_id","day");