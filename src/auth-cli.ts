// Chỉ dùng cho `pnpm auth:generate` (sinh schema Drizzle). Không import ở runtime.
import { createAuth } from './auth';
export const auth = createAuth({
  DB: {} as D1Database, ASSETS: {} as Fetcher,
  BETTER_AUTH_URL: 'http://localhost:8787', BETTER_AUTH_SECRET: 'x'.repeat(32),
  GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'x', MAIL_FROM: 'x', ADMIN_EMAILS: '',
  ALLOWED_EMAIL_DOMAINS: '', TRUSTED_ORIGINS: '',
});
