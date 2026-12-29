CREATE TABLE "school_work" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"due_on" text NOT NULL,
	"plan" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"drill_set_id" uuid,
	"done_at" timestamp with time zone,
	"reminded_on" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "school_work" ADD CONSTRAINT "school_work_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_work" ADD CONSTRAINT "school_work_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_work" ADD CONSTRAINT "school_work_drill_set_id_drill_sets_id_fk" FOREIGN KEY ("drill_set_id") REFERENCES "public"."drill_sets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_work" ADD CONSTRAINT "school_work_created_by_members_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "school_work_member_idx" ON "school_work" USING btree ("member_id","due_on");