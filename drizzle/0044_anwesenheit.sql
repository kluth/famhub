ALTER TABLE "countdowns" ADD COLUMN "hidden_from" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "camera_off_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "presence" jsonb;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "hidden_from" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "private_to" uuid;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "visitors_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "party_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "parcels" ADD COLUMN "hidden_from" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "hidden_from" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "private_to" uuid;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD COLUMN "hidden_from" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_private_to_members_id_fk" FOREIGN KEY ("private_to") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_private_to_members_id_fk" FOREIGN KEY ("private_to") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;