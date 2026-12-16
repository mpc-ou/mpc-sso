import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin, emailOTP, jwt } from 'better-auth/plugins';
import { oauthProvider } from '@better-auth/oauth-provider';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import * as authSchema from './db/auth-schema';
import * as schema from './db/schema';
import { list, type Bindings } from './env';
import { sendMail } from './services/mailer';
import { isEmailAllowed } from './services/portal';

const FRESH_LOGIN_MS = 2 * 60 * 1000;

export const ISSUER_PATH = '/api/auth';

export function createDb(env: Bindings) {
  return drizzle(env.DB, { schema: { ...authSchema, ...schema } });
}

/** better-auth phải khởi tạo theo request vì binding D1 chỉ có trong request. */
export function createAuth(env: Bindings) {
  const db = createDb(env);
  const domains = list(env.ALLOWED_EMAIL_DOMAINS);
  const admins = list(env.ADMIN_EMAILS);
  const baseURL = env.BETTER_AUTH_URL.replace(/\/$/, '');

  /** Chỉ thành viên Portal (không bị vô hiệu hoá tài khoản) hoặc admin mới được đăng nhập. */
  const assertMember = async (email: string) => {
    if (!(await isEmailAllowed(env, db, email))) throw new APIError('FORBIDDEN', { message: 'NOT_A_MEMBER', code: 'NOT_A_MEMBER' });
  };

  return betterAuth({
    baseURL,
    basePath: ISSUER_PATH,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [baseURL, ...env.TRUSTED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)],
    database: drizzleAdapter(db, { provider: 'sqlite', schema: { ...authSchema, ...schema } }),
    // Dùng id (cuid cũ) khi import; user mới dùng uuid mặc định.
    emailAndPassword: { enabled: false },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
    },
    account: { accountLinking: { enabled: true, trustedProviders: ['google'] } },
    session: { expiresIn: 60 * 60 * 24 * 14 },
    onAPIError: { errorURL: '/error' },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const email = user.email.toLowerCase();
            if (domains.length && !domains.some((d) => email.endsWith('@' + d))) {
              throw new APIError('FORBIDDEN', { message: 'EMAIL_DOMAIN_NOT_ALLOWED', code: 'EMAIL_DOMAIN_NOT_ALLOWED' });
            }
            await assertMember(email);
            return { data: { ...user, email, role: admins.includes(email) ? 'admin' : 'user' } };
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const [u] = await db.select({ email: authSchema.user.email }).from(authSchema.user).where(eq(authSchema.user.id, session.userId)).limit(1);
            if (u) await assertMember(u.email);
          },
          after: async (session, ctx) => {
            const path = ctx?.path ?? '';
            const method = path.includes('email-otp') ? 'email-otp' : path.includes('callback') ? 'google' : 'other';
            await db.insert(schema.loginEvents).values({
              id: crypto.randomUUID(),
              userId: session.userId,
              method,
              ip: session.ipAddress ?? null,
              userAgent: session.userAgent ?? null,
            });
          },
        },
      },
    },
    plugins: [
      jwt({ jwks: { keyPairConfig: { alg: 'ES256' } } }),
      oauthProvider({
        loginPage: '/login',
        consentPage: '/consent',
        scopes: ['openid', 'profile', 'email', 'offline_access'],
        requireOpenId: true,
        allowPublicClientPrelogin: true,
        // Đã có phiên SSO sẵn (vd. Portal logout rồi đăng nhập lại) → hỏi "Tiếp tục với tài khoản này?".
        // Phiên vừa tạo (< 2 phút, tức vừa đăng nhập ở bước trước của chính luồng này) thì không hỏi lại.
        selectAccount: {
          page: '/select-account',
          shouldRedirect: ({ session }) => Date.now() - new Date(session.createdAt).getTime() > FRESH_LOGIN_MS,
        },
        allowInsecureRedirectUri: (url) => url.hostname === 'localhost' || url.hostname === '127.0.0.1',
        customIdTokenClaims: ({ user }) => ({ email: user.email, email_verified: user.emailVerified }),
      }),
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 5,
        async sendVerificationOTP({ email, otp }) {
          await assertMember(email); // không gửi mail cho người ngoài CLB (tiết kiệm hạn mức Resend)
          await sendMail(env, email, `Mã đăng nhập MPC SSO: ${otp}`,
            `<p>Mã đăng nhập của bạn là <b style="font-size:20px">${otp}</b>.</p><p>Mã có hiệu lực 10 phút. Nếu không phải bạn yêu cầu, hãy bỏ qua email này.</p>`);
        },
      }),
      admin({ adminRoles: ['admin'] }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
