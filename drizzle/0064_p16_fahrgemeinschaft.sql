ALTER TABLE "escort_plan" ADD COLUMN "alt_escort_id" uuid;--> statement-breakpoint
ALTER TABLE "escort_plan" ADD COLUMN "alt_driver" text;--> statement-breakpoint
ALTER TABLE "escort_plan" ADD CONSTRAINT "escort_plan_alt_escort_id_members_id_fk" FOREIGN KEY ("alt_escort_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;