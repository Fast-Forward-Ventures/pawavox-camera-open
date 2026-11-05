import { Router } from 'express';
import { z } from 'zod';
import { getAuthNpub, nip98Auth } from '../middleware/auth.js';
import { pawavox } from '../lib/pawavox.js';
import { db } from '../db/client.js';
import { devices } from '../db/schema.js';
import { eq } from 'drizzle-orm';

export const orgsRouter = Router();

orgsRouter.get('/me', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const [device] = await db
    .select({ createdAt: devices.createdAt })
    .from(devices)
    .where(eq(devices.npubHex, npub));
  const data = await pawavox.listDeviceOrgs(npub, device?.createdAt);
  res.json(data);
});

const JoinBody = z.object({
  token: z.string().min(8).max(512),
});

orgsRouter.post('/join', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  const { token } = JoinBody.parse(req.body ?? {});
  const data = await pawavox.joinOrg(npub, token);
  res.json(data);
});

orgsRouter.delete('/:orgId', nip98Auth(), async (req, res) => {
  const npub = getAuthNpub(req);
  await pawavox.leaveOrg(npub, req.params.orgId);
  console.log(`[orgs] device ${npub.slice(0, 12)}… left org ${req.params.orgId}`);
  res.status(204).end();
});
