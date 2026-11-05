import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { schnorr } from '@noble/curves/secp256k1';
import { loadIdentity } from './identity';

export type Kind1063Input = {
  recordingId: string;
  mediaSha256: string;
  mime: string;
  sizeBytes: number;
  durationSeconds: number;
  capturedAt: Date;
  locationLabel?: string | null;
  incidentType?: string | null;
};

export type SignedNostrEvent = {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
};

function canonicalId(e: Omit<SignedNostrEvent, 'id' | 'sig'>): string {
  const serialized = JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]);
  return bytesToHex(sha256(new TextEncoder().encode(serialized)));
}

export async function buildAndSignKind1063(input: Kind1063Input): Promise<SignedNostrEvent> {
  const identity = await loadIdentity();
  if (!identity) throw new Error('No identity — cannot sign Nostr event');

  const tags: string[][] = [
    ['x', input.mediaSha256],
    ['m', input.mime],
    ['size', String(input.sizeBytes)],
    ['captured_at', String(Math.floor(input.capturedAt.getTime() / 1000))],
    ['t', 'pawavox-evidence'],
  ];
  if (input.locationLabel) tags.push(['location', input.locationLabel]);
  if (input.incidentType) tags.push(['t', input.incidentType]);

  const content = JSON.stringify({
    recordingId: input.recordingId,
    durationSec: input.durationSeconds,
  });

  const base = {
    pubkey: identity.npubHex,
    created_at: Math.floor(Date.now() / 1000),
    kind: 1063,
    tags,
    content,
  };

  const id = canonicalId(base);
  const sig = bytesToHex(schnorr.sign(hexToBytes(id), hexToBytes(identity.nsecHex)));

  return { ...base, id, sig };
}
