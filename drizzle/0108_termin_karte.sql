CREATE TABLE "place_geocodes" (
	"family_id" uuid NOT NULL,
	"query" text NOT NULL,
	"found" boolean NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"label" text,
	"manual" boolean DEFAULT false NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "place_geocodes_family_id_query_pk" PRIMARY KEY("family_id","query")
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "maps_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "place_geocodes" ADD CONSTRAINT "place_geocodes_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;