CREATE TABLE "ai_usage" (
	"family_id" uuid NOT NULL,
	"month" text NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"input_tokens" bigint DEFAULT 0 NOT NULL,
	"output_tokens" bigint DEFAULT 0 NOT NULL,
	"cost_micros" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "ai_usage_family_id_month_pk" PRIMARY KEY("family_id","month")
);
--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "ai_claude_token_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "ai_monthly_cap_cents" integer;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "ai_last_ok_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "ai_last_error" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "ai_last_error_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "ai_model_problem" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "news_seen_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Bestehende Konten sehen „Was ist neu?“ ab Dezember 2026
UPDATE "users" SET "news_seen_at" = '2026-12-01T00:00:00Z';--> statement-breakpoint
-- Schon gespeicherte Claude-Abo-Token: Alter unbekannt, ab heute gerechnet
UPDATE "families" SET "ai_claude_token_at" = now() WHERE "ai_claude_token" IS NOT NULL;
