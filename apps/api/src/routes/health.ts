import { Router } from 'express';
import { pool } from '../db/client.js';
import { redis } from '../redis/client.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  const pg = await pool
    .query('select 1 as ok')
    .then(() => 'ok' as const)
    .catch((e: Error) => `error: ${e.message}` as const);
  const redisOk = await redis
    .ping()
    .then(() => 'ok' as const)
    .catch((e: Error) => `error: ${e.message}` as const);
  const ok = pg === 'ok' && redisOk === 'ok';
  res.status(ok ? 200 : 503).json({ ok, postgres: pg, redis: redisOk });
});
