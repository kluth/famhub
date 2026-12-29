CREATE TABLE "occasions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"person" text NOT NULL,
	"title" text NOT NULL,
	"date" text NOT NULL,
	"member_id" uuid,
	"gift" text,
	"budget" integer,
	"rsvp" text DEFAULT 'open' NOT NULL,
	"rsvp_by" text,
	"gift_done" boolean DEFAULT false NOT NULL,
	"gift_deadline_id" uuid,
	"rsvp_deadline_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "occasions" ADD CONSTRAINT "occasions_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "occasions" ADD CONSTRAINT "occasions_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "occasions" ADD CONSTRAINT "occasions_gift_deadline_id_deadlines_id_fk" FOREIGN KEY ("gift_deadline_id") REFERENCES "public"."deadlines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "occasions" ADD CONSTRAINT "occasions_rsvp_deadline_id_deadlines_id_fk" FOREIGN KEY ("rsvp_deadline_id") REFERENCES "public"."deadlines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "occasions_family_idx" ON "occasions" USING btree ("family_id","date");