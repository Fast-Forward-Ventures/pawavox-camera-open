ALTER TABLE "recordings" ADD COLUMN "ai_check_verdict" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "ai_check_score" double precision;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "ai_check_deepfake_score" double precision;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "ai_check_source" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "ai_check_provider" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "ai_checked_at" timestamp with time zone;