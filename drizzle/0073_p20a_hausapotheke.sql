CREATE TABLE "medicine_cabinet" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"name" text NOT NULL,
	"amount" text,
	"expires_on" text,
	"opened_on" text,
	"open_days" integer,
	"low" boolean DEFAULT false NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "school_fever_hours" integer DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "school_stomach_hours" integer DEFAULT 48 NOT NULL;--> statement-breakpoint
ALTER TABLE "medications" ADD COLUMN "days" integer[] DEFAULT '{}'::integer[] NOT NULL;--> statement-breakpoint
ALTER TABLE "medicine_cabinet" ADD CONSTRAINT "medicine_cabinet_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "medicine_cabinet_family_idx" ON "medicine_cabinet" USING btree ("family_id");