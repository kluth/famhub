CREATE TABLE "event_skips" (
	"event_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_skips_event_id_member_id_pk" PRIMARY KEY("event_id","member_id")
);
--> statement-breakpoint
ALTER TABLE "absences" ADD COLUMN "caregiver_id" uuid;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "stand_in_bonus" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "sick_day_limit" integer DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "health_contacts" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "health_contacts" ADD COLUMN "member_id" uuid;--> statement-breakpoint
ALTER TABLE "event_skips" ADD CONSTRAINT "event_skips_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_skips" ADD CONSTRAINT "event_skips_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_skips" ADD CONSTRAINT "event_skips_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_skips" ADD CONSTRAINT "event_skips_created_by_members_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_skips_family_idx" ON "event_skips" USING btree ("family_id");--> statement-breakpoint
ALTER TABLE "absences" ADD CONSTRAINT "absences_caregiver_id_members_id_fk" FOREIGN KEY ("caregiver_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_contacts" ADD CONSTRAINT "health_contacts_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;