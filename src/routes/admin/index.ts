import { zValidator } from '@hono/zod-validator';
import { count, desc, eq, like, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { createAuth, createDb, ISSUER_PATH } from '../../auth';
import * as a from '../../db/auth-schema';
import { loginEvents } from '../../db/schema';
import type { Bindings } from '../../env';
import { requireAdmin } from '../../middleware/admin';
import { getSyncState, syncFromPortal } from '../../services/portal';

export const admin = new Hono<{ Bindings: Bindings; Variables: { adminEmail: string } }>();
admin.use('*', requireAdmin);

const page = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().optional(),
});

admin.get('/me', (c) => c.json({ email: c.get('adminEmail'), issuer: `${c.env.BETTER_AUTH_URL.replace(/\/$/, '')}${ISSUER_PATH}` }));

// ── Users: xem + ban/unban ─────────────────────────────────────────────
admin.get('/users', zValidator('query', page), async (c) => {
  const { page: p, limit, q } = c.req.valid('query');
  const db = createDb(c.env);
  const where = q ? or(like(a.user.email, `%${q}%`), like(a.user.name, `%${q}%`)) : undefined;
  const [rows, [{ total }]] = await Promise.all([
    db.select().from(a.user).where(where).orderBy(desc(a.user.createdAt)).limit(limit).offset((p - 1) * limit),
    db.select({ total: count() }).from(a.user).where(where),
  ]);
  return c.json({ data: rows, total, page: p, limit });
});

admin.post('/users/:id/ban', zValidator('json', z.object({ reason: z.string().max(200).optional() })), async (c) => {
  const id = c.req.param('id');
  const db = createDb(c.env);
  const [u] = await db.select().from(a.user).where(eq(a.user.id, id));
  if (!u) return c.json({ error: 'not_found' }, 404);
  await db.batch([
    db.update(a.user).set({ banned: true, banReason: c.req.valid('json').reason ?? null }).where(eq(a.user.id, id)),
    db.delete(a.session).where(eq(a.session.userId, id)),
    db.delete(a.oauthAccessToken).where(eq(a.oauthAccessToken.userId, id)),
    db.delete(a.oauthRefreshToken).where(eq(a.oauthRefreshToken.userId, id)),
  ]);
  return c.json({ ok: true });
});

admin.post('/users/:id/unban', async (c) => {
  const db = createDb(c.env);
  await db.update(a.user).set({ banned: false, banReason: null, banExpires: null }).where(eq(a.user.id, c.req.param('id')));
  return c.json({ ok: true });
});

// ── Login events ───────────────────────────────────────────────────────
admin.get('/login-events', zValidator('query', page), async (c) => {
  const { page: p, limit } = c.req.valid('query');
  const db = createDb(c.env);
  const [rows, [{ total }]] = await Promise.all([
    db.select({ id: loginEvents.id, userId: loginEvents.userId, email: a.user.email, method: loginEvents.method, result: loginEvents.result, ip: loginEvents.ip, userAgent: loginEvents.userAgent, createdAt: loginEvents.createdAt }).from(loginEvents).leftJoin(a.user, eq(a.user.id, loginEvents.userId)).orderBy(desc(loginEvents.createdAt)).limit(limit).offset((p - 1) * limit),
    db.select({ total: count() }).from(loginEvents),
  ]);
  return c.json({ data: rows, total, page: p, limit });
});

// ── OIDC clients: dùng API của oauth-provider (admin đã xác thực ở trên) ──
const clientBody = z.object({
  name: z.string().min(1).max(100),
  redirectUris: z.array(z.string().url()).min(1),
  scope: z.string().default('openid profile email'),
  skipConsent: z.boolean().default(false),
  confidential: z.boolean().default(true),
});

admin.get('/clients', async (c) => {
  const db = createDb(c.env);
  const rows = await db.select().from(a.oauthClient).orderBy(desc(a.oauthClient.createdAt));
  return c.json({ data: rows.map(({ clientSecret: _s, ...r }) => r) });
});

admin.post('/clients', zValidator('json', clientBody), async (c) => {
  const b = c.req.valid('json');
  const auth = createAuth(c.env);
  // Gọi nội bộ với session của admin. Secret chỉ trả về MỘT lần.
  const created = await auth.api.adminCreateOAuthClient({
    headers: c.req.raw.headers,
    body: {
      client_name: b.name,
      redirect_uris: b.redirectUris,
      scope: b.scope,
      skip_consent: b.skipConsent,
      token_endpoint_auth_method: b.confidential ? 'client_secret_basic' : 'none',
      require_pkce: true,
    },
  });
  return c.json(created, 201);
});

admin.delete('/clients/:clientId', async (c) => {
  const db = createDb(c.env);
  await db.delete(a.oauthClient).where(eq(a.oauthClient.clientId, c.req.param('clientId')));
  return c.json({ ok: true });
});

// ── Đồng bộ thành viên từ Portal ───────────────────────────────────────
admin.get('/sync', async (c) => c.json(await getSyncState(createDb(c.env))));

admin.post('/sync', async (c) => {
  const db = createDb(c.env);
  try {
    const r = await syncFromPortal(c.env, db, 'full', 'admin');
    return c.json({ ok: true, ...r, state: await getSyncState(db) });
  } catch (e: any) {
    return c.json({ error: 'sync_failed', message: String(e.message ?? e) }, 502);
  }
});
