CREATE TABLE "handover_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"token" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"from_day" text NOT NULL,
	"to_day" text NOT NULL,
	"child_ids" uuid[] DEFAULT '{}' NOT NULL,
	"tasks" text[] DEFAULT '{}' NOT NULL,
	"note" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "handover_links_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "sitter_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"link_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"day" text NOT NULL,
	"task" text NOT NULL,
	"photo" "bytea",
	"photo_mime" text,
	"done_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "handover_links" ADD CONSTRAINT "handover_links_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handover_links" ADD CONSTRAINT "handover_links_created_by_members_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sitter_checks" ADD CONSTRAINT "sitter_checks_link_id_handover_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."handover_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sitter_checks" ADD CONSTRAINT "sitter_checks_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "handover_links_family_idx" ON "handover_links" USING btree ("family_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sitter_checks_uq" ON "sitter_checks" USING btree ("link_id","day","task");