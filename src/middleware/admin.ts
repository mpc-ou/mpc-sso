import { createMiddleware } from 'hono/factory';
import { createAuth } from '../auth';
import { list, type Bindings } from '../env';

type Vars = { adminEmail: string };

/** Chỉ email ∈ ADMIN_EMAILS (và đã xác minh) mới vào được admin. */
export const requireAdmin = createMiddleware<{ Bindings: Bindings; Variables: Vars }>(async (c, next) => {
  const session = await createAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: 'unauthenticated' }, 401);
  const email = session.user.email.toLowerCase();
  if (!session.user.emailVerified || !list(c.env.ADMIN_EMAILS).includes(email)) {
    return c.json({ error: 'forbidden' }, 403);
  }
  c.set('adminEmail', email);
  await next();
});
