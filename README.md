# MPC SSO

SSO mỏng (chỉ đăng nhập): Hono + better-auth (oauth-provider) + Drizzle trên Cloudflare Workers + D1 (gói free).
Kế hoạch & quyết định: [MIGRATION_PLAN.md](MIGRATION_PLAN.md). Code cũ (NestJS) nằm trong `.backup/`.

## Dev
```
pnpm install
cp .dev.vars.example .dev.vars        # điền secret
pnpm db:migrate:local
pnpm build:web && pnpm dev            # http://localhost:8787  (UI dev: pnpm dev:web)
```
Email OTP khi chưa có `RESEND_API_KEY` sẽ in mã ra log của `wrangler dev`.

## Deploy
```
wrangler d1 create mpc-sso            # điền database_id vào wrangler.jsonc
wrangler secret put BETTER_AUTH_SECRET GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET RESEND_API_KEY
pnpm release
```
Issuer OIDC: `${BETTER_AUTH_URL}/api/auth` — báo bên Portal đặt `SSO_ISSUER` đúng giá trị này.

## DB
`pnpm db:backup [--remote]` · `pnpm db:restore <dir> [--remote] [--force]` · `pnpm db:migrate-legacy --dry-run` · `pnpm db:verify`
Đổi plugin/cấu hình better-auth → `pnpm auth:generate && pnpm db:generate`.
