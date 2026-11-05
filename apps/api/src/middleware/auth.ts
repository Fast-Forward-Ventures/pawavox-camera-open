import type { Request, Response, NextFunction } from 'express';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { env } from '../env.js';
import { recordNonceOnce } from '../redis/client.js';
import {
  computeEventId,
  getTag,
  verifyEventSignature,
  type SignedNostrEvent,
} from '../lib/nostr.js';

export function nip98Auth() {
  return async function nip98AuthMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Nostr ')) {
      res.status(401).json({ error: 'Missing Nostr authorization header' });
      return;
    }

    const token = header.slice('Nostr '.length).trim();

    let event: SignedNostrEvent;
    try {
      const json = Buffer.from(token, 'base64').toString('utf8');
      event = JSON.parse(json) as SignedNostrEvent;
    } catch {
      res.status(401).json({ error: 'Malformed auth event' });
      return;
    }

    if (
      typeof event !== 'object' ||
      event.kind !== 27235 ||
      typeof event.pubkey !== 'string' ||
      event.pubkey.length !== 64 ||
      typeof event.id !== 'string' ||
      typeof event.sig !== 'string' ||
      typeof event.created_at !== 'number' ||
      !Array.isArray(event.tags)
    ) {
      res.status(401).json({ error: 'Invalid auth event shape' });
      return;
    }

    const expectedId = computeEventId(event);
    if (expectedId !== event.id) {
      res.status(401).json({ error: 'Auth event id mismatch' });
      return;
    }

    if (!verifyEventSignature(event)) {
      res.status(401).json({ error: 'Invalid auth signature' });
      return;
    }

    const methodTag = getTag(event, 'method');
    if (!methodTag || methodTag.toUpperCase() !== req.method.toUpperCase()) {
      res.status(401).json({ error: 'Method tag mismatch' });
      return;
    }

    const urlTag = getTag(event, 'u');
    const fullUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
    if (!urlTag || urlTag !== fullUrl) {
      res.status(401).json({ error: 'URL tag mismatch', expected: fullUrl });
      return;
    }

    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - event.created_at) > env.NIP98_CLOCK_SKEW_SECONDS) {
      res.status(401).json({ error: 'Auth event expired or too far in future' });
      return;
    }

    const payloadTag = getTag(event, 'payload');
    const body = (req as Request & { rawBody?: Buffer }).rawBody;
    if (body && body.length > 0) {
      if (!payloadTag) {
        res.status(401).json({ error: 'Missing payload tag for request with body' });
        return;
      }
      const expectedPayload = bytesToHex(sha256(body));
      if (payloadTag.toLowerCase() !== expectedPayload) {
        res.status(401).json({ error: 'Payload hash mismatch' });
        return;
      }
    }

    const fresh = await recordNonceOnce(event.id, env.NIP98_CLOCK_SKEW_SECONDS * 2);
    if (!fresh) {
      res.status(401).json({ error: 'Auth event already used' });
      return;
    }

    (req as Request & { authNpubHex?: string }).authNpubHex = event.pubkey.toLowerCase();
    next();
  };
}

export function getAuthNpub(req: Request): string {
  const npub = (req as Request & { authNpubHex?: string }).authNpubHex;
  if (!npub) throw new Error('getAuthNpub called outside nip98Auth-protected route');
  return npub;
}
