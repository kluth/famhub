CREATE TABLE "boredom_ideas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"text" text NOT NULL,
	"place" text DEFAULT 'any' NOT NULL,
	"min_age" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "waste_duties" (
	"family_id" uuid NOT NULL,
	"type" "waste_type" NOT NULL,
	"member_id" uuid,
	"turn_id" uuid,
	CONSTRAINT "waste_duties_family_id_type_pk" PRIMARY KEY("family_id","type")
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "boredom_defaults" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "boredom_ideas" ADD CONSTRAINT "boredom_ideas_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waste_duties" ADD CONSTRAINT "waste_duties_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waste_duties" ADD CONSTRAINT "waste_duties_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waste_duties" ADD CONSTRAINT "waste_duties_turn_id_turns_id_fk" FOREIGN KEY ("turn_id") REFERENCES "public"."turns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "boredom_ideas_family_idx" ON "boredom_ideas" USING btree ("family_id");