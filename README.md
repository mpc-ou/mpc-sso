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

## Đồng bộ thành viên từ Portal
SSO cho phép mọi thành viên từ Portal đăng nhập trừ tài khoản bị vô hiệu hoá (`accountDisabled = true`) (admin trong `ADMIN_EMAILS` luôn được). Danh sách lấy từ Portal:
- Cron mỗi giờ (tăng dần) + 03:30 UTC (toàn bộ); webhook `POST /api/portal/webhook`; nút "Đồng bộ ngay" ở Admin → Đồng bộ Portal.
- Portal sập → dùng bản đồng bộ gần nhất. Danh sách trống (chưa đồng bộ lần nào) → chỉ admin đăng nhập được.
```
# var: PORTAL_URL trong wrangler.jsonc. Secret:
pnpm exec wrangler secret put PORTAL_CLIENT_ID        # Portal → Cài đặt → Ứng dụng & API, cột "Client ID" (ứng dụng có scope directory:read)
pnpm exec wrangler secret put PORTAL_CLIENT_SECRET    # Client Secret (khoá cpk_…); mất thì bấm "Xoay Secret" ở Portal
pnpm exec wrangler secret put PORTAL_WEBHOOK_SECRET   # whsec_… khi thêm webhook trỏ tới https://<sso>/api/portal/webhook
```
Webhook đăng ký 3 sự kiện: `member.created`, `member.updated`, `directory.changed`.
Thử local: `node scripts/mock-portal.mjs` rồi `node scripts/sync-e2e.mjs` (cần `pnpm dev`, và `.dev.vars` có `PORTAL_URL=http://localhost:9911`, `PORTAL_CLIENT_ID=client_test`, `PORTAL_CLIENT_SECRET=cpk_test`, `PORTAL_WEBHOOK_SECRET=whsec_test`, `BETTER_AUTH_URL=http://localhost:8787`).
