CREATE TABLE "held_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "notify_quiet_from" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "notify_quiet_to" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "notify_loud_per_hour" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "notify_quiet_holidays" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "held_notices" ADD CONSTRAINT "held_notices_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "held_notices" ADD CONSTRAINT "held_notices_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "held_notices_member_idx" ON "held_notices" USING btree ("member_id");