import { File } from 'expo-file-system';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { api } from './api';
import { log, warn, err } from './log';

export type UploadResult = {
  ok: boolean;
  mediaSha256: string;
  sizeBytes: number;
  bytes: Uint8Array;
  error?: string;
};

async function hashWithYield(bytes: Uint8Array): Promise<string> {
  const CHUNK = 1 << 20;
  const hasher = sha256.create();
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    hasher.update(bytes.subarray(offset, Math.min(offset + CHUNK, bytes.length)));
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return bytesToHex(hasher.digest());
}

const extFor = (type: 'video' | 'audio' | 'photo'): string =>
  type === 'video' ? 'mp4' : type === 'audio' ? 'm4a' : 'jpg';

const mimeFor = (type: 'video' | 'audio' | 'photo'): string =>
  type === 'video' ? 'video/mp4' : type === 'audio' ? 'audio/m4a' : 'image/jpeg';

export async function uploadFullFile(
  recordingId: string,
  localUri: string,
  type: 'video' | 'audio' | 'photo'
): Promise<UploadResult> {
  const t0 = Date.now();
  log('upload', `begin id=${recordingId} type=${type} uri=${localUri}`);

  let bytes: Uint8Array;
  try {
    const file = new File(localUri);
    const buf = await file.arrayBuffer();
    bytes = new Uint8Array(buf);
  } catch (e) {
    err('upload', 'failed to read local file', e);
    return { ok: false, mediaSha256: '0'.repeat(64), sizeBytes: 0, bytes: new Uint8Array(), error: (e as Error).message };
  }

  if (bytes.byteLength === 0) {
    warn('upload', 'empty file, aborting');
    return { ok: false, mediaSha256: '0'.repeat(64), sizeBytes: 0, bytes, error: 'Empty file' };
  }

  const mediaSha256 = await hashWithYield(bytes);
  log('upload', `hashed bytes=${bytes.byteLength} sha256=${mediaSha256.slice(0, 12)}…`);

  const contentType = mimeFor(type);
  const extension = extFor(type);

  let presigned: { url: string; objectKey: string };
  try {
    presigned = await api(`/v1/recordings/${recordingId}/upload-url`, {
      method: 'POST',
      body: { contentType, extension },
    });
  } catch (e) {
    err('upload', 'failed to get presigned URL', e);
    return { ok: false, mediaSha256, sizeBytes: bytes.byteLength, bytes, error: (e as Error).message };
  }

  log('upload', `PUT presigned URL bytes=${bytes.byteLength}…`);
  let res: Response;
  try {
    res = await fetch(presigned.url, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: bytes as BodyInit,
    });
  } catch (e) {
    err('upload', 'network error during PUT', e);
    return { ok: false, mediaSha256, sizeBytes: bytes.byteLength, bytes, error: (e as Error).message };
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    warn('upload', `GCS PUT failed ${res.status}: ${errText.slice(0, 200)}`);
    return {
      ok: false,
      mediaSha256,
      sizeBytes: bytes.byteLength,
      bytes,
      error: `GCS PUT ${res.status}`,
    };
  }

  log(
    'upload',
    `done id=${recordingId} totalMs=${Date.now() - t0} bytes=${bytes.byteLength} sha=${mediaSha256.slice(0, 12)}…`
  );
  return { ok: true, mediaSha256, sizeBytes: bytes.byteLength, bytes };
}
