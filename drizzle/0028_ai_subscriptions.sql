ALTER TABLE "families" ADD COLUMN "ai_provider" text DEFAULT 'api' NOT NULL;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "ai_claude_token" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "ai_codex_auth" text;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "ai_gemini_auth" text;