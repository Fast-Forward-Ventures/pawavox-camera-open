import { z } from 'zod';
import 'dotenv/config';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),

  NOSTR_RELAYS: z.string().default('wss://relay.damus.io,wss://nostr.bitcoiner.social,wss://nostr.mom'),

  NIP98_CLOCK_SKEW_SECONDS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_PER_NPUB_PER_MIN: z.coerce.number().int().positive().default(120),

  PAWAVOX_BASE_URL: z.string().url().default('http://localhost:3000'),
  PAWAVOX_INTERNAL_TOKEN: z.string().min(16, 'set a long random secret').default('dev-only-replace-me-with-32-chars-min'),
  PAWAVOX_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),

  PUBLIC_MEDIA_BASE_URL: z.string().url().default('http://localhost:4000'),

  OPENAI_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().default('gpt-4o'),
  ELEVENLABS_API_KEY: z.string().min(1).optional(),
  ELEVENLABS_STT_MODEL: z.string().default('scribe_v1'),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_VIDEO_MODEL: z.string().default('gemini-3.8-flash'),
  TRANSCRIBE_MAX_BYTES: z.coerce.number().int().positive().default(200 * 1024 * 1024),

  HIVE_API_KEY: z.string().min(1).optional(),
  HIVE_MODEL: z.string().default('hive/ai-generated-and-deepfake-content-detection'),
  HIVE_TIMEOUT_MS: z.coerce.number().int().positive().default(120000),

  GCS_PROJECT_ID: z.string().optional(),
  GCS_BUCKET: z.string().default('pawavox-evidence'),
  GCS_CREDENTIALS: z.string().optional(),
  GCS_KEY_FILE: z.string().optional(),
  GCS_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(300),
});

const parsed = Env.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const nostrRelays = env.NOSTR_RELAYS.split(',').map((r) => r.trim()).filter(Boolean);
