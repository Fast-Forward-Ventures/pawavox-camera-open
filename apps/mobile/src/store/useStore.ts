import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { File } from 'expo-file-system';
import NetInfo from '@react-native-community/netinfo';
import { api, ApiError, getApiBase } from '../lib/api';
import { buildNip98Header } from '../lib/nip98';
import { buildAndSignKind1063 } from '../lib/nostr-event';
import { getRecoveryPhraseSetUp, setRecoveryPhraseSetUp } from '../lib/identity';
import { fileStorage } from '../lib/persistStorage';
import { deleteMedia } from '../lib/mediaStore';
import { uploadFullFile } from '../lib/upload';
import { err, log, warn } from '../lib/log';

export type RecordingStatus = 'saving' | 'saved' | 'offline' | 'error';

export type Recording = {
  id: string;
  title: string;
  location: string;
  timeAgo: string;
  status: RecordingStatus;
  duration: string;
  durationSec: number;
  type: 'video' | 'photo' | 'audio';
  sizeMB: number;
  sharedWith?: string;
  uri?: string;
  capturedAt?: string;
  locationLabel?: string | null;
  uploaded?: boolean;
  nostrEventId?: string | null;
  nostrNjumpUrl?: string | null;
  transcriptOriginal?: string | null;
  transcriptEnglish?: string | null;
  language?: string | null;
  languageName?: string | null;
  incidentSummary?: string | null;
  incidentType?: string | null;
  incidentSeverity?: string | null;
  urgency?: string | null;
  emotionalTone?: string | null;
  topics?: string[];
  keyEvents?: string[];
  riskToReporter?: string | null;
  aiAnalyzedAt?: string | null;
};

export type Organisation = {
  id: string;
  name: string;
  subtitle: string;
  initial: string;
  avatarColor: string;
};

export type RecordingShare = {
  id: string;
  orgId: string;
  orgName?: string | null;
  orgSlug?: string | null;
  pawavoxFeedbackId?: string | null;
  status: 'submitted' | 'failed' | 'revoked';
  submittedAt: string;
  revokedAt: string | null;
  error: string | null;
};

type ServerRecording = {
  id: string;
  type: 'video' | 'photo' | 'audio';
  status: 'pending' | 'saving' | 'saved' | 'failed';
  title: string | null;
  capturedAt: string;
  durationSeconds: number;
  sizeBytes: string | number;
  locationLabel: string | null;
  nostrEventId?: string | null;
  nostrNjumpUrl?: string | null;
  transcriptOriginal?: string | null;
  transcriptEnglish?: string | null;
  language?: string | null;
  languageName?: string | null;
  incidentSummary?: string | null;
  incidentType?: string | null;
  incidentSeverity?: string | null;
  urgency?: string | null;
  emotionalTone?: string | null;
  topics?: string[] | null;
  keyEvents?: string[] | null;
  riskToReporter?: string | null;
  aiAnalyzedAt?: string | null;
};

type ServerOrg = {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  visibility?: 'public' | 'private';
  avatarHex?: string | null;
  avatarInitial?: string | null;
};

interface Store {
  recordings: Recording[];
  organisations: Organisation[];
  recoveryPhraseSetUp: boolean;
  captureLocationEnabled: boolean;
  stealthModeEnabled: boolean;
  stealthActive: boolean;
  loadingOrgs: boolean;
  loadingRecordings: boolean;
  apiReachable: boolean;
  isOnline: boolean;

  addRecording: (r: Recording) => void;
  markRecoveryPhraseSetUp: () => Promise<void>;
  hydrateRecoveryFlag: () => Promise<void>;
  setStealthActive: (active: boolean) => void;
  toggleLocation: () => void;
  toggleStealth: () => void;

  refreshOrgs: () => Promise<void>;
  refreshRecordings: () => Promise<void>;
  joinOrgByToken: (token: string) => Promise<Organisation>;
  leaveOrg: (orgId: string) => Promise<{ ok: boolean; error?: string }>;
  shareRecording: (recordingId: string, orgIds: string[]) => Promise<{ ok: boolean; error?: string }>;
  listRecordingShares: (recordingId: string) => Promise<RecordingShare[]>;
  createServerRecording: (input: {
    type: 'video' | 'photo' | 'audio';
    capturedAt: string;
    durationSeconds: number;
    locationLabel?: string;
  }) => Promise<string | null>;
  renameRecording: (id: string, title: string) => Promise<{ ok: boolean; error?: string }>;
  deleteRecording: (id: string) => Promise<{ ok: boolean; error?: string }>;
  finishServerRecording: (
    id: string,
    args: {
      mediaSha256: string;
      durationSeconds: number;
      type: 'video' | 'photo' | 'audio';
      sizeBytes: number;
      capturedAt: Date;
      locationLabel?: string | null;
    }
  ) => Promise<void>;
  transcribeRecording: (
    id: string,
    uri: string,
    type: 'video' | 'photo' | 'audio'
  ) => Promise<{ ok: boolean; transcript?: string; error?: string }>;
  initConnectivity: () => () => void;
  setRecordingUploaded: (id: string, patch: Partial<Recording>) => void;
  syncRecording: (localId: string) => Promise<void>;
  requeueStuck: () => void;
  syncPending: () => Promise<void>;
}

const syncing = new Set<string>();

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diffMs / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function mapServerRecording(r: ServerRecording): Recording {
  const sizeBytes = typeof r.sizeBytes === 'string' ? Number(r.sizeBytes) : r.sizeBytes;
  return {
    id: r.id,
    title: r.title ?? 'Untitled recording',
    location: r.locationLabel ?? '—',
    timeAgo: timeAgo(r.capturedAt),
    status: r.status === 'saved' ? 'saved' : r.status === 'saving' || r.status === 'pending' ? 'saving' : 'error',
    duration: fmtDuration(r.durationSeconds),
    durationSec: r.durationSeconds,
    type: r.type,
    sizeMB: sizeBytes ? +(sizeBytes / 1_000_000).toFixed(1) : 0,
    capturedAt: r.capturedAt,
    locationLabel: r.locationLabel ?? null,
    uploaded: r.status === 'saved',
    nostrEventId: r.nostrEventId ?? null,
    nostrNjumpUrl: r.nostrNjumpUrl ?? null,
    transcriptOriginal: r.transcriptOriginal ?? null,
    transcriptEnglish: r.transcriptEnglish ?? null,
    language: r.language ?? null,
    languageName: r.languageName ?? null,
    incidentSummary: r.incidentSummary ?? null,
    incidentType: r.incidentType ?? null,
    incidentSeverity: r.incidentSeverity ?? null,
    urgency: r.urgency ?? null,
    emotionalTone: r.emotionalTone ?? null,
    topics: r.topics ?? [],
    keyEvents: r.keyEvents ?? [],
    riskToReporter: r.riskToReporter ?? null,
    aiAnalyzedAt: r.aiAnalyzedAt ?? null,
  };
}

function mergeRecordings(local: Recording[], server: Recording[]): Recording[] {
  const localById = new Map(local.map((r) => [r.id, r]));
  const merged = server.map((srv) => {
    const prev = localById.get(srv.id);
    if (!prev) return srv;
    return {
      ...srv,
      uri: prev.uri ?? srv.uri,
      sharedWith: prev.sharedWith ?? srv.sharedWith,
      uploaded: srv.status === 'saved' ? true : prev.uploaded ?? false,
    };
  });
  const serverIds = new Set(server.map((r) => r.id));
  const localOnly = local.filter((r) => r.id.startsWith('r-') && !serverIds.has(r.id));
  return [...localOnly, ...merged];
}

const PALETTE = ['#FFD700', '#7CFFB2', '#A8A8A8', '#3A3A3A', '#FF6B6B'];
function colorFor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

function mapServerOrg(o: ServerOrg): Organisation {
  return {
    id: o.id,
    name: o.name,
    subtitle: o.description ?? (o.visibility === 'public' ? 'Public, anyone can submit' : 'Private'),
    initial: o.avatarInitial ?? o.name.slice(0, 1).toUpperCase(),
    avatarColor: o.avatarHex ?? colorFor(o.id),
  };
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      recordings: [],
  organisations: [],
  recoveryPhraseSetUp: false,
  captureLocationEnabled: true,
  stealthModeEnabled: false,
  stealthActive: false,
  loadingOrgs: false,
  loadingRecordings: false,
  apiReachable: true,
  isOnline: true,

  addRecording: (r) => set((s) => ({ recordings: [r, ...s.recordings] })),
  markRecoveryPhraseSetUp: async () => {
    set({ recoveryPhraseSetUp: true });
    await setRecoveryPhraseSetUp(true);
  },
  hydrateRecoveryFlag: async () => {
    const local = await getRecoveryPhraseSetUp();
    if (local) {
      set({ recoveryPhraseSetUp: true });
      return;
    }
    try {
      const { device } = await api<{ device: { recoveryPhraseSetUp?: boolean } }>(
        '/v1/devices/me'
      );
      if (device.recoveryPhraseSetUp) {
        set({ recoveryPhraseSetUp: true });
        await setRecoveryPhraseSetUp(true);
      }
    } catch {}
  },
  toggleLocation: () => set((s) => ({ captureLocationEnabled: !s.captureLocationEnabled })),
  toggleStealth: () => set((s) => ({ stealthModeEnabled: !s.stealthModeEnabled })),
  setStealthActive: (active) => set({ stealthActive: active }),

  refreshOrgs: async () => {
    set({ loadingOrgs: true });
    try {
      const { organizations } = await api<{ organizations: ServerOrg[] }>('/v1/orgs/me');
      set({
        organisations: organizations.map(mapServerOrg),
        apiReachable: true,
        loadingOrgs: false,
      });
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      set({ apiReachable: status !== 0 && status < 500, loadingOrgs: false });
    }
  },

  refreshRecordings: async () => {
    set({ loadingRecordings: true });
    try {
      const { recordings } = await api<{ recordings: ServerRecording[] }>('/v1/recordings');
      const mapped = recordings.map(mapServerRecording);
      set((s) => ({
        recordings: mergeRecordings(s.recordings, mapped),
        loadingRecordings: false,
        apiReachable: true,
      }));
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      set({ apiReachable: status !== 0 && status < 500, loadingRecordings: false });
    }
  },

  joinOrgByToken: async (token) => {
    const { organization } = await api<{ organization: ServerOrg }>('/v1/orgs/join', {
      method: 'POST',
      body: { token },
    });
    const mapped = mapServerOrg(organization);
    set((s) => {
      const exists = s.organisations.some((o) => o.id === mapped.id);
      return { organisations: exists ? s.organisations : [...s.organisations, mapped] };
    });
    return mapped;
  },

  leaveOrg: async (orgId) => {
    try {
      await api(`/v1/orgs/${orgId}`, { method: 'DELETE' });
      set((s) => ({ organisations: s.organisations.filter((o) => o.id !== orgId) }));
      log('orgs', `left org ${orgId}`);
      return { ok: true };
    } catch (e) {
      err('orgs', 'leave failed', e);
      return { ok: false, error: (e as Error).message };
    }
  },

  listRecordingShares: async (recordingId) => {
    if (recordingId.startsWith('r-')) return [];
    try {
      const { shares } = await api<{ shares: RecordingShare[] }>(
        `/v1/share/recordings/${recordingId}`
      );
      return shares;
    } catch {
      return [];
    }
  },

  shareRecording: async (recordingId, orgIds) => {
    if (recordingId.startsWith('r-')) {
      return {
        ok: false,
        error: 'Recording is still saving — try again in a few seconds',
      };
    }
    try {
      await api('/v1/share', { method: 'POST', body: { recordingId, orgIds } });
      const orgNames = get()
        .organisations.filter((o) => orgIds.includes(o.id))
        .map((o) => o.name);
      if (orgNames.length > 0) {
        set((s) => ({
          recordings: s.recordings.map((r) =>
            r.id === recordingId ? { ...r, sharedWith: orgNames.join(', ') } : r
          ),
        }));
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },

  createServerRecording: async (input) => {
    try {
      const res = await api<{ recording: ServerRecording }>('/v1/recordings', {
        method: 'POST',
        body: {
          type: input.type,
          capturedAt: input.capturedAt,
          durationSeconds: input.durationSeconds,
          locationLabel: input.locationLabel,
        },
      });
      return res.recording.id;
    } catch {
      return null;
    }
  },

  renameRecording: async (id, title) => {
    if (id.startsWith('r-')) {
      set((s) => ({
        recordings: s.recordings.map((r) => (r.id === id ? { ...r, title } : r)),
      }));
      return { ok: true };
    }
    try {
      await api(`/v1/recordings/${id}`, { method: 'PATCH', body: { title } });
      set((s) => ({
        recordings: s.recordings.map((r) => (r.id === id ? { ...r, title } : r)),
      }));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },

  deleteRecording: async (id) => {
    const localUri = get().recordings.find((r) => r.id === id)?.uri;
    if (id.startsWith('r-')) {
      deleteMedia(localUri);
      set((s) => ({ recordings: s.recordings.filter((r) => r.id !== id) }));
      return { ok: true };
    }
    try {
      await api(`/v1/recordings/${id}`, { method: 'DELETE' });
      deleteMedia(localUri);
      set((s) => ({ recordings: s.recordings.filter((r) => r.id !== id) }));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },

  finishServerRecording: async (id, args) => {
    try {
      const mime =
        args.type === 'video' ? 'video/mp4' : args.type === 'audio' ? 'audio/m4a' : 'image/jpeg';
      const signedEvent = await buildAndSignKind1063({
        recordingId: id,
        mediaSha256: args.mediaSha256,
        mime,
        sizeBytes: args.sizeBytes,
        durationSeconds: args.durationSeconds,
        capturedAt: args.capturedAt,
        locationLabel: args.locationLabel,
      });
      await api(`/v1/recordings/${id}/finish`, {
        method: 'POST',
        body: {
          mediaSha256: args.mediaSha256,
          durationSeconds: args.durationSeconds,
          signedNostrEvent: signedEvent,
        },
      });
    } catch {}
  },

  transcribeRecording: async (id, uri, type) => {
    if (type === 'photo') {
      return { ok: false, error: 'Photos have no audio to transcribe' };
    }
    if (id.startsWith('r-')) {
      return { ok: false, error: 'Local-only recording, not on server' };
    }

    const t0 = Date.now();
    log('transcribe', `begin id=${id} type=${type} uri=${uri}`);

    let bytes: Uint8Array;
    try {
      const file = new File(uri);
      const buf = await file.arrayBuffer();
      bytes = new Uint8Array(buf);
    } catch (e) {
      err('transcribe', 'failed to read local file', e);
      return { ok: false, error: (e as Error).message };
    }

    if (bytes.byteLength === 0) {
      warn('transcribe', 'empty audio file, skipping');
      return { ok: false, error: 'Empty audio file' };
    }

    const mime = type === 'video' ? 'video/mp4' : 'audio/m4a';
    const url = `${getApiBase()}/v1/recordings/${id}/transcribe`;

    let auth: string;
    try {
      auth = await buildNip98Header({ url, method: 'POST', body: bytes });
    } catch (e) {
      err('transcribe', 'NIP-98 sign failed', e);
      return { ok: false, error: (e as Error).message };
    }

    log('transcribe', `POST ${url} bytes=${bytes.byteLength} mime=${mime}`);

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: auth,
          'Content-Type': mime,
          Accept: 'application/json',
        },
        body: bytes as BodyInit,
      });
    } catch (e) {
      err('transcribe', 'network error', e);
      return { ok: false, error: (e as Error).message };
    }

    const text = await res.text();
    if (!res.ok) {
      warn('transcribe', `server ${res.status}: ${text}`);
      return { ok: false, error: `Server ${res.status}: ${text}` };
    }

    let parsed: {
      recording?: ServerRecording;
      transcript?: string;
      analyzed?: boolean;
      transcriptionLatencyMs?: number;
      analysisLatencyMs?: number;
    } = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      warn('transcribe', 'response was not JSON');
    }

    log(
      'transcribe',
      `done id=${id} totalMs=${Date.now() - t0} sttMs=${parsed.transcriptionLatencyMs ?? '?'} aiMs=${parsed.analysisLatencyMs ?? '?'} chars=${parsed.transcript?.length ?? 0}`
    );

    if (parsed.recording) {
      const mapped = mapServerRecording(parsed.recording);
      set((s) => ({
        recordings: s.recordings.map((r) =>
          r.id === id
            ? {
                ...r,
                transcriptOriginal: mapped.transcriptOriginal,
                transcriptEnglish: mapped.transcriptEnglish,
                language: mapped.language,
                languageName: mapped.languageName,
                incidentSummary: mapped.incidentSummary,
                incidentType: mapped.incidentType,
                incidentSeverity: mapped.incidentSeverity,
                urgency: mapped.urgency,
                emotionalTone: mapped.emotionalTone,
                topics: mapped.topics,
                keyEvents: mapped.keyEvents,
                riskToReporter: mapped.riskToReporter,
                aiAnalyzedAt: mapped.aiAnalyzedAt,
              }
            : r
        ),
      }));
    }

    return { ok: true, transcript: parsed.transcript };
  },

  initConnectivity: () => {
    const apply = (online: boolean) => {
      const was = get().isOnline;
      set({ isOnline: online });
      if (online && !was) {
        log('sync', 'network reachable again — draining offline queue');
        get().syncPending().catch((e) => err('sync', 'syncPending failed', e));
      }
    };
    NetInfo.fetch()
      .then((s) => apply(!!s.isConnected && s.isInternetReachable !== false))
      .catch(() => {});
    const unsub = NetInfo.addEventListener((s) => {
      apply(!!s.isConnected && s.isInternetReachable !== false);
    });
    return unsub;
  },

  setRecordingUploaded: (id, patch) =>
    set((s) => ({ recordings: s.recordings.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),

  syncRecording: async (localId) => {
    if (syncing.has(localId)) return;
    const rec = get().recordings.find((r) => r.id === localId);
    if (!rec || !rec.uri || rec.uploaded) return;

    syncing.add(localId);
    let currentId = localId;
    const requeue = () =>
      set((s) => ({
        recordings: s.recordings.map((r) => (r.id === currentId ? { ...r, status: 'offline' as const } : r)),
      }));
    log('sync', `syncing ${localId} (${rec.type}, ${rec.durationSec}s)`);
    set((s) => ({
      recordings: s.recordings.map((r) => (r.id === localId ? { ...r, status: 'saving' as const } : r)),
    }));
    try {
      const capturedAtIso = rec.capturedAt ?? new Date().toISOString();

      let serverId = rec.id.startsWith('r-') ? null : rec.id;
      if (!serverId) {
        serverId = await get().createServerRecording({
          type: rec.type,
          capturedAt: capturedAtIso,
          durationSeconds: rec.durationSec,
          locationLabel: rec.locationLabel ?? undefined,
        });
        if (!serverId) {
          requeue();
          return;
        }
        set((s) => ({
          recordings: s.recordings.map((r) => (r.id === localId ? { ...r, id: serverId! } : r)),
        }));
        currentId = serverId;
      }

      const upload = await uploadFullFile(serverId, rec.uri, rec.type);
      if (!upload.ok) {
        warn('sync', `upload failed for ${serverId}: ${upload.error} — keeping queued`);
        requeue();
        return;
      }

      await get().finishServerRecording(serverId, {
        mediaSha256: upload.mediaSha256,
        durationSeconds: rec.durationSec,
        type: rec.type,
        sizeBytes: upload.sizeBytes,
        capturedAt: new Date(capturedAtIso),
        locationLabel: rec.locationLabel ?? null,
      });
      set((s) => ({
        recordings: s.recordings.map((r) =>
          r.id === serverId ? { ...r, status: 'saved' as const, uploaded: true, sizeMB: +(upload.sizeBytes / 1_000_000).toFixed(1) } : r
        ),
      }));

      if (rec.type !== 'photo') await get().transcribeRecording(serverId, rec.uri, rec.type);
      log('sync', `synced ${localId} → ${serverId}`);
    } catch (e) {
      err('sync', `syncRecording ${localId} failed`, e);
      requeue();
    } finally {
      syncing.delete(localId);
    }
  },

  requeueStuck: () =>
    set((s) => ({
      recordings: s.recordings.map((r) =>
        r.status === 'saving' && r.uri && !r.uploaded ? { ...r, status: 'offline' as const } : r
      ),
    })),

  syncPending: async () => {
    const pending = get().recordings.filter(
      (r) =>
        r.uri &&
        !r.uploaded &&
        !syncing.has(r.id) &&
        (r.id.startsWith('r-') || r.status === 'offline' || r.status === 'error')
    );
    if (pending.length === 0) return;
    log('sync', `draining ${pending.length} pending recording(s)`);
    for (const r of pending) {
      await get().syncRecording(r.id);
    }
  },
    }),
    {
      name: 'pawavox-store.json',
      storage: createJSONStorage(() => fileStorage),
      version: 1,
      partialize: (s) => ({ recordings: s.recordings }),
    }
  )
);
