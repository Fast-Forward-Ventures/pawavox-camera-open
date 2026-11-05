import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/client.js';
import { devices } from '../db/schema.js';
import { eq, sql } from 'drizzle-orm';
import { getAuthNpub, nip98Auth } from '../middleware/auth.js';

export const devicesRouter = Router();

const RegisterBody = z.object({
  label: z.string().min(1).max(64).optional(),
  recoveryPhraseSetUp: z.boolean().optional(),
  metadata: z.record(z.unknown()).optional(),
});

devicesRouter.post('/register', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const body = RegisterBody.parse(req.body ?? {});

  const [row] = await db
    .insert(devices)
    .values({
      npubHex: npub,
      label: body.label,
      recoveryPhraseSetUp: body.recoveryPhraseSetUp ?? false,
      metadata: body.metadata,
    })
    .onConflictDoUpdate({
      target: devices.npubHex,
      set: {
        lastSeenAt: sql`now()`,
        ...(body.label !== undefined ? { label: body.label } : {}),
        ...(body.recoveryPhraseSetUp !== undefined
          ? { recoveryPhraseSetUp: body.recoveryPhraseSetUp }
          : {}),
        ...(body.metadata !== undefined ? { metadata: body.metadata } : {}),
      },
    })
    .returning();

  res.json({ device: row });
});

devicesRouter.get('/me', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const [row] = await db.select().from(devices).where(eq(devices.npubHex, npub));
  if (!row) {
    res.status(404).json({ error: 'Device not registered' });
    return;
  }
  res.json({ device: row });
});
