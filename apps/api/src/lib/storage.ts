import { Storage } from '@google-cloud/storage';
import { env } from '../env.js';

let _bucket: ReturnType<Storage['bucket']> | null = null;

function bucket() {
  if (_bucket) return _bucket;

  let storage: Storage;
  if (env.GCS_CREDENTIALS) {
    storage = new Storage({
      projectId: env.GCS_PROJECT_ID,
      credentials: JSON.parse(env.GCS_CREDENTIALS),
    });
  } else if (env.GCS_KEY_FILE) {
    storage = new Storage({ projectId: env.GCS_PROJECT_ID, keyFilename: env.GCS_KEY_FILE });
  } else {
    storage = new Storage({ projectId: env.GCS_PROJECT_ID });
  }
  _bucket = storage.bucket(env.GCS_BUCKET);
  return _bucket;
}

export function recordingPrefix(recordingId: string): string {
  return `recordings/${recordingId}/`;
}

export function fullObjectKey(recordingId: string, extension: string): string {
  const safeExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  return `${recordingPrefix(recordingId)}full.${safeExt}`;
}

export async function presignedUploadUrl(objectKey: string, contentType: string): Promise<string> {
  const [url] = await bucket()
    .file(objectKey)
    .getSignedUrl({
      version: 'v4',
      action: 'write',
      expires: Date.now() + env.GCS_SIGNED_URL_TTL_SECONDS * 1000,
      contentType,
    });
  return url;
}

export async function presignedReadUrl(objectKey: string): Promise<string> {
  const [url] = await bucket()
    .file(objectKey)
    .getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: Date.now() + env.GCS_SIGNED_URL_TTL_SECONDS * 1000,
    });
  return url;
}

export async function objectExists(objectKey: string): Promise<boolean> {
  const [exists] = await bucket().file(objectKey).exists();
  return exists;
}
