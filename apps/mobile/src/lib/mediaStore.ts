import { Directory, File, Paths } from 'expo-file-system';
import { log, warn } from './log';

const MEDIA_DIRNAME = 'recordings';

function mediaDir(): Directory {
  return new Directory(Paths.document, MEDIA_DIRNAME);
}

export function ensureMediaDir(): Directory {
  const dir = mediaDir();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const extFor = (type: 'video' | 'audio' | 'photo'): string =>
  type === 'video' ? 'mp4' : type === 'audio' ? 'm4a' : 'jpg';

export function persistMedia(
  srcUri: string,
  localId: string,
  type: 'video' | 'audio' | 'photo'
): string {
  try {
    const dir = ensureMediaDir();
    if (srcUri.startsWith(dir.uri)) return srcUri;
    const src = new File(srcUri);
    if (!src.exists) {
      warn('media', `source missing, cannot persist: ${srcUri}`);
      return srcUri;
    }
    const dest = new File(dir, `${localId}.${extFor(type)}`);
    if (dest.exists) dest.delete();
    src.copy(dest);
    log('media', `persisted -> ${dest.uri}`);
    return dest.uri;
  } catch (e) {
    warn('media', `persistMedia failed, keeping cache uri: ${(e as Error).message}`);
    return srcUri;
  }
}

export function deleteMedia(uri?: string | null): void {
  if (!uri) return;
  try {
    const dir = ensureMediaDir();
    if (!uri.startsWith(dir.uri)) return;
    const f = new File(uri);
    if (f.exists) f.delete();
    log('media', `deleted ${uri}`);
  } catch (e) {
    warn('media', `deleteMedia failed: ${(e as Error).message}`);
  }
}

export function mediaExists(uri?: string | null): boolean {
  if (!uri) return false;
  if (!uri.startsWith('file:')) return false;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}
