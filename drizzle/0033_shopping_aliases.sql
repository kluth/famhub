CREATE TABLE "shopping_aliases" (
	"family_id" uuid NOT NULL,
	"key" text NOT NULL,
	"terms" text[] NOT NULL,
	"source" text NOT NULL,
	"country" text DEFAULT 'DE' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shopping_aliases_family_id_key_pk" PRIMARY KEY("family_id","key")
);
--> statement-breakpoint
ALTER TABLE "shopping_aliases" ADD CONSTRAINT "shopping_aliases_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;