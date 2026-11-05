CREATE TYPE "public"."recording_status" AS ENUM('pending', 'saving', 'saved', 'failed');--> statement-breakpoint
CREATE TYPE "public"."recording_type" AS ENUM('video', 'photo', 'audio');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('submitted', 'failed', 'revoked');--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "chunks" (
	"recording_id" varchar(26) NOT NULL,
	"idx" integer NOT NULL,
	"size_bytes" bigint NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"storage_key" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chunks_recording_id_idx_pk" PRIMARY KEY("recording_id","idx")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "devices" (
	"npub_hex" varchar(64) PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"label" text,
	"recovery_phrase_set_up" boolean DEFAULT false NOT NULL,
	"metadata" jsonb
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "nip98_nonces" (
	"event_id" varchar(64) PRIMARY KEY NOT NULL,
	"npub_hex" varchar(64) NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now() + interval '10 minutes' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "recordings" (
	"id" varchar(26) PRIMARY KEY NOT NULL,
	"device_npub_hex" varchar(64) NOT NULL,
	"type" "recording_type" NOT NULL,
	"status" "recording_status" DEFAULT 'pending' NOT NULL,
	"title" text,
	"captured_at" timestamp with time zone NOT NULL,
	"server_received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"duration_seconds" integer DEFAULT 0 NOT NULL,
	"size_bytes" bigint DEFAULT 0 NOT NULL,
	"location_label" text,
	"latitude" text,
	"longitude" text,
	"storage_key" text,
	"media_sha256" varchar(64),
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"nostr_event_id" varchar(64),
	"nostr_published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "relay_publishes" (
	"id" varchar(26) PRIMARY KEY NOT NULL,
	"recording_id" varchar(26) NOT NULL,
	"relay_url" text NOT NULL,
	"event_id" varchar(64),
	"published_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"error" text,
	"attempts" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_links" (
	"id" varchar(26) PRIMARY KEY NOT NULL,
	"recording_id" varchar(26) NOT NULL,
	"pawavox_org_id" text NOT NULL,
	"pawavox_org_slug" text,
	"pawavox_org_name" text,
	"pawavox_feedback_id" text,
	"status" "report_status" DEFAULT 'submitted' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"error" text
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "chunks" ADD CONSTRAINT "chunks_recording_id_recordings_id_fk" FOREIGN KEY ("recording_id") REFERENCES "public"."recordings"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "recordings" ADD CONSTRAINT "recordings_device_npub_hex_devices_npub_hex_fk" FOREIGN KEY ("device_npub_hex") REFERENCES "public"."devices"("npub_hex") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "relay_publishes" ADD CONSTRAINT "relay_publishes_recording_id_recordings_id_fk" FOREIGN KEY ("recording_id") REFERENCES "public"."recordings"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "report_links" ADD CONSTRAINT "report_links_recording_id_recordings_id_fk" FOREIGN KEY ("recording_id") REFERENCES "public"."recordings"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "devices_last_seen_idx" ON "devices" USING btree ("last_seen_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nip98_expires_idx" ON "nip98_nonces" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recordings_device_idx" ON "recordings" USING btree ("device_npub_hex");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recordings_status_idx" ON "recordings" USING btree ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recordings_captured_idx" ON "recordings" USING btree ("captured_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "relay_publishes_recording_idx" ON "relay_publishes" USING btree ("recording_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "report_links_recording_idx" ON "report_links" USING btree ("recording_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "report_links_org_idx" ON "report_links" USING btree ("pawavox_org_id");