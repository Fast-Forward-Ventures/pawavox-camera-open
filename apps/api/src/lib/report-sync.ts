import { and, eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { recordings, reportLinks } from '../db/schema.js';
import { pawavox } from './pawavox.js';
import { fullObjectKey } from './storage.js';
import { env } from '../env.js';

type Recording = typeof recordings.$inferSelect;

export function buildReportPayload(rec: Recording) {
  const ext = rec.type === 'video' ? 'mp4' : rec.type === 'audio' ? 'm4a' : 'jpg';
  const mediaUrl = `gs://${env.GCS_BUCKET}/${fullObjectKey(rec.id, ext)}`;
  const mediaType: 'AUDIO' | 'VIDEO' = rec.type === 'audio' ? 'AUDIO' : 'VIDEO';

  return {
    deviceNpub: rec.deviceNpubHex,
    recordingId: rec.id,
    mediaType,
    videoUrl: mediaType === 'VIDEO' ? mediaUrl : undefined,
    audioUrl: mediaType === 'AUDIO' ? mediaUrl : undefined,
    durationSeconds: rec.durationSeconds,
    locationLabel: rec.locationLabel ?? undefined,
    capturedAt: rec.capturedAt.toISOString(),
    mediaSha256: rec.mediaSha256 ?? undefined,
    analysis: rec.aiAnalyzedAt
      ? {
          language: rec.language,
          languageName: rec.languageName,
          transcriptOriginal: rec.transcriptOriginal,
          transcriptEnglish: rec.transcriptEnglish,
          incidentSummary: rec.incidentSummary,
          incidentType: rec.incidentType,
          incidentSeverity: rec.incidentSeverity,
          keyEvents: rec.keyEvents ?? [],
          entitiesObserved: rec.entitiesObserved ?? [],
          claimedFacts: rec.claimedFacts ?? [],
          topics: rec.topics ?? [],
          urgency: rec.urgency,
          emotionalTone: rec.emotionalTone,
          riskToReporter: rec.riskToReporter,
          corroborationNeeded: rec.corroborationNeeded ?? [],
          sentiment: rec.sentiment,
          sentimentScore: rec.sentimentScore != null ? Number(rec.sentimentScore) : null,
          visualObservations: rec.visualObservations,
          onScreenContent: rec.onScreenContent,
          audioVisualMismatch: rec.audioVisualMismatch,
          videoAnalysisModel: rec.videoAnalysisModel,
        }
      : undefined,
    aiCheck: rec.aiCheckedAt
      ? {
          verdict: rec.aiCheckVerdict,
          aiScore: rec.aiCheckScore,
          deepfakeScore: rec.aiCheckDeepfakeScore,
          source: rec.aiCheckSource,
          provider: rec.aiCheckProvider,
          checkedAt: rec.aiCheckedAt.toISOString(),
        }
      : undefined,
  };
}

export async function syncSharedReports(recordingId: string): Promise<void> {
  const [rec] = await db.select().from(recordings).where(eq(recordings.id, recordingId));
  if (!rec?.aiAnalyzedAt && !rec?.aiCheckedAt) return;

  const links = await db
    .select()
    .from(reportLinks)
    .where(and(eq(reportLinks.recordingId, recordingId), eq(reportLinks.status, 'submitted')));
  if (links.length === 0) return;

  const payload = buildReportPayload(rec);

  for (const link of links) {
    try {
      const { feedback } = await pawavox.createReport(link.pawavoxOrgId, payload);
      if (!link.pawavoxFeedbackId) {
        await db
          .update(reportLinks)
          .set({ pawavoxFeedbackId: feedback.id })
          .where(eq(reportLinks.id, link.id));
      }
      console.log(
        `[report-sync] analysis pushed recording=${recordingId} org=${link.pawavoxOrgId} feedback=${feedback.id}`
      );
    } catch (err) {
      console.error(
        `[report-sync] failed recording=${recordingId} org=${link.pawavoxOrgId}: ${(err as Error).message}`
      );
    }
  }
}
