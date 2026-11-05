import { eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { recordings } from '../db/schema.js';
import { env } from '../env.js';
import { fullObjectKey, presignedReadUrl } from './storage.js';
import { syncSharedReports } from './report-sync.js';

export type AiCheckVerdict = 'likely_ai' | 'unclear' | 'no_signs';

type HiveClass = { class: string; value: number };
type HiveFrame = { classes?: HiveClass[] };
type HiveResponse = { output?: HiveFrame[] };

const NON_SOURCE = new Set([
  'ai_generated',
  'not_ai_generated',
  'deepfake',
  'none',
  'inconclusive',
  'inconclusive_video',
  'ai_generated_audio',
  'not_ai_generated_audio',
]);

const AI_THRESHOLD = 0.9;
const UNCLEAR_THRESHOLD = 0.5;
const DEEPFAKE_IMAGE_THRESHOLD = 0.9;
const DEEPFAKE_VIDEO_THRESHOLD = 0.5;

function score(frame: HiveFrame, name: string): number {
  return frame.classes?.find((c) => c.class === name)?.value ?? 0;
}

async function callHive(model: string, mediaUrl: string): Promise<HiveResponse> {
  const res = await fetch(`https://api.thehive.ai/api/v3/${model}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.HIVE_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ input: [{ media_url: mediaUrl }] }),
    signal: AbortSignal.timeout(env.HIVE_TIMEOUT_MS),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Hive ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text) as HiveResponse;
}

export function summarizeHive(response: HiveResponse, type: 'video' | 'photo' | 'audio') {
  const frames = response.output ?? [];
  if (frames.length === 0) throw new Error('Hive returned no frames');

  const isVideo = type === 'video';
  const visualScores = type === 'audio' ? [] : frames.map((f) => score(f, 'ai_generated'));
  const audioScores = type === 'photo' ? [] : frames.map((f) => score(f, 'ai_generated_audio'));
  const deepfakeScores = type === 'audio' ? [] : frames.map((f) => score(f, 'deepfake'));

  const visualScore = Math.max(0, ...visualScores);
  const audioScore = Math.max(0, ...audioScores);
  const aiScore = Math.max(visualScore, audioScore);
  const deepfakeScore = type === 'audio' ? null : Math.max(0, ...deepfakeScores);

  const deepfakeHit = isVideo
    ? deepfakeScores.some((s, i) => s >= DEEPFAKE_VIDEO_THRESHOLD && (deepfakeScores[i + 1] ?? 0) >= DEEPFAKE_VIDEO_THRESHOLD) ||
      deepfakeScores.filter((s) => s >= DEEPFAKE_VIDEO_THRESHOLD).length >= Math.max(1, Math.ceil(frames.length * 0.05))
    : (deepfakeScore ?? 0) >= DEEPFAKE_IMAGE_THRESHOLD;

  const peak = visualScores.length ? frames[visualScores.indexOf(visualScore)] : undefined;
  const source =
    peak?.classes
      ?.filter((c) => !NON_SOURCE.has(c.class))
      .sort((a, b) => b.value - a.value)[0] ?? null;

  const verdict: AiCheckVerdict =
    aiScore >= AI_THRESHOLD || deepfakeHit
      ? 'likely_ai'
      : aiScore >= UNCLEAR_THRESHOLD || (deepfakeScore ?? 0) >= DEEPFAKE_VIDEO_THRESHOLD
        ? 'unclear'
        : 'no_signs';

  return {
    verdict,
    aiScore,
    deepfakeScore,
    source: verdict !== 'no_signs' && visualScore >= audioScore && source && source.value >= 0.5 ? source.class : null,
  };
}

export async function runAiCheck(recordingId: string): Promise<void> {
  if (!env.HIVE_API_KEY) return;

  const [rec] = await db.select().from(recordings).where(eq(recordings.id, recordingId));
  if (!rec || rec.aiCheckedAt) return;

  const ext = rec.type === 'video' ? 'mp4' : rec.type === 'audio' ? 'm4a' : 'jpg';
  const started = Date.now();

  try {
    const url = await presignedReadUrl(fullObjectKey(rec.id, ext));
    const response = await callHive(env.HIVE_MODEL, url);
    const result = summarizeHive(response, rec.type);

    await db
      .update(recordings)
      .set({
        aiCheckVerdict: result.verdict,
        aiCheckScore: result.aiScore,
        aiCheckDeepfakeScore: result.deepfakeScore,
        aiCheckSource: result.source,
        aiCheckProvider: 'hive',
        aiCheckedAt: new Date(),
      })
      .where(eq(recordings.id, rec.id));

    console.log(
      JSON.stringify({
        level: 'info',
        event: 'ai_check_done',
        recordingId: rec.id,
        type: rec.type,
        verdict: result.verdict,
        aiScore: result.aiScore,
        deepfakeScore: result.deepfakeScore,
        ms: Date.now() - started,
      })
    );

    await syncSharedReports(rec.id);
  } catch (err) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'ai_check_failed',
        recordingId: rec.id,
        type: rec.type,
        ms: Date.now() - started,
        error: (err as Error).message,
      })
    );
  }
}
