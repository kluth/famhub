CREATE TABLE "time_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"day" text NOT NULL,
	"which" text NOT NULL,
	"time" text NOT NULL,
	"requested_by" uuid,
	"approved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "evening_plans" ADD COLUMN "holiday_wake" text;--> statement-breakpoint
ALTER TABLE "evening_plans" ADD COLUMN "holiday_bedtime" text;--> statement-breakpoint
ALTER TABLE "evening_plans" ADD COLUMN "ease_days" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "holiday_night_end" integer;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "school_start_list" text[] DEFAULT '{"🎒 Ranzen packen","✏️ Federmäppchen auffüllen","📚 Hausaufgaben fertig?","👟 Sportzeug waschen"}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "waste_shift" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "waste_rules" ADD COLUMN "label" text;--> statement-breakpoint
ALTER TABLE "time_exceptions" ADD CONSTRAINT "time_exceptions_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_exceptions" ADD CONSTRAINT "time_exceptions_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_exceptions" ADD CONSTRAINT "time_exceptions_requested_by_members_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_exceptions" ADD CONSTRAINT "time_exceptions_approved_by_members_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "time_exceptions_unique" ON "time_exceptions" USING btree ("member_id","day","which");