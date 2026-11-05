import Redis from 'ioredis';
import { env } from '../env.js';

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
});

redis.on('error', (err) => {
  console.error('[redis]', err.message);
});

export async function recordNonceOnce(eventId: string, ttlSeconds = 600): Promise<boolean> {
  const result = await redis.set(`nip98:${eventId}`, '1', 'EX', ttlSeconds, 'NX');
  return result === 'OK';
}
