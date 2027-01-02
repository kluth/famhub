CREATE TABLE "acquisition_models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"part_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"name" text NOT NULL,
	"url" text,
	"price_cents" integer,
	"price_source" text,
	"shop" text,
	"checked_at" timestamp with time zone,
	"check_error" text,
	"lowest_cents" integer,
	"lowest_on" text,
	"alert_below_cents" integer,
	"history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"offers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"chosen" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "acquisition_parts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"acquisition_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"name" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"offers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "acquisitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"name" text NOT NULL,
	"purpose" text,
	"status" text DEFAULT 'planning' NOT NULL,
	"bought_on" text,
	"bought_cents" integer,
	"running_monthly_cents" integer DEFAULT 0 NOT NULL,
	"savings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"purposes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ai_note" text,
	"ai_at" timestamp with time zone,
	"searching_at" timestamp with time zone,
	"searched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "research_cents" integer;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "research_note" text;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "research_url" text;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "researched_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "acquisition_models" ADD CONSTRAINT "acquisition_models_part_id_acquisition_parts_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."acquisition_parts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acquisition_models" ADD CONSTRAINT "acquisition_models_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acquisition_parts" ADD CONSTRAINT "acquisition_parts_acquisition_id_acquisitions_id_fk" FOREIGN KEY ("acquisition_id") REFERENCES "public"."acquisitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acquisition_parts" ADD CONSTRAINT "acquisition_parts_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acquisitions" ADD CONSTRAINT "acquisitions_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "acquisition_models_part_idx" ON "acquisition_models" USING btree ("part_id");--> statement-breakpoint
CREATE INDEX "acquisition_parts_acq_idx" ON "acquisition_parts" USING btree ("acquisition_id");--> statement-breakpoint
CREATE INDEX "acquisitions_family_idx" ON "acquisitions" USING btree ("family_id");