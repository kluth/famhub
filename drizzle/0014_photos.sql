CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"added_by" uuid,
	"source" text NOT NULL,
	"source_ref" text,
	"mime" text NOT NULL,
	"width" integer,
	"height" integer,
	"taken_at" timestamp with time zone,
	"data" "bytea" NOT NULL,
	"thumb" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "screensaver_minutes" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "slide_seconds" integer DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "night_start" integer DEFAULT 22 NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "night_end" integer DEFAULT 6 NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_added_by_members_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "photos_family_idx" ON "photos" USING btree ("family_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "photos_source_ref_idx" ON "photos" USING btree ("family_id","source_ref");