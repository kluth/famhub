ALTER TYPE "public"."chore_assignment" ADD VALUE 'pool';--> statement-breakpoint
CREATE TABLE "chore_claims" (
	"family_id" uuid NOT NULL,
	"chore_id" uuid NOT NULL,
	"period_key" text NOT NULL,
	"slot" text NOT NULL,
	"member_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chore_claims_chore_id_period_key_slot_pk" PRIMARY KEY("chore_id","period_key","slot")
);
--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "rounds" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "chores" ADD COLUMN "rounds_per" integer;--> statement-breakpoint
ALTER TABLE "chore_claims" ADD CONSTRAINT "chore_claims_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chore_claims" ADD CONSTRAINT "chore_claims_chore_id_chores_id_fk" FOREIGN KEY ("chore_id") REFERENCES "public"."chores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chore_claims" ADD CONSTRAINT "chore_claims_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;