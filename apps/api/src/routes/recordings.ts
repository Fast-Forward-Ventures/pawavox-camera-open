import { Router, raw, type Request } from 'express';
import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { ulid } from 'ulid';
import { db } from '../db/client.js';
import { recordings } from '../db/schema.js';
import { getAuthNpub, nip98Auth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { analyzeEvidenceReport, analyzeVideoEvidenceWithGemini, transcribeAudio } from '../lib/ai.js';
import { computeTranslationConfidence } from '../lib/translation-confidence.js';
import { env } from '../env.js';
import {
  fullObjectKey,
  presignedReadUrl,
  presignedUploadUrl,
} from '../lib/storage.js';
import { computeEventId, verifyEventSignature, type SignedNostrEvent } from '../lib/nostr.js';
import { publishEventToRelays } from '../lib/nostr-publish.js';
import { buildNostrLinks } from '../lib/nostr-links.js';
import { syncSharedReports } from '../lib/report-sync.js';
import { runAiCheck } from '../lib/ai-check.js';

function rlog(level: 'info' | 'warn' | 'error', event: string, data: Record<string, unknown> = {}) {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      event: `evidence_video_${event}`,
      ...data,
    })
  );
}

function previewText(s: string | null | undefined, max = 200): string | null {
  if (!s) return null;
  const trimmed = s.replace(/\s+/g, ' ').trim();
  return trimmed.length > max ? `${trimmed.slice(0, max)}…` : trimmed;
}

type RecordingRow = typeof recordings.$inferSelect;

function decorate(row: RecordingRow) {
  if (!row.nostrEventId) return row;
  const links = buildNostrLinks({
    eventId: row.nostrEventId,
    authorPubkeyHex: row.deviceNpubHex,
  });
  return { ...row, nostrNevent: links.nevent, nostrNjumpUrl: links.njumpUrl };
}

export const recordingsRouter = Router();

const CreateRecordingBody = z.object({
  type: z.enum(['video', 'photo', 'audio']),
  title: z.string().max(140).optional(),
  capturedAt: z.string().datetime(),
  durationSeconds: z.number().int().min(0).default(0),
  locationLabel: z.string().max(120).optional(),
  latitude: z.string().optional(),
  longitude: z.string().optional(),
});

recordingsRouter.post('/', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const body = CreateRecordingBody.parse(req.body ?? {});
  const id = ulid();

  const [row] = await db
    .insert(recordings)
    .values({
      id,
      deviceNpubHex: npub,
      type: body.type,
      status: 'pending',
      title: body.title,
      capturedAt: new Date(body.capturedAt),
      durationSeconds: body.durationSeconds,
      locationLabel: body.locationLabel,
      latitude: body.latitude,
      longitude: body.longitude,
      storageKey: `recordings/${id}/`,
    })
    .returning();

  console.log(
    `[create] new ${body.type} id=${id} duration=${body.durationSeconds}s location="${body.locationLabel ?? 'none'}" npub=${npub.slice(0, 12)}…`
  );

  res.status(201).json({ recording: decorate(row) });
});

recordingsRouter.get('/', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const rows = await db
    .select()
    .from(recordings)
    .where(eq(recordings.deviceNpubHex, npub))
    .orderBy(desc(recordings.capturedAt));
  res.json({ recordings: rows.map(decorate) });
});

const PatchRecordingBody = z.object({
  title: z.string().min(1).max(140).optional(),
});

recordingsRouter.patch('/:id', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const body = PatchRecordingBody.parse(req.body ?? {});

  const [rec] = await db
    .select()
    .from(recordings)
    .where(and(eq(recordings.id, req.params.id), eq(recordings.deviceNpubHex, npub)));
  if (!rec) throw new HttpError(404, 'Recording not found');

  const [updated] = await db
    .update(recordings)
    .set({ ...(body.title !== undefined ? { title: body.title } : {}) })
    .where(eq(recordings.id, rec.id))
    .returning();
  res.json({ recording: decorate(updated) });
});

recordingsRouter.delete('/:id', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const [rec] = await db
    .select()
    .from(recordings)
    .where(and(eq(recordings.id, req.params.id), eq(recordings.deviceNpubHex, npub)));
  if (!rec) throw new HttpError(404, 'Recording not found');

  await db.delete(recordings).where(eq(recordings.id, rec.id));
  res.status(204).end();
});

const UploadUrlBody = z.object({
  contentType: z.string().min(3).max(100),
  extension: z.string().min(1).max(8),
});

recordingsRouter.post('/:id/upload-url', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const body = UploadUrlBody.parse(req.body ?? {});

  const [rec] = await db
    .select()
    .from(recordings)
    .where(and(eq(recordings.id, req.params.id), eq(recordings.deviceNpubHex, npub)));
  if (!rec) throw new HttpError(404, 'Recording not found');

  const objectKey = fullObjectKey(rec.id, body.extension);
  const url = await presignedUploadUrl(objectKey, body.contentType);
  res.json({ url, objectKey, ttlSeconds: 300 });
});

recordingsRouter.get('/:id/media', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const [rec] = await db
    .select()
    .from(recordings)
    .where(and(eq(recordings.id, req.params.id), eq(recordings.deviceNpubHex, npub)));
  if (!rec) throw new HttpError(404, 'Recording not found');
  const ext = rec.type === 'video' ? 'mp4' : rec.type === 'audio' ? 'm4a' : 'jpg';
  const url = await presignedReadUrl(fullObjectKey(rec.id, ext));
  res.json({ url, ttlSeconds: 300 });
});

const FinishBody = z.object({
  mediaSha256: z.string().length(64),
  durationSeconds: z.number().int().min(0).optional(),
  signedNostrEvent: z
    .object({
      id: z.string().length(64),
      pubkey: z.string().length(64),
      created_at: z.number().int().positive(),
      kind: z.literal(1063),
      tags: z.array(z.array(z.string())),
      content: z.string(),
      sig: z.string().length(128),
    })
    .optional(),
});

const transcribeBody = raw({
  type: () => true,
  limit: env.TRANSCRIBE_MAX_BYTES,
  verify: (req, _res, buf) => {
    (req as Request & { rawBody?: Buffer }).rawBody = buf;
  },
});

recordingsRouter.post('/:id/transcribe', transcribeBody, nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const audioBuffer = req.body as Buffer;
  const mimeType = (req.get('content-type') ?? 'application/octet-stream').split(';')[0]?.trim() || 'application/octet-stream';

  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
    throw new HttpError(400, 'Empty audio body');
  }

  const [rec] = await db
    .select()
    .from(recordings)
    .where(and(eq(recordings.id, req.params.id), eq(recordings.deviceNpubHex, npub)));
  if (!rec) throw new HttpError(404, 'Recording not found');

  const orgName = null;
  const pipelineStart = Date.now();
  const isVideo = mimeType.startsWith('video/');
  const geminiAvailable = !!env.GEMINI_API_KEY;

  rlog('info', 'pipeline_start', {
    recordingId: req.params.id,
    recordingType: rec.type,
    mimeType,
    bodyBytes: audioBuffer.length,
    bodyMb: +(audioBuffer.length / 1024 / 1024).toFixed(2),
    npub: `${npub.slice(0, 12)}…`,
    isVideo,
    geminiKeySet: geminiAvailable,
    locationLabel: rec.locationLabel ?? null,
    capturedAt: rec.capturedAt.toISOString(),
  });

  if (isVideo && geminiAvailable) {
    const gStart = Date.now();
    rlog('info', 'gemini_start', {
      recordingId: req.params.id,
      model: env.GEMINI_VIDEO_MODEL,
    });
    try {
      const v = await analyzeVideoEvidenceWithGemini(
        audioBuffer,
        mimeType,
        orgName,
        rec.locationLabel ?? null,
        rec.capturedAt.toISOString()
      );

      rlog('info', 'gemini_done', {
        recordingId: req.params.id,
        elapsedMs: Date.now() - gStart,
        model: v.videoAnalysisModel,
        language: v.language,
        incidentType: v.incidentType,
        incidentSeverity: v.incidentSeverity,
        urgency: v.urgency,
        riskToReporter: v.riskToReporter,
        sentiment: v.sentiment,
        transcriptLength: v.transcriptOriginal.length,
        keyEventCount: v.keyEvents.length,
        entityCount: v.entitiesObserved.length,
        hasVisual: !!v.visualObservations,
        hasOnScreen: !!v.onScreenContent,
        hasMismatch: !!v.audioVisualMismatch,
        promptTokens: v.usage?.promptTokenCount,
        candidatesTokens: v.usage?.candidatesTokenCount,
        totalTokens: v.usage?.totalTokenCount,
      });

      const vTranslated = v.language.toLowerCase().split(/[-_]/)[0] !== 'en';
      const vConfidence = vTranslated
        ? computeTranslationConfidence({ llmConfidence: v.translationConfidence })
        : null;

      const [updated] = await db
        .update(recordings)
        .set({
          transcriptOriginal: v.transcriptOriginal,
          transcriptEnglish: v.transcriptEnglish,
          language: v.language,
          languageName: v.languageName,
          translationConfidence: vConfidence ? String(vConfidence.score) : null,
          translationConfidenceReason: vConfidence
            ? v.translationConfidenceReason ?? vConfidence.reason
            : 'Original — no translation needed',
          translationSegments: v.translationSegments.length ? v.translationSegments : null,
          incidentSummary: v.incidentSummary,
          incidentType: v.incidentType,
          incidentSeverity: v.incidentSeverity,
          keyEvents: v.keyEvents,
          entitiesObserved: v.entitiesObserved,
          claimedFacts: v.claimedFacts,
          topics: v.topics,
          urgency: v.urgency,
          emotionalTone: v.emotionalTone,
          riskToReporter: v.riskToReporter,
          corroborationNeeded: v.corroborationNeeded,
          sentiment: v.sentiment,
          sentimentScore: String(v.sentimentScore),
          visualObservations: v.visualObservations,
          onScreenContent: v.onScreenContent,
          audioVisualMismatch: v.audioVisualMismatch,
          videoAnalysisModel: v.videoAnalysisModel,
          aiAnalyzedAt: new Date(),
        })
        .where(eq(recordings.id, rec.id))
        .returning();

      rlog('info', 'pipeline_done', {
        recordingId: req.params.id,
        totalMs: Date.now() - pipelineStart,
        path: 'gemini',
        model: v.videoAnalysisModel,
        analyzed: true,
      });

      syncSharedReports(rec.id).catch(() => {});

      res.json({
        recording: decorate(updated),
        transcript: v.transcriptOriginal,
        transcriptionLatencyMs: 0,
        analysisLatencyMs: Date.now() - gStart,
        analyzed: true,
        path: 'gemini-video',
      });
      return;
    } catch (gemErr) {
      rlog('warn', 'gemini_fallback', {
        recordingId: req.params.id,
        elapsedMs: Date.now() - gStart,
        error: String(gemErr),
      });
    }
  } else if (isVideo && !geminiAvailable) {
    rlog('info', 'gemini_skipped', {
      recordingId: req.params.id,
      reason: 'no_api_key',
    });
  }

  const sttStart = Date.now();
  const transcription = await transcribeAudio(audioBuffer, mimeType);
  const sttMs = Date.now() - sttStart;
  rlog('info', 'transcribe_done', {
    recordingId: req.params.id,
    elapsedMs: sttMs,
    provider: transcription.provider,
    model: transcription.model,
    language: transcription.language,
    transcriptLength: transcription.text.length,
    transcriptPreview: previewText(transcription.text, 200),
  });

  if (!transcription.text || transcription.text.trim().length === 0) {
    rlog('warn', 'empty_transcript', { recordingId: req.params.id });
    const [updated] = await db
      .update(recordings)
      .set({
        transcriptOriginal: '',
        language: transcription.language,
      })
      .where(eq(recordings.id, rec.id))
      .returning();

    rlog('info', 'pipeline_done', {
      recordingId: req.params.id,
      totalMs: Date.now() - pipelineStart,
      path: 'audio',
      analyzed: false,
      reason: 'empty_transcript',
    });

    res.json({ recording: decorate(updated), transcript: '', analyzed: false });
    return;
  }

  const aiStart = Date.now();
  const analysis = await analyzeEvidenceReport(
    transcription.text,
    orgName,
    rec.locationLabel ?? null,
    rec.capturedAt.toISOString()
  );
  const aiMs = Date.now() - aiStart;
  rlog('info', 'analyze_done', {
    recordingId: req.params.id,
    elapsedMs: aiMs,
    model: env.AI_MODEL,
    language: analysis.language,
    incidentType: analysis.incidentType,
    incidentSeverity: analysis.incidentSeverity,
    urgency: analysis.urgency,
    riskToReporter: analysis.riskToReporter,
    sentiment: analysis.sentiment,
    summaryPreview: previewText(analysis.incidentSummary, 200),
    keyEventCount: analysis.keyEvents.length,
    entityCount: analysis.entitiesObserved.length,
  });

  const finalLanguage = analysis.language || transcription.language;
  const aTranslated = finalLanguage.toLowerCase().split(/[-_]/)[0] !== 'en';
  const aConfidence = aTranslated
    ? computeTranslationConfidence({
        llmConfidence: analysis.translationConfidence,
        transcriptionLang: transcription.language,
        detectedLang: analysis.language,
      })
    : null;

  const [updated] = await db
    .update(recordings)
    .set({
      transcriptOriginal: transcription.text,
      transcriptEnglish: analysis.transcriptEnglish,
      language: analysis.language || transcription.language,
      languageName: analysis.languageName,
      translationConfidence: aConfidence ? String(aConfidence.score) : null,
      translationConfidenceReason: aConfidence
        ? analysis.translationConfidenceReason ?? aConfidence.reason
        : 'Original — no translation needed',
      translationSegments: analysis.translationSegments.length ? analysis.translationSegments : null,
      incidentSummary: analysis.incidentSummary,
      incidentType: analysis.incidentType,
      incidentSeverity: analysis.incidentSeverity,
      keyEvents: analysis.keyEvents,
      entitiesObserved: analysis.entitiesObserved,
      claimedFacts: analysis.claimedFacts,
      topics: analysis.topics,
      urgency: analysis.urgency,
      emotionalTone: analysis.emotionalTone,
      riskToReporter: analysis.riskToReporter,
      corroborationNeeded: analysis.corroborationNeeded,
      sentiment: analysis.sentiment,
      sentimentScore: String(analysis.sentimentScore),
      aiAnalyzedAt: new Date(),
    })
    .where(eq(recordings.id, rec.id))
    .returning();

  rlog('info', 'pipeline_done', {
    recordingId: req.params.id,
    totalMs: Date.now() - pipelineStart,
    path: 'audio',
    sttProvider: transcription.provider,
    analysisModel: env.AI_MODEL,
    analyzed: true,
  });

  syncSharedReports(rec.id).catch(() => {});

  res.json({
    recording: decorate(updated),
    transcript: transcription.text,
    transcriptionLatencyMs: sttMs,
    analysisLatencyMs: aiMs,
    analyzed: true,
    path: 'audio-fallback',
  });
});

recordingsRouter.post('/:id/finish', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const body = FinishBody.parse(req.body ?? {});

  console.log(`[finish] start id=${req.params.id} npub=${npub.slice(0, 12)}…`);

  const [rec] = await db
    .select()
    .from(recordings)
    .where(and(eq(recordings.id, req.params.id), eq(recordings.deviceNpubHex, npub)));
  if (!rec) {
    console.warn(`[finish] 404 — no recording row for ${req.params.id}`);
    throw new HttpError(404, 'Recording not found');
  }

  let nostrEventId: string | null = null;
  let nostrPublishedAt: Date | null = null;

  if (body.signedNostrEvent) {
    const ev = body.signedNostrEvent as SignedNostrEvent;
    if (ev.pubkey.toLowerCase() !== npub) {
      console.warn('[finish] nostr event pubkey mismatch');
      throw new HttpError(400, 'Signed Nostr event pubkey does not match auth identity');
    }
    if (computeEventId(ev) !== ev.id) {
      console.warn('[finish] nostr event id mismatch (tampered or recomputed)');
      throw new HttpError(400, 'Signed Nostr event id mismatch');
    }
    if (!verifyEventSignature(ev)) {
      console.warn('[finish] nostr event signature invalid');
      throw new HttpError(400, 'Signed Nostr event signature invalid');
    }

    console.log(`[finish] nostr event verified id=${ev.id.slice(0, 12)}…, publishing to relays…`);
    const t0 = Date.now();
    const publishResult = await publishEventToRelays(rec.id, ev);
    const ms = Date.now() - t0;
    console.log(
      `[finish] relays done in ${ms}ms — ok: [${publishResult.successfulRelays.join(', ') || '∅'}], fail: ${publishResult.failedRelays.length}`
    );
    for (const f of publishResult.failedRelays) {
      console.warn(`[finish]   ✗ ${f.url}: ${f.reason}`);
    }
    if (publishResult.successfulRelays.length > 0) {
      nostrEventId = ev.id;
      nostrPublishedAt = new Date();
    }
  } else {
    console.log('[finish] no signedNostrEvent on body — skipping relay publish');
  }

  const [updated] = await db
    .update(recordings)
    .set({
      status: 'saved',
      mediaSha256: body.mediaSha256,
      ...(body.durationSeconds !== undefined ? { durationSeconds: body.durationSeconds } : {}),
      ...(nostrEventId ? { nostrEventId, nostrPublishedAt } : {}),
    })
    .where(eq(recordings.id, rec.id))
    .returning();

  console.log(
    `[finish] DB updated id=${rec.id} status=saved nostr=${nostrEventId ? 'published' : 'none'}`
  );

  runAiCheck(rec.id).catch(() => {});

  res.json({ recording: decorate(updated), nostrPublished: !!nostrEventId });
});
