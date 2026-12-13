import { Hono } from 'hono';
import { createDb } from '../auth';
import type { Bindings } from '../env';
import { revokeIneligible, syncFromPortal, upsertMembers, verifySignature, type PortalMember } from '../services/portal';

export const webhook = new Hono<{ Bindings: Bindings }>();

/** Portal → SSO. Ký HMAC; at-least-once nên phải idempotent (upsert có kiểm tra updatedAt). */
webhook.post('/', async (c) => {
  const secret = c.env.PORTAL_WEBHOOK_SECRET;
  if (!secret) return c.json({ error: 'webhook_not_configured' }, 503);
  const raw = await c.req.text();
  if (!(await verifySignature(secret, raw, c.req.header('X-Portal-Signature')))) return c.json({ error: 'bad_signature' }, 401);

  let evt: { type: string; data?: { member?: PortalMember } };
  try { evt = JSON.parse(raw); } catch { return c.json({ error: 'bad_json' }, 400); }
  const db = createDb(c.env);

  if (evt.type === 'ping') return c.json({ ok: true });
  if (evt.type === 'directory.changed') {
    c.executionCtx.waitUntil(syncFromPortal(c.env, db, 'full', 'webhook').catch((e) => console.error('sync', e)));
    return c.json({ ok: true, queued: 'full-sync' }, 202);
  }
  if ((evt.type === 'member.created' || evt.type === 'member.updated') && evt.data?.member) {
    await upsertMembers(db, [evt.data.member]);
    await revokeIneligible(c.env, db);
    return c.json({ ok: true });
  }
  return c.json({ ok: true, ignored: evt.type });
});
