ALTER TABLE "dishes" ADD COLUMN "servings" integer;--> statement-breakpoint
ALTER TABLE "dishes" ADD COLUMN "source_url" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "recipe_spoon_key" text;