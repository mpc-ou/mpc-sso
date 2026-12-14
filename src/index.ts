import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { createAuth, ISSUER_PATH } from './auth';
import type { Bindings } from './env';
import { createDb } from './auth';
import { admin } from './routes/admin';
import { me } from './routes/me';
import { webhook } from './routes/webhook';
import { isEmailAllowed, syncFromPortal } from './services/portal';

const app = new Hono<{ Bindings: Bindings }>();
app.use('*', logger());

app.get('/health', (c) => c.json({ ok: true }));

// Chặn gửi OTP cho email không phải thành viên ngay ở tầng HTTP: hook của better-auth chạy nền nên lỗi bị nuốt,
// người dùng sẽ thấy "đã gửi" mà không có mail. Cũng tiết kiệm hạn mức email.
app.post(`${ISSUER_PATH}/email-otp/send-verification-otp`, async (c, next) => {
  const body: any = await c.req.raw.clone().json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email : '';
  if (email && !(await isEmailAllowed(c.env, createDb(c.env), email))) {
    return c.json({ code: 'NOT_A_MEMBER', message: 'NOT_A_MEMBER' }, 403);
  }
  await next();
});

app.route('/api/admin', admin);
app.route('/api/me', me);
app.route('/api/portal/webhook', webhook);

// OIDC discovery: issuer = BETTER_AUTH_URL + ISSUER_PATH (phải khớp SSO_ISSUER bên Portal).
app.get('/.well-known/openid-configuration', (c) =>
  createAuth(c.env).handler(new Request(new URL(`${ISSUER_PATH}/.well-known/openid-configuration`, c.req.url), c.req.raw)),
);
app.get('/.well-known/oauth-authorization-server', (c) =>
  createAuth(c.env).handler(new Request(new URL(`${ISSUER_PATH}/.well-known/oauth-authorization-server`, c.req.url), c.req.raw)),
);

app.on(['GET', 'POST'], `${ISSUER_PATH}/*`, (c) => createAuth(c.env).handler(c.req.raw));

app.notFound((c) => c.env.ASSETS.fetch(c.req.raw));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'internal_error' }, 500);
});

export default {
  fetch: app.fetch,
  /** Cron: mỗi giờ đồng bộ tăng dần; 03:30 UTC mỗi ngày đồng bộ toàn bộ (lưới an toàn cho webhook bị mất). */
  async scheduled(controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    const mode = controller.cron === '30 3 * * *' ? 'full' : 'incremental';
    ctx.waitUntil(syncFromPortal(env, createDb(env), mode, 'cron').catch((e) => console.error('[cron sync]', e)));
  },
} satisfies ExportedHandler<Bindings>;
