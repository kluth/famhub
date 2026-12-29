CREATE TABLE "sleep_beds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"name" text NOT NULL,
	"places" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sleep_stays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"guest" text NOT NULL,
	"bed_id" uuid,
	"arrive" text NOT NULL,
	"depart" text NOT NULL,
	"deadline_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sleep_beds" ADD CONSTRAINT "sleep_beds_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sleep_stays" ADD CONSTRAINT "sleep_stays_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sleep_stays" ADD CONSTRAINT "sleep_stays_bed_id_sleep_beds_id_fk" FOREIGN KEY ("bed_id") REFERENCES "public"."sleep_beds"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sleep_stays" ADD CONSTRAINT "sleep_stays_deadline_id_deadlines_id_fk" FOREIGN KEY ("deadline_id") REFERENCES "public"."deadlines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sleep_beds_family_idx" ON "sleep_beds" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "sleep_stays_family_idx" ON "sleep_stays" USING btree ("family_id","arrive");