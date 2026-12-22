CREATE TABLE "family_jars" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"title" text NOT NULL,
	"icon" text NOT NULL,
	"goal" integer NOT NULL,
	"bonus" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"filled_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"final_points" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "habit_plants" (
	"chore_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"since" text,
	"bloomed_on" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "habit_plants_chore_id_member_id_pk" PRIMARY KEY("chore_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"title" text NOT NULL,
	"icon" text NOT NULL,
	"member_ids" uuid[] NOT NULL,
	"idx" integer DEFAULT 0 NOT NULL,
	"mode" text DEFAULT 'manual' NOT NULL,
	"changed_on" text NOT NULL,
	"prev_idx" integer,
	"prev_changed_on" text,
	"changed_at" timestamp with time zone,
	"changed_by" uuid,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "habit" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "habit_since" text;--> statement-breakpoint
ALTER TABLE "family_jars" ADD CONSTRAINT "family_jars_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_plants" ADD CONSTRAINT "habit_plants_chore_id_chores_id_fk" FOREIGN KEY ("chore_id") REFERENCES "public"."chores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_plants" ADD CONSTRAINT "habit_plants_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_plants" ADD CONSTRAINT "habit_plants_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turns" ADD CONSTRAINT "turns_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turns" ADD CONSTRAINT "turns_changed_by_members_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "family_jars_family_idx" ON "family_jars" USING btree ("family_id");--> statement-breakpoint
CREATE UNIQUE INDEX "family_jars_open_idx" ON "family_jars" USING btree ("family_id") WHERE "family_jars"."closed_at" is null;--> statement-breakpoint
CREATE INDEX "habit_plants_family_idx" ON "habit_plants" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "turns_family_idx" ON "turns" USING btree ("family_id");