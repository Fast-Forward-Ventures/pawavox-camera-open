import OpenAI from 'openai';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { GoogleGenAI, Type, type File as GenAIFile } from '@google/genai';
import { env } from '../env.js';

function log(level: 'info' | 'warn' | 'error', event: string, data: Record<string, unknown> = {}) {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      event: `gemini_${event}`,
      ...data,
    })
  );
}

function preview(s: string | null | undefined, max = 200): string | null {
  if (!s) return null;
  const trimmed = s.replace(/\s+/g, ' ').trim();
  return trimmed.length > max ? `${trimmed.slice(0, max)}…` : trimmed;
}

let _client: OpenAI | null = null;

function client(): OpenAI {
  if (_client) return _client;
  if (!env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY not set');
  }
  _client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  return _client;
}

let _eleven: ElevenLabsClient | null = null;

function eleven(): ElevenLabsClient {
  if (_eleven) return _eleven;
  if (!env.ELEVENLABS_API_KEY) {
    throw new Error('ELEVENLABS_API_KEY not set');
  }
  _eleven = new ElevenLabsClient({ apiKey: env.ELEVENLABS_API_KEY });
  return _eleven;
}

export type TranscriptionResult = {
  text: string;
  language: string;
  provider: 'elevenlabs' | 'openai-whisper';
  model: string;
};

export async function transcribeAudio(
  audioBuffer: Buffer,
  mimeType: string
): Promise<TranscriptionResult> {
  if (env.ELEVENLABS_API_KEY) {
    const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType });
    const result = await eleven().speechToText.convert({
      file: blob,
      modelId: env.ELEVENLABS_STT_MODEL as 'scribe_v1' | 'scribe_v2',
    });
    const text = 'text' in result ? result.text : '';
    const languageCode = 'languageCode' in result ? result.languageCode : 'en';
    return {
      text: text || '',
      language: languageCode || 'en',
      provider: 'elevenlabs',
      model: env.ELEVENLABS_STT_MODEL,
    };
  }

  if (env.OPENAI_API_KEY) {
    const ext = mimeType.includes('mp4') || mimeType.includes('m4a')
      ? 'm4a'
      : mimeType.includes('wav')
        ? 'wav'
        : mimeType.includes('webm')
          ? 'webm'
          : 'mp3';
    const file = new File([new Uint8Array(audioBuffer)], `audio.${ext}`, { type: mimeType });
    const result = await client().audio.transcriptions.create({
      file,
      model: 'whisper-1',
      response_format: 'verbose_json',
    });
    return {
      text: result.text ?? '',
      language: (result as { language?: string }).language ?? 'en',
      provider: 'openai-whisper',
      model: 'whisper-1',
    };
  }

  throw new Error('No transcription provider configured (set ELEVENLABS_API_KEY or OPENAI_API_KEY)');
}

export type TranslationSegment = {
  text: string;
  confidence: number;
  note?: string;
};

export function parseTranslationSegments(raw: unknown): TranslationSegment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => {
      const seg = s as { text?: unknown; confidence?: unknown; note?: unknown };
      return {
        text: typeof seg.text === 'string' ? seg.text : '',
        confidence: typeof seg.confidence === 'number' ? seg.confidence : 1,
        note: typeof seg.note === 'string' && seg.note.trim() ? seg.note.trim() : undefined,
      };
    })
    .filter((s) => s.text.length > 0);
}

export type EvidenceAnalysis = {
  language: string;
  languageName: string;
  transcriptEnglish: string;
  translationConfidence: number | null;
  translationConfidenceReason: string | null;
  translationSegments: TranslationSegment[];
  incidentSummary: string;
  incidentType: string;
  incidentSeverity: 'minor' | 'moderate' | 'serious' | 'critical';
  keyEvents: string[];
  entitiesObserved: string[];
  claimedFacts: string[];
  topics: string[];
  urgency: 'low' | 'medium' | 'high' | 'critical';
  emotionalTone: string;
  riskToReporter: 'low' | 'moderate' | 'high' | 'critical';
  corroborationNeeded: string[];
  sentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
  sentimentScore: number;
};

export async function analyzeEvidenceReport(
  transcript: string,
  orgName: string | null,
  locationLabel: string | null,
  capturedAt: string | null
): Promise<EvidenceAnalysis> {
  const audience = orgName ? `submitted to ${orgName}` : 'submitted by a witness';
  const place = locationLabel ? ` from ${locationLabel}` : '';

  const response = await client().chat.completions.create({
    model: env.AI_MODEL,
    messages: [
      {
        role: 'system',
        content: `You analyze first-person evidence recordings ${audience}${place}. The submitter is a witness or participant, not a customer. Do NOT generate NPS, customer-intent, or satisfaction analysis.

Return JSON with these fields exactly:
{
  "language": "ISO 639-1 code of the transcript (en, yo, ha, ig, pcm, etc.)",
  "languageName": "Human-readable name of the language",
  "transcriptEnglish": "If transcript is not English, faithful English translation. If already English, repeat the transcript verbatim.",
  "translationConfidence": "If you translated (non-English transcript), a 0-1 number for how faithfully your English captures the original meaning. null if the transcript was already English.",
  "translationConfidenceReason": "One short sentence on what drove the translation confidence (clear speech, slang/ambiguity, mixed languages, garbled input). null if English.",
  "translationSegments": "If you translated, the English translation split into ordered segments [{text, confidence 0-1, note?}] so uncertain words can be highlighted; concatenating text in order must reproduce transcriptEnglish (>=0.85 confident, 0.5-0.75 loose, <0.5 guessed). CONSISTENCY: if translationConfidence is below 0.8, at least one segment (the uncertain word/phrase) MUST be below 0.75 — never all-confident segments when overall is low. Empty array if English.",
  "incidentSummary": "2-4 sentence neutral, factual English summary of what the witness reports having seen or heard.",
  "incidentType": "Short slug like 'polling-station-irregularity', 'police-action', 'checkpoint-incident', 'protest', 'interview', 'public-meeting', 'infrastructure-failure', 'other'",
  "incidentSeverity": "minor | moderate | serious | critical",
  "keyEvents": ["chronological events the witness observed, each a single concise sentence"],
  "entitiesObserved": ["people, places, organisations, vehicles, identifiable objects mentioned"],
  "claimedFacts": ["specific verifiable claims the witness makes, written as standalone statements"],
  "topics": ["broad themes, 1-3 words each"],
  "urgency": "low | medium | high | critical",
  "emotionalTone": "single word describing the witness' apparent emotional state",
  "riskToReporter": "low | moderate | high | critical",
  "corroborationNeeded": ["short suggestions for verification"],
  "sentiment": "positive | negative | neutral | mixed",
  "sentimentScore": -1 to 1
}

GUIDELINES:
- Stay factual. Do not embellish, interpret motives, or assume facts not stated.
- If the transcript is too short or unclear to populate a field, return an empty string or empty array.
- Severity: minor=routine concern, moderate=irregularity worth following up, serious=potential rights violation or safety issue, critical=imminent harm to life or election integrity.
- riskToReporter: weigh proximity to the incident, whether the reporter identifies themselves, and whether described actors could plausibly retaliate.`,
      },
      { role: 'user', content: `Captured at: ${capturedAt ?? 'unknown'}. Transcript: "${transcript}"` },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.2,
  });

  const raw = JSON.parse(response.choices[0]?.message?.content ?? '{}');
  return {
    language: raw.language || 'en',
    languageName: raw.languageName || 'English',
    transcriptEnglish: raw.transcriptEnglish || transcript,
    translationConfidence: typeof raw.translationConfidence === 'number' ? raw.translationConfidence : null,
    translationConfidenceReason:
      typeof raw.translationConfidenceReason === 'string' && raw.translationConfidenceReason.trim()
        ? raw.translationConfidenceReason.trim()
        : null,
    translationSegments: parseTranslationSegments(raw.translationSegments),
    incidentSummary: raw.incidentSummary || transcript.slice(0, 200),
    incidentType: raw.incidentType || 'other',
    incidentSeverity: raw.incidentSeverity || 'minor',
    keyEvents: Array.isArray(raw.keyEvents) ? raw.keyEvents : [],
    entitiesObserved: Array.isArray(raw.entitiesObserved) ? raw.entitiesObserved : [],
    claimedFacts: Array.isArray(raw.claimedFacts) ? raw.claimedFacts : [],
    topics: Array.isArray(raw.topics) ? raw.topics : [],
    urgency: raw.urgency || 'low',
    emotionalTone: raw.emotionalTone || 'neutral',
    riskToReporter: raw.riskToReporter || 'low',
    corroborationNeeded: Array.isArray(raw.corroborationNeeded) ? raw.corroborationNeeded : [],
    sentiment: raw.sentiment || 'neutral',
    sentimentScore: typeof raw.sentimentScore === 'number' ? raw.sentimentScore : 0,
  };
}

const GEMINI_FILE_API_POLL_INTERVAL_MS = 1000;
const GEMINI_FILE_API_POLL_TIMEOUT_MS = 90_000;

let _gemini: GoogleGenAI | null = null;
function gemini(): GoogleGenAI {
  if (_gemini) return _gemini;
  if (!env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY not set');
  }
  _gemini = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  return _gemini;
}

export type VideoEvidenceAnalysis = EvidenceAnalysis & {
  transcriptOriginal: string;
  visualObservations: string | null;
  onScreenContent: string | null;
  audioVisualMismatch: string | null;
  videoAnalysisModel: string;
  usage?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
};

function buildVideoResponseSchema() {
  return {
    type: Type.OBJECT,
    properties: {
      transcriptOriginal: { type: Type.STRING, description: 'Verbatim transcript of what the witness said, in the language they spoke.' },
      transcriptEnglish: { type: Type.STRING, description: 'English translation; repeat verbatim if already English.' },
      language: { type: Type.STRING, description: 'ISO 639-1 code, e.g. en, yo, pcm, ha, ig, ar.' },
      languageName: { type: Type.STRING },
      translationConfidence: { type: Type.NUMBER, nullable: true, description: '0–1 confidence that transcriptEnglish faithfully captures the original meaning. Null if the witness spoke English (no translation needed).' },
      translationConfidenceReason: { type: Type.STRING, nullable: true, description: 'One short sentence on what drove the translation confidence. Null if English.' },
      translationSegments: {
        type: Type.ARRAY,
        nullable: true,
        description: 'Only when translated: transcriptEnglish split into ordered segments tagged with per-segment confidence so uncertain words can be highlighted. Concatenating segment text IN ORDER must reproduce transcriptEnglish. Null/empty if English.',
        items: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING },
            confidence: { type: Type.NUMBER, description: '0–1; >=0.85 confident, 0.5–0.75 loose, <0.5 guessed.' },
            note: { type: Type.STRING, nullable: true },
          },
          required: ['text', 'confidence'],
        },
      },

      incidentSummary: { type: Type.STRING, description: '2-4 sentence neutral, factual English summary of what the witness reports.' },
      incidentType: { type: Type.STRING, description: "Short slug e.g. 'polling-station-irregularity', 'police-action', 'checkpoint-incident', 'protest', 'interview', 'public-meeting', 'infrastructure-failure', 'other'." },
      incidentSeverity: { type: Type.STRING, enum: ['minor', 'moderate', 'serious', 'critical'] },
      keyEvents: { type: Type.ARRAY, items: { type: Type.STRING } },
      entitiesObserved: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'People, places, organisations, vehicles, identifiable objects — INCLUDING ones only visible in frame and not named in audio.' },
      claimedFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
      topics: { type: Type.ARRAY, items: { type: Type.STRING } },
      urgency: { type: Type.STRING, enum: ['low', 'medium', 'high', 'critical'] },
      emotionalTone: { type: Type.STRING, description: 'Single word describing the witness apparent emotional state, informed by face/body — not just voice.' },
      riskToReporter: { type: Type.STRING, enum: ['low', 'moderate', 'high', 'critical'] },
      corroborationNeeded: { type: Type.ARRAY, items: { type: Type.STRING } },
      sentiment: { type: Type.STRING, enum: ['positive', 'negative', 'neutral', 'mixed'] },
      sentimentScore: { type: Type.NUMBER, description: '-1 to 1.' },

      visualObservations: { type: Type.STRING, nullable: true, description: 'What the camera shows: faces, body language, environment, people/vehicles in frame. Null if camera is covered, dark, or showing nothing useful.' },
      onScreenContent: { type: Type.STRING, nullable: true, description: 'Readable text, signage, vehicle plates (partial is OK), screens, documents held up to camera. Null if nothing readable.' },
      audioVisualMismatch: { type: Type.STRING, nullable: true, description: "If what the witness says contradicts what the camera shows — flag it briefly. e.g. 'witness says calm but visibly trembling', 'says nobody is around but two people visible behind them'. Null if aligned." },
    },
    required: [
      'transcriptOriginal',
      'transcriptEnglish',
      'language',
      'languageName',
      'incidentSummary',
      'incidentType',
      'incidentSeverity',
      'keyEvents',
      'entitiesObserved',
      'claimedFacts',
      'topics',
      'urgency',
      'emotionalTone',
      'riskToReporter',
      'corroborationNeeded',
      'sentiment',
      'sentimentScore',
    ],
  } as const;
}

function buildVideoSystemInstruction(orgName: string | null, locationLabel: string | null, capturedAt: string | null): string {
  const audience = orgName ? `submitted to ${orgName}` : 'submitted by a witness';
  const place = locationLabel ? ` from ${locationLabel}` : '';
  const when = capturedAt ? ` captured at ${capturedAt}` : '';

  return `You analyze first-person VIDEO evidence recordings ${audience}${place}${when}.

You see BOTH the audio (what the witness says) AND the video (their face, hands, the environment, anything they hold up, anything visible behind them).

An audio-only system would lose half the story — the police uniform in the background, the partial vehicle plate, the trembling hands, the second voice off-camera. Don't lose it. Pull every useful signal from both channels.

Critical rules:
- Stay factual. Do NOT embellish, infer motives, or assume facts that aren't shown or stated.
- This is a WITNESS report — do NOT generate NPS / customer-intent / satisfaction analysis. Use the evidence schema.
- entitiesObserved must include things VISIBLE but unnamed (e.g. "white SUV with partial plate LX...", "two men in green uniforms") — that's the whole point of having a camera.
- riskToReporter: weigh proximity, identifiability of the witness, and whether described actors could plausibly retaliate. If they show their own face up close while filming a police checkpoint, that's high.
- If the camera is obscured / dark / pointed at ceiling: say so in visualObservations, set onScreenContent to null. Don't invent.
- audioVisualMismatch is for genuine contradictions, not benign omissions. If everything lines up, null it.
- translationConfidence: if the witness speaks non-English and you translate, set a 0–1 score for how faithfully your English captures the original — lower it for slang, code-switching, ambiguity, or muffled audio — with a one-line translationConfidenceReason. ALSO fill translationSegments: split transcriptEnglish into ordered segments tagged with per-segment confidence (>=0.85 confident, 0.5–0.75 loose, <0.5 guessed) so uncertain words can be highlighted — concatenating them must reproduce transcriptEnglish. CONSISTENCY: if translationConfidence is below 0.8, at least one segment (the uncertain word/phrase) MUST be below 0.75 — never all-confident segments when overall is low. If they speak English, set translationConfidence/translationConfidenceReason to null and translationSegments to an empty list.
- Severity: minor=routine concern, moderate=irregularity worth follow-up, serious=potential rights violation or safety issue, critical=imminent harm to life or election integrity.`;
}

async function geminiWaitForActive(client: GoogleGenAI, fileName: string): Promise<GenAIFile> {
  const start = Date.now();
  let polls = 0;
  while (Date.now() - start < GEMINI_FILE_API_POLL_TIMEOUT_MS) {
    polls += 1;
    const file = await client.files.get({ name: fileName });
    log('info', 'file_poll', { fileName, poll: polls, state: file.state, elapsedMs: Date.now() - start });
    if (file.state === 'ACTIVE') {
      log('info', 'file_active', { fileName, polls, totalWaitMs: Date.now() - start });
      return file;
    }
    if (file.state === 'FAILED') {
      throw new Error(`Gemini File API rejected the upload (state=FAILED, name=${fileName})`);
    }
    await new Promise((r) => setTimeout(r, GEMINI_FILE_API_POLL_INTERVAL_MS));
  }
  throw new Error(`Gemini File API processing timeout after ${GEMINI_FILE_API_POLL_TIMEOUT_MS}ms`);
}

export async function analyzeVideoEvidenceWithGemini(
  videoBuffer: Buffer,
  mimeType: string,
  orgName: string | null,
  locationLabel: string | null,
  capturedAt: string | null
): Promise<VideoEvidenceAnalysis> {
  const overallStart = Date.now();
  const model = env.GEMINI_VIDEO_MODEL;

  log('info', 'analyze_start', {
    model,
    mimeType,
    videoBytes: videoBuffer.length,
    videoMb: +(videoBuffer.length / 1024 / 1024).toFixed(2),
    orgName,
    locationLabel,
    capturedAt,
  });

  const client = gemini();

  const uploadStart = Date.now();
  log('info', 'upload_start', { bytes: videoBuffer.length, mimeType });
  let uploaded: GenAIFile;
  try {
    uploaded = await client.files.upload({
      file: new Blob([new Uint8Array(videoBuffer)], { type: mimeType }),
      config: { mimeType },
    });
  } catch (err) {
    log('error', 'upload_failed', { error: String(err), elapsedMs: Date.now() - uploadStart });
    throw err;
  }
  log('info', 'upload_done', {
    fileName: uploaded.name,
    initialState: uploaded.state,
    sizeBytes: uploaded.sizeBytes,
    elapsedMs: Date.now() - uploadStart,
  });
  if (!uploaded.name) throw new Error('Gemini File API did not return a file name.');

  const fileName = uploaded.name;

  try {
    const active = await geminiWaitForActive(client, fileName);
    if (!active.uri) throw new Error('Gemini file ACTIVE but no URI.');

    const genStart = Date.now();
    log('info', 'generate_start', { model, fileUri: active.uri, fileMimeType: active.mimeType ?? mimeType, temperature: 0.2 });
    let result;
    try {
      result = await client.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              { fileData: { fileUri: active.uri, mimeType: active.mimeType ?? mimeType } },
              { text: 'Analyze this video evidence recording.' },
            ],
          },
        ],
        config: {
          systemInstruction: buildVideoSystemInstruction(orgName, locationLabel, capturedAt),
          responseMimeType: 'application/json',
          responseSchema: buildVideoResponseSchema(),
          temperature: 0.2,
        },
      });
    } catch (err) {
      log('error', 'generate_failed', { error: String(err), elapsedMs: Date.now() - genStart });
      throw err;
    }

    const text = result.text;
    const usage = (result as { usageMetadata?: Record<string, number> }).usageMetadata;
    log('info', 'generate_done', {
      elapsedMs: Date.now() - genStart,
      responseLength: text?.length ?? 0,
      finishReason: (result as { candidates?: Array<{ finishReason?: string }> }).candidates?.[0]?.finishReason,
      promptTokenCount: usage?.promptTokenCount,
      candidatesTokenCount: usage?.candidatesTokenCount,
      totalTokenCount: usage?.totalTokenCount,
    });

    if (!text) throw new Error('Gemini returned an empty response.');

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      log('error', 'json_parse_failed', { error: String(err), rawPreview: preview(text, 300) });
      throw new Error(`Gemini returned non-JSON: ${String(err)}`);
    }

    const transcriptOriginal = String(parsed.transcriptOriginal ?? '').trim();
    if (!transcriptOriginal) {
      log('error', 'missing_transcript', { keys: Object.keys(parsed) });
      throw new Error('Gemini missing transcriptOriginal — bad output.');
    }

    const analysis: VideoEvidenceAnalysis = {
      transcriptOriginal,
      language: String(parsed.language ?? 'en'),
      languageName: String(parsed.languageName ?? 'English'),
      transcriptEnglish: String(parsed.transcriptEnglish ?? transcriptOriginal),
      translationConfidence: typeof parsed.translationConfidence === 'number' ? parsed.translationConfidence : null,
      translationConfidenceReason:
        typeof parsed.translationConfidenceReason === 'string' && parsed.translationConfidenceReason.trim()
          ? parsed.translationConfidenceReason.trim()
          : null,
      translationSegments: parseTranslationSegments(parsed.translationSegments),
      incidentSummary: String(parsed.incidentSummary ?? transcriptOriginal.slice(0, 200)),
      incidentType: String(parsed.incidentType ?? 'other'),
      incidentSeverity: (parsed.incidentSeverity as EvidenceAnalysis['incidentSeverity']) ?? 'minor',
      keyEvents: Array.isArray(parsed.keyEvents) ? parsed.keyEvents.map(String) : [],
      entitiesObserved: Array.isArray(parsed.entitiesObserved) ? parsed.entitiesObserved.map(String) : [],
      claimedFacts: Array.isArray(parsed.claimedFacts) ? parsed.claimedFacts.map(String) : [],
      topics: Array.isArray(parsed.topics) ? parsed.topics.map(String) : [],
      urgency: (parsed.urgency as EvidenceAnalysis['urgency']) ?? 'low',
      emotionalTone: String(parsed.emotionalTone ?? 'neutral'),
      riskToReporter: (parsed.riskToReporter as EvidenceAnalysis['riskToReporter']) ?? 'low',
      corroborationNeeded: Array.isArray(parsed.corroborationNeeded) ? parsed.corroborationNeeded.map(String) : [],
      sentiment: (parsed.sentiment as EvidenceAnalysis['sentiment']) ?? 'neutral',
      sentimentScore: typeof parsed.sentimentScore === 'number' ? parsed.sentimentScore : 0,
      visualObservations:
        typeof parsed.visualObservations === 'string' && parsed.visualObservations.trim()
          ? parsed.visualObservations.trim()
          : null,
      onScreenContent:
        typeof parsed.onScreenContent === 'string' && parsed.onScreenContent.trim()
          ? parsed.onScreenContent.trim()
          : null,
      audioVisualMismatch:
        typeof parsed.audioVisualMismatch === 'string' && parsed.audioVisualMismatch.trim()
          ? parsed.audioVisualMismatch.trim()
          : null,
      videoAnalysisModel: model,
      usage: usage
        ? {
            promptTokenCount: usage.promptTokenCount,
            candidatesTokenCount: usage.candidatesTokenCount,
            totalTokenCount: usage.totalTokenCount,
          }
        : undefined,
    };

    log('info', 'analyze_done', {
      totalMs: Date.now() - overallStart,
      language: analysis.language,
      incidentType: analysis.incidentType,
      incidentSeverity: analysis.incidentSeverity,
      urgency: analysis.urgency,
      riskToReporter: analysis.riskToReporter,
      transcriptLength: transcriptOriginal.length,
      transcriptPreview: preview(transcriptOriginal, 200),
      summaryPreview: preview(analysis.incidentSummary, 200),
      keyEventCount: analysis.keyEvents.length,
      entityCount: analysis.entitiesObserved.length,
      hasVisualObservations: !!analysis.visualObservations,
      visualObservationsPreview: preview(analysis.visualObservations, 200),
      hasOnScreenContent: !!analysis.onScreenContent,
      onScreenContentPreview: preview(analysis.onScreenContent, 200),
      hasAudioVisualMismatch: !!analysis.audioVisualMismatch,
      audioVisualMismatchPreview: preview(analysis.audioVisualMismatch, 200),
    });

    return analysis;
  } finally {
    client.files
      .delete({ name: fileName })
      .then(() => log('info', 'file_deleted', { fileName }))
      .catch((err) => log('warn', 'file_delete_failed', { fileName, error: String(err) }));
  }
}
