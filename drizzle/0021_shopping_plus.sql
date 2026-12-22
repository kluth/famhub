CREATE TABLE "barcode_names" (
	"family_id" uuid NOT NULL,
	"barcode" text NOT NULL,
	"name" text NOT NULL,
	"quantity" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "barcode_names_family_id_barcode_pk" PRIMARY KEY("family_id","barcode")
);
--> statement-breakpoint
CREATE TABLE "pantry_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"name" text NOT NULL,
	"quantity" text,
	"barcode" text,
	"expires_on" text NOT NULL,
	"added_by_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "picnic_accounts" (
	"family_id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"country" text DEFAULT 'DE' NOT NULL,
	"auth_key" text NOT NULL,
	"pending_2fa" boolean DEFAULT false NOT NULL,
	"customer_name" text,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "picnic_products" (
	"family_id" uuid NOT NULL,
	"key" text NOT NULL,
	"product_id" text NOT NULL,
	"name" text NOT NULL,
	"unit_quantity" text,
	"price_cents" integer,
	"image_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "picnic_products_family_id_key_pk" PRIMARY KEY("family_id","key")
);
--> statement-breakpoint
CREATE TABLE "restock_snoozes" (
	"family_id" uuid NOT NULL,
	"key" text NOT NULL,
	"until" timestamp with time zone NOT NULL,
	CONSTRAINT "restock_snoozes_family_id_key_pk" PRIMARY KEY("family_id","key")
);
--> statement-breakpoint
CREATE TABLE "shopping_purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"item_id" uuid,
	"bought_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "barcode_names" ADD CONSTRAINT "barcode_names_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pantry_items" ADD CONSTRAINT "pantry_items_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pantry_items" ADD CONSTRAINT "pantry_items_added_by_member_id_members_id_fk" FOREIGN KEY ("added_by_member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "picnic_accounts" ADD CONSTRAINT "picnic_accounts_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "picnic_products" ADD CONSTRAINT "picnic_products_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "restock_snoozes" ADD CONSTRAINT "restock_snoozes_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_purchases" ADD CONSTRAINT "shopping_purchases_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pantry_items_family_idx" ON "pantry_items" USING btree ("family_id","expires_on");--> statement-breakpoint
CREATE INDEX "shopping_purchases_family_key_idx" ON "shopping_purchases" USING btree ("family_id","key");--> statement-breakpoint
CREATE INDEX "shopping_purchases_item_idx" ON "shopping_purchases" USING btree ("item_id");