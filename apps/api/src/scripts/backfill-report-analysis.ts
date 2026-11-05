import { and, eq, isNotNull } from 'drizzle-orm';
import { db } from '../db/client.js';
import { recordings, reportLinks } from '../db/schema.js';
import { buildReportPayload } from '../lib/report-sync.js';
import { pawavox } from '../lib/pawavox.js';

const DRY_RUN = process.argv.includes('--dry-run');

async function main() {
  const rows = await db
    .select({ recording: recordings, link: reportLinks })
    .from(reportLinks)
    .innerJoin(recordings, eq(recordings.id, reportLinks.recordingId))
    .where(and(eq(reportLinks.status, 'submitted'), isNotNull(recordings.aiAnalyzedAt)));

  console.log(
    `${rows.length} shared report(s) with completed analysis${DRY_RUN ? ' (dry run)' : ''}`
  );

  let pushed = 0;
  let failed = 0;

  for (const { recording, link } of rows) {
    const label = `${recording.id} -> ${link.pawavoxOrgId}`;

    if (DRY_RUN) {
      console.log(`  would push ${label}`);
      continue;
    }

    try {
      const { feedback } = await pawavox.createReport(
        link.pawavoxOrgId,
        buildReportPayload(recording)
      );
      if (!link.pawavoxFeedbackId) {
        await db
          .update(reportLinks)
          .set({ pawavoxFeedbackId: feedback.id })
          .where(eq(reportLinks.id, link.id));
      }
      pushed += 1;
      console.log(`  ok ${label} feedback=${feedback.id}`);
    } catch (err) {
      failed += 1;
      console.error(`  FAILED ${label}: ${(err as Error).message}`);
    }
  }

  if (!DRY_RUN) {
    console.log(`done — ${pushed} pushed, ${failed} failed`);
  }

  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
