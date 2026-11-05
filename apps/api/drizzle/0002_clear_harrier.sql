DROP TABLE "chunks" CASCADE;--> statement-breakpoint
ALTER TABLE "recordings" DROP COLUMN IF EXISTS "chunk_count";