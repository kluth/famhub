ALTER TABLE "dishes" ADD COLUMN "steps" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "dishes" ADD COLUMN "steps_lang" text;--> statement-breakpoint
ALTER TABLE "dishes" ADD COLUMN "image" text;--> statement-breakpoint
ALTER TABLE "dishes" ADD COLUMN "minutes" integer;--> statement-breakpoint
ALTER TABLE "dishes" ADD COLUMN "recipe_ref" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "offers_zip" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "offers_retailers" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "shopping_catalog" ADD COLUMN "price_cents" integer;--> statement-breakpoint
ALTER TABLE "shopping_catalog" ADD COLUMN "price_quantity" text;--> statement-breakpoint
ALTER TABLE "shopping_catalog" ADD COLUMN "price_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD COLUMN "offer_store" text;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD COLUMN "offer_price_cents" integer;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD COLUMN "offer_valid_to" text;