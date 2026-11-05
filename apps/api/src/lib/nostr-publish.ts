import { SimplePool } from 'nostr-tools';
import { ulid } from 'ulid';
import { db } from '../db/client.js';
import { relayPublishes } from '../db/schema.js';
import { nostrRelays } from '../env.js';
import type { SignedNostrEvent } from './nostr.js';

type PublishResult = {
  successfulRelays: string[];
  failedRelays: Array<{ url: string; reason: string }>;
};

export async function publishEventToRelays(
  recordingId: string,
  event: SignedNostrEvent
): Promise<PublishResult> {
  const pool = new SimplePool();
  const successfulRelays: string[] = [];
  const failedRelays: Array<{ url: string; reason: string }> = [];

  try {
    const results = await Promise.allSettled(
      nostrRelays.map(async (relayUrl) => {
        try {
          const relay = await pool.ensureRelay(relayUrl);
          await relay.publish(event);
          return relayUrl;
        } catch (err) {
          throw new Error(`${relayUrl}: ${(err as Error).message}`);
        }
      })
    );

    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      const url = nostrRelays[i];
      if (r.status === 'fulfilled') {
        successfulRelays.push(url);
      } else {
        const reason = r.reason instanceof Error ? r.reason.message : String(r.reason);
        failedRelays.push({ url, reason });
      }
    }
  } finally {
    try {
      pool.close(nostrRelays);
    } catch {}
  }

  const ledgerRows = [
    ...successfulRelays.map((relayUrl) => ({
      id: ulid(),
      recordingId,
      relayUrl,
      eventId: event.id,
      publishedAt: new Date(),
      failedAt: null,
      error: null,
      attempts: 1,
    })),
    ...failedRelays.map(({ url, reason }) => ({
      id: ulid(),
      recordingId,
      relayUrl: url,
      eventId: event.id,
      publishedAt: null,
      failedAt: new Date(),
      error: reason,
      attempts: 1,
    })),
  ];
  if (ledgerRows.length > 0) {
    await db.insert(relayPublishes).values(ledgerRows);
  }

  return { successfulRelays, failedRelays };
}
