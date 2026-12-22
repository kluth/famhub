CREATE TABLE "biometric_samples" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"vector" real[] NOT NULL,
	"model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "face_level" text DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "voice_id_level" text DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "biometric_samples" ADD CONSTRAINT "biometric_samples_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "biometric_samples" ADD CONSTRAINT "biometric_samples_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "biometric_samples_family_idx" ON "biometric_samples" USING btree ("family_id","kind");