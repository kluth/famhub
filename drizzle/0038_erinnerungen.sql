CREATE TABLE "year_reviews" (
	"family_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"stats" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "year_reviews_family_id_year_pk" PRIMARY KEY("family_id","year")
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "photo_keep_months" integer;--> statement-breakpoint
ALTER TABLE "photos" ADD COLUMN "people" uuid[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" ADD COLUMN "veto" uuid[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" ADD COLUMN "keep" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "year_reviews" ADD CONSTRAINT "year_reviews_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;