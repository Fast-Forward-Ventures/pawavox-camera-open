import { env } from '../env.js';
import { HttpError } from '../middleware/error.js';

export type PawavoxOrg = {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  visibility?: 'public' | 'private';
  avatarHex?: string | null;
  avatarInitial?: string | null;
};

export type PawavoxFeedback = {
  id: string;
  organizationId: string;
  status: string;
};

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const url = `${env.PAWAVOX_BASE_URL.replace(/\/+$/, '')}${path}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), env.PAWAVOX_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: init.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.PAWAVOX_INTERNAL_TOKEN}`,
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: ctrl.signal,
    });

    const text = await res.text();
    const parsed = text ? safeJson(text) : null;

    if (!res.ok) {
      const message =
        parsed && typeof parsed === 'object' && parsed && 'error' in parsed
          ? String((parsed as { error: unknown }).error)
          : `pawavox ${res.status}`;
      throw new HttpError(res.status >= 500 ? 502 : res.status, res.status >= 500 ? `pawavox: ${message}` : message);
    }

    return parsed as T;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const e = err as Error;
    if (e.name === 'AbortError') {
      throw new HttpError(504, 'pawavox: timeout');
    }
    throw new HttpError(502, `pawavox: ${e.message ?? 'unreachable'}`);
  } finally {
    clearTimeout(timer);
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export const pawavox = {
  listDeviceOrgs(npubHex: string, registeredAt?: Date): Promise<{ organizations: PawavoxOrg[] }> {
    const query = registeredAt ? `?registeredAt=${encodeURIComponent(registeredAt.toISOString())}` : '';
    return call(`/api/internal/devices/${encodeURIComponent(npubHex)}/orgs${query}`);
  },

  joinOrg(npubHex: string, token: string): Promise<{ organization: PawavoxOrg }> {
    return call(`/api/internal/devices/${encodeURIComponent(npubHex)}/join`, {
      method: 'POST',
      body: { token },
    });
  },

  leaveOrg(npubHex: string, orgId: string): Promise<void> {
    return call(
      `/api/internal/devices/${encodeURIComponent(npubHex)}/orgs/${encodeURIComponent(orgId)}`,
      { method: 'DELETE' }
    );
  },

  createReport(orgId: string, payload: {
    deviceNpub: string;
    recordingId: string;
    mediaType: 'AUDIO' | 'VIDEO';
    videoUrl?: string;
    audioUrl?: string;
    durationSeconds: number;
    locationLabel?: string;
    capturedAt: string;
    mediaSha256?: string;
    analysis?: {
      language?: string | null;
      languageName?: string | null;
      transcriptOriginal?: string | null;
      transcriptEnglish?: string | null;
      incidentSummary?: string | null;
      incidentType?: string | null;
      incidentSeverity?: string | null;
      keyEvents?: string[];
      entitiesObserved?: string[];
      claimedFacts?: string[];
      topics?: string[];
      urgency?: string | null;
      emotionalTone?: string | null;
      riskToReporter?: string | null;
      corroborationNeeded?: string[];
      sentiment?: string | null;
      sentimentScore?: number | null;
      visualObservations?: string | null;
      onScreenContent?: string | null;
      audioVisualMismatch?: string | null;
      videoAnalysisModel?: string | null;
    };
    aiCheck?: {
      verdict: string | null;
      aiScore: number | null;
      deepfakeScore: number | null;
      source: string | null;
      provider: string | null;
      checkedAt: string;
    };
  }): Promise<{ feedback: PawavoxFeedback }> {
    return call(`/api/internal/orgs/${encodeURIComponent(orgId)}/reports`, {
      method: 'POST',
      body: payload,
    });
  },
};
