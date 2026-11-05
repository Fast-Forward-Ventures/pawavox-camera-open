ALTER TABLE "recordings" ADD COLUMN "transcript_original" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "transcript_english" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "language" varchar(8);--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "language_name" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "incident_summary" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "incident_type" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "incident_severity" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "key_events" text[] DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "entities_observed" text[] DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "claimed_facts" text[] DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "topics" text[] DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "urgency" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "emotional_tone" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "risk_to_reporter" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "corroboration_needed" text[] DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "sentiment" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "sentiment_score" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "ai_analyzed_at" timestamp with time zone;