CREATE TABLE "speech_cache" (
	"family_id" uuid NOT NULL,
	"hash" text NOT NULL,
	"voice" text NOT NULL,
	"text" text NOT NULL,
	"type" text NOT NULL,
	"audio" "bytea" NOT NULL,
	"bytes" integer NOT NULL,
	"hits" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "speech_cache_family_id_hash_pk" PRIMARY KEY("family_id","hash")
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "voice_cache_sentences" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "speech_cache" ADD CONSTRAINT "speech_cache_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "speech_cache_used_idx" ON "speech_cache" USING btree ("family_id","used_at");