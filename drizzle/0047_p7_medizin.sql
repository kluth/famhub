CREATE TABLE "symptom_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"temperature" integer,
	"text" text,
	"created_by" uuid
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "whisper_at_night" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "medications" ADD COLUMN "min_hours" integer;--> statement-breakpoint
ALTER TABLE "medications" ADD COLUMN "max_per_day" integer;--> statement-breakpoint
ALTER TABLE "symptom_notes" ADD CONSTRAINT "symptom_notes_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "symptom_notes" ADD CONSTRAINT "symptom_notes_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "symptom_notes" ADD CONSTRAINT "symptom_notes_created_by_members_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "symptom_notes_member_idx" ON "symptom_notes" USING btree ("family_id","member_id","at");