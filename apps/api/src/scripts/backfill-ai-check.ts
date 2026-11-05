import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '../db/client.js';
import { recordings } from '../db/schema.js';
import { env } from '../env.js';
import { runAiCheck } from '../lib/ai-check.js';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const limitIndex = args.indexOf('--limit');
const LIMIT = limitIndex >= 0 ? Number(args[limitIndex + 1]) : 50;

async function main() {
  if (!env.HIVE_API_KEY) {
    console.error('HIVE_API_KEY is not set');
    process.exit(1);
  }

  const rows = await db
    .select({ id: recordings.id, type: recordings.type, durationSeconds: recordings.durationSeconds })
    .from(recordings)
    .where(and(eq(recordings.status, 'saved'), isNull(recordings.aiCheckedAt)))
    .orderBy(asc(recordings.capturedAt))
    .limit(LIMIT);

  console.log(`${rows.length} recording(s) to check${DRY_RUN ? ' (dry run)' : ''}`);

  for (const row of rows) {
    if (DRY_RUN) {
      console.log(`  would check ${row.id} ${row.type} ${row.durationSeconds}s`);
      continue;
    }
    await runAiCheck(row.id);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
