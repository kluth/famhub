CREATE TABLE "parcels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"carrier" text NOT NULL,
	"number" text NOT NULL,
	"label" text,
	"member_id" uuid,
	"added_by_member_id" uuid,
	"status" text DEFAULT 'unknown' NOT NULL,
	"status_text" text,
	"location" text,
	"expected_from" timestamp with time zone,
	"expected_to" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"checked_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "school_lessons" (
	"member_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"day" text NOT NULL,
	"key" text NOT NULL,
	"start" text NOT NULL,
	"end" text NOT NULL,
	"period" integer,
	"subject" text NOT NULL,
	"subject_long" text,
	"room" text,
	"teacher" text,
	"status" text NOT NULL,
	"note" text,
	CONSTRAINT "school_lessons_member_id_day_key_pk" PRIMARY KEY("member_id","day","key")
);
--> statement-breakpoint
CREATE TABLE "transit_stops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"stop_id" text NOT NULL,
	"name" text NOT NULL,
	"label" text,
	"walk_minutes" integer DEFAULT 5 NOT NULL,
	"lines" text[] DEFAULT '{}' NOT NULL,
	"direction" text,
	"member_ids" uuid[] DEFAULT '{}' NOT NULL,
	"show_from" text DEFAULT '06:30' NOT NULL,
	"show_until" text DEFAULT '08:30' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "untis_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"server" text NOT NULL,
	"school" text NOT NULL,
	"school_name" text NOT NULL,
	"username" text NOT NULL,
	"password" text NOT NULL,
	"people" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_error" text,
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "untis_links" (
	"member_id" uuid PRIMARY KEY NOT NULL,
	"family_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"element_type" integer NOT NULL,
	"element_id" integer NOT NULL,
	"element_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "dhl_api_key" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "notify_travel" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_added_by_member_id_members_id_fk" FOREIGN KEY ("added_by_member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_lessons" ADD CONSTRAINT "school_lessons_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_lessons" ADD CONSTRAINT "school_lessons_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transit_stops" ADD CONSTRAINT "transit_stops_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "untis_accounts" ADD CONSTRAINT "untis_accounts_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "untis_links" ADD CONSTRAINT "untis_links_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "untis_links" ADD CONSTRAINT "untis_links_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "untis_links" ADD CONSTRAINT "untis_links_account_id_untis_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."untis_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "parcels_family_number_idx" ON "parcels" USING btree ("family_id","carrier","number");--> statement-breakpoint
CREATE INDEX "school_lessons_family_day_idx" ON "school_lessons" USING btree ("family_id","day");--> statement-breakpoint
CREATE INDEX "transit_stops_family_idx" ON "transit_stops" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "untis_accounts_family_idx" ON "untis_accounts" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "untis_links_account_idx" ON "untis_links" USING btree ("account_id");