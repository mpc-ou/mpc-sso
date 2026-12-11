import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { createAuth, ISSUER_PATH } from './auth';
import type { Bindings } from './env';
import { admin } from './routes/admin';

const app = new Hono<{ Bindings: Bindings }>();
app.use('*', logger());

app.get('/health', (c) => c.json({ ok: true }));

app.route('/api/admin', admin);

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

export default app;
