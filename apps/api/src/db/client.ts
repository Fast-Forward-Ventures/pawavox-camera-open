import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { env } from '../env.js';
import * as schema from './schema.js';

function resolveSsl(url: string): false | { rejectUnauthorized: boolean } {
  if (process.env.NODE_ENV === 'production') {
    return { rejectUnauthorized: false };
  }
  const match = url.match(/[?&]sslmode=(\w+)/i);
  if (match) {
    const mode = match[1].toLowerCase();
    if (mode === 'disable' || mode === 'allow') return false;
    return { rejectUnauthorized: mode === 'verify-ca' || mode === 'verify-full' };
  }
  return false;
}

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  ssl: resolveSsl(env.DATABASE_URL),
  max: 10,
  idleTimeoutMillis: 30_000,
});

export const db = drizzle(pool, { schema });
export type DB = typeof db;
