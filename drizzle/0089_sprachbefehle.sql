CREATE TABLE "voice_command_settings" (
	"family_id" uuid NOT NULL,
	"command_id" text NOT NULL,
	"ai_phrases" text[] DEFAULT '{}' NOT NULL,
	"own_phrases" text[] DEFAULT '{}' NOT NULL,
	"disabled" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "voice_command_settings_family_id_command_id_pk" PRIMARY KEY("family_id","command_id")
);
--> statement-breakpoint
ALTER TABLE "voice_command_settings" ADD CONSTRAINT "voice_command_settings_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;