CREATE TABLE "party_courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"party_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"course" text NOT NULL,
	"dish" text DEFAULT '' NOT NULL,
	"contains" text[] DEFAULT '{}'::text[] NOT NULL,
	"ready_at" text,
	"cook_minutes" integer,
	"oven_minutes" integer,
	"oven_temp" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pre_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"party_id" uuid NOT NULL,
	"shop" text NOT NULL,
	"items" text NOT NULL,
	"order_by" text,
	"pickup_day" text,
	"pickup_from" text,
	"pickup_to" text,
	"pickup_member_id" uuid,
	"ordered_at" timestamp with time zone,
	"picked_up_at" timestamp with time zone,
	"order_deadline_id" uuid,
	"pickup_deadline_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "party_courses" ADD CONSTRAINT "party_courses_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pre_orders" ADD CONSTRAINT "pre_orders_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pre_orders" ADD CONSTRAINT "pre_orders_pickup_member_id_members_id_fk" FOREIGN KEY ("pickup_member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pre_orders" ADD CONSTRAINT "pre_orders_order_deadline_id_deadlines_id_fk" FOREIGN KEY ("order_deadline_id") REFERENCES "public"."deadlines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pre_orders" ADD CONSTRAINT "pre_orders_pickup_deadline_id_deadlines_id_fk" FOREIGN KEY ("pickup_deadline_id") REFERENCES "public"."deadlines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "party_courses_party_idx" ON "party_courses" USING btree ("party_id");--> statement-breakpoint
CREATE INDEX "pre_orders_party_idx" ON "pre_orders" USING btree ("party_id");