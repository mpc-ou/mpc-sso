import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { createAuth, createDb } from '../auth';
import * as a from '../db/auth-schema';
import { loginEvents } from '../db/schema';
import { list, type Bindings } from '../env';

export const me = new Hono<{ Bindings: Bindings }>();

/** Thông tin tài khoản đang đăng nhập: chỉ dữ liệu của chính người dùng (không lộ token). */
me.get('/', async (c) => {
  const s = await createAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (!s) return c.json({ error: 'unauthenticated' }, 401);
  const db = createDb(c.env);
  const uid = s.user.id;

  const [sessions, events, methods, tokens] = await Promise.all([
    db.select({ id: a.session.id, token: a.session.token, ip: a.session.ipAddress, userAgent: a.session.userAgent, createdAt: a.session.createdAt, updatedAt: a.session.updatedAt })
      .from(a.session).where(and(eq(a.session.userId, uid), gt(a.session.expiresAt, new Date()))).orderBy(desc(a.session.updatedAt)),
    db.select({ id: loginEvents.id, method: loginEvents.method, ip: loginEvents.ip, userAgent: loginEvents.userAgent, createdAt: loginEvents.createdAt })
      .from(loginEvents).where(and(eq(loginEvents.userId, uid), eq(loginEvents.result, 'success'))).orderBy(desc(loginEvents.createdAt)).limit(5),
    db.selectDistinct({ method: loginEvents.method }).from(loginEvents).where(eq(loginEvents.userId, uid)),
    // Ứng dụng đã đăng nhập: gom theo client từ các token đã cấp (client first-party không có bản ghi consent).
    db.select({ clientId: a.oauthAccessToken.clientId, name: a.oauthClient.name, lastAt: sql<number>`max(${a.oauthAccessToken.createdAt})` })
      .from(a.oauthAccessToken).innerJoin(a.oauthClient, eq(a.oauthClient.clientId, a.oauthAccessToken.clientId))
      .where(eq(a.oauthAccessToken.userId, uid)).groupBy(a.oauthAccessToken.clientId, a.oauthClient.name),
  ]);

  const email = s.user.email.toLowerCase();
  return c.json({
    user: { id: uid, name: s.user.name, email: s.user.email, image: s.user.image ?? null, emailVerified: s.user.emailVerified },
    isAdmin: !!s.user.emailVerified && list(c.env.ADMIN_EMAILS).includes(email),
    sessions: sessions.map(({ token, ...x }) => ({ ...x, current: token === s.session.token })),
    lastLogins: events,
    methods: methods.map((m) => m.method),
    apps: tokens.map((t) => ({ clientId: t.clientId, name: t.name, lastAt: Number(t.lastAt) })).sort((x, y) => y.lastAt - x.lastAt),
  });
});
