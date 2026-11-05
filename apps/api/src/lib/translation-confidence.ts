const DEFAULT_LLM_CONFIDENCE = 0.7;
const DISAGREEMENT_MULTIPLIER = 0.8;

function clamp01(n: number): number {
  if (Number.isNaN(n)) return DEFAULT_LLM_CONFIDENCE;
  return Math.min(1, Math.max(0, n));
}

function normalizeLang(code: string | null | undefined): string | null {
  if (!code) return null;
  const base = code.toLowerCase().split(/[-_]/)[0].trim();
  if (!base) return null;
  if (base === 'pcm') return 'en';
  return base;
}

export interface TranslationConfidenceInput {
  llmConfidence?: number | null;
  transcriptionLang?: string | null;
  detectedLang?: string | null;
}

export interface TranslationConfidenceResult {
  score: number;
  reason: string;
}

export function computeTranslationConfidence(
  input: TranslationConfidenceInput
): TranslationConfidenceResult {
  const baseline =
    input.llmConfidence === null || input.llmConfidence === undefined
      ? DEFAULT_LLM_CONFIDENCE
      : clamp01(input.llmConfidence);

  const a = normalizeLang(input.transcriptionLang);
  const b = normalizeLang(input.detectedLang);
  const langsDisagree = a !== null && b !== null && a !== b;

  let score = baseline;
  let reason: string;

  if (langsDisagree) {
    score = clamp01(baseline * DISAGREEMENT_MULTIPLIER);
    reason = `Model self-rated ${(baseline * 100).toFixed(0)}%, lowered because transcription (${a}) and detected (${b}) languages disagree.`;
  } else {
    reason = `Model self-rated ${(baseline * 100).toFixed(0)}% confident in the translation.`;
  }

  return { score: Math.round(score * 100) / 100, reason };
}
