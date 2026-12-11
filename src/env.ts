export interface Bindings {
  DB: D1Database;
  ASSETS: Fetcher;
  BACKUPS?: R2Bucket;
  BETTER_AUTH_URL: string;
  BETTER_AUTH_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  RESEND_API_KEY?: string;
  MAIL_FROM: string;
  ADMIN_EMAILS: string;
  ALLOWED_EMAIL_DOMAINS: string;
  TRUSTED_ORIGINS: string;
}

export const list = (v: string | undefined) =>
  (v ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
