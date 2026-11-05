import { Router } from 'express';
import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { ulid } from 'ulid';
import { db } from '../db/client.js';
import { recordings, reportLinks } from '../db/schema.js';
import { getAuthNpub, nip98Auth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { pawavox } from '../lib/pawavox.js';
import { buildReportPayload } from '../lib/report-sync.js';

export const shareRouter = Router();

shareRouter.get('/recordings/:recordingId', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);

  const [rec] = await db
    .select({ id: recordings.id })
    .from(recordings)
    .where(
      and(eq(recordings.id, req.params.recordingId), eq(recordings.deviceNpubHex, npub))
    );
  if (!rec) throw new HttpError(404, 'Recording not found');

  const rows = await db
    .select()
    .from(reportLinks)
    .where(eq(reportLinks.recordingId, rec.id))
    .orderBy(desc(reportLinks.submittedAt));

  res.json({
    shares: rows.map((r) => ({
      id: r.id,
      orgId: r.pawavoxOrgId,
      orgSlug: r.pawavoxOrgSlug,
      orgName: r.pawavoxOrgName,
      pawavoxFeedbackId: r.pawavoxFeedbackId,
      status: r.status,
      submittedAt: r.submittedAt,
      revokedAt: r.revokedAt,
      error: r.error,
    })),
  });
});

const ShareBody = z.object({
  recordingId: z.string().length(26),
  orgIds: z.array(z.string().min(1)).min(1).max(10),
});

shareRouter.post('/', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const body = ShareBody.parse(req.body ?? {});

  const [rec] = await db
    .select()
    .from(recordings)
    .where(and(eq(recordings.id, body.recordingId), eq(recordings.deviceNpubHex, npub)));
  if (!rec) throw new HttpError(404, 'Recording not found');

  const payload = buildReportPayload(rec);

  const results: Array<{
    orgId: string;
    ok: boolean;
    feedbackId?: string;
    error?: string;
  }> = [];

  for (const orgId of body.orgIds) {
    const linkId = ulid();
    try {
      const { feedback } = await pawavox.createReport(orgId, payload);

      await db
        .insert(reportLinks)
        .values({
          id: linkId,
          recordingId: rec.id,
          pawavoxOrgId: orgId,
          pawavoxFeedbackId: feedback.id,
          status: 'submitted',
        });

      results.push({ orgId, ok: true, feedbackId: feedback.id });
    } catch (err) {
      const e = err as Error;
      await db
        .insert(reportLinks)
        .values({
          id: linkId,
          recordingId: rec.id,
          pawavoxOrgId: orgId,
          status: 'failed',
          error: e.message,
        });
      results.push({ orgId, ok: false, error: e.message });
    }
  }

  const anyOk = results.some((r) => r.ok);
  res.status(anyOk ? 201 : 502).json({ results });
});

