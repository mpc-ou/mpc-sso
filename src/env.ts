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
  /** Gốc URL của Portal, vd https://portal.mpclub.dev */
  PORTAL_URL?: string;
  /** Client ID của ứng dụng SSO ở Portal (Cài đặt → Ứng dụng & API, cột "Client ID") */
  PORTAL_CLIENT_ID?: string;
  /** Client Secret (khoá `cpk_…`) — đổi lấy access token qua /api/oauth/token */
  PORTAL_CLIENT_SECRET?: string;
  /** Bí mật ký webhook `whsec_…` */
  PORTAL_WEBHOOK_SECRET?: string;
}

export const list = (v: string | undefined) =>
  (v ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
