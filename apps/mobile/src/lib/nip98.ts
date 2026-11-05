import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, randomBytes } from '@noble/hashes/utils';
import { loadIdentity, signDigest } from './identity';

export async function buildNip98Header(args: {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  body?: string | Uint8Array;
}): Promise<string> {
  const identity = await loadIdentity();
  if (!identity) throw new Error('No identity on device — cannot sign request');

  const tags: string[][] = [
    ['u', args.url],
    ['method', args.method],
    ['nonce', bytesToHex(randomBytes(8))],
  ];

  if (args.body && (typeof args.body === 'string' ? args.body.length : args.body.byteLength) > 0) {
    const bytes =
      typeof args.body === 'string' ? new TextEncoder().encode(args.body) : args.body;
    tags.push(['payload', bytesToHex(sha256(bytes))]);
  }

  const created_at = Math.floor(Date.now() / 1000);
  const base = {
    pubkey: identity.npubHex,
    created_at,
    kind: 27235,
    tags,
    content: '',
  };

  const serialized = JSON.stringify([
    0,
    base.pubkey,
    base.created_at,
    base.kind,
    base.tags,
    base.content,
  ]);
  const idHex = bytesToHex(sha256(new TextEncoder().encode(serialized)));
  const sigHex = await signDigest(idHex);

  const event = { ...base, id: idHex, sig: sigHex };
  const json = JSON.stringify(event);

  const b64 = utf8ToBase64(json);
  return `Nostr ${b64}`;
}

function utf8ToBase64(str: string): string {
  if (typeof btoa === 'function') {
    return btoa(unescape(encodeURIComponent(str)));
  }
  return Buffer.from(str, 'utf8').toString('base64');
}
