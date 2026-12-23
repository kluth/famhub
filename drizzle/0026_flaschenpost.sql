CREATE TABLE "flaschenpost_products" (
	"family_id" uuid NOT NULL,
	"key" text NOT NULL,
	"product_key" text NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"packaging" text,
	"price_cents" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "flaschenpost_products_family_id_key_pk" PRIMARY KEY("family_id","key")
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "flaschenpost_zip" text;--> statement-breakpoint
ALTER TABLE "flaschenpost_products" ADD CONSTRAINT "flaschenpost_products_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;