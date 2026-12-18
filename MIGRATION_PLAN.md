# Kế hoạch migrate MPC SSO → Hono + better-auth (oauth-provider) + Drizzle + Cloudflare (free)

> Code cũ (NestJS + Prisma + Passport, deploy Vercel) nằm trong `.backup/`. Dự án mới viết ở thư mục gốc.
>
> **SSO mới chạy hoàn toàn trên Cloudflare (Workers + D1, gói free).** Chữ "Vercel" trong tài liệu này chỉ nói về hệ thống **cũ**, giữ lại ≥ 2 tuần để rollback rồi xoá.
>
> **Bản cập nhật (v2): SSO chỉ còn làm ĐĂNG NHẬP.** Danh bạ thành viên (ban, chức vụ, hồ sơ, Discord…) chuyển hẳn sang **Club Portal**. Xem §0.1 — đây là thay đổi phạm vi lớn so với bản trước, đọc kỹ trước khi làm.

## 0. Mục tiêu

- **SSO mỏng**: chỉ xác thực "người này là ai" (email đã xác minh) và phát token OIDC. Không giữ danh bạ, không quyết quyền trong CLB.
- **Tách phụ thuộc**: SSO không gọi Portal lúc chạy, không giữ bản sao dữ liệu Portal. Portal là *client OIDC* của SSO.
- **Tiện dùng**: một lệnh dev, một lệnh deploy, ít env, không tự viết OIDC (bỏ ~1400 dòng code cũ).
- **Chạy hoàn toàn trên gói free của Cloudflare** (Workers + D1). Có công cụ backup/restore/migrate DB chạy bằng 1 lệnh.

### 0.1 Phạm vi mới (quan trọng)

**Portal** (repo `club-portal`) đã là nguồn sự thật về thành viên: ai, ban nào, chức vụ gì, trạng thái, quyền; **invite-only** (email phải có membership mới vào được). Do đó SSO không cần biết gì về CLB.

| Chức năng ở SSO cũ | Số phận ở bản mới | Ghi chú |
|---|---|---|
| Đăng nhập Google | **Giữ** | Phương thức chính |
| Đăng nhập email + mật khẩu (argon2) | **Bỏ** | Thay bằng **Email OTP / magic link qua Resend**. Giải quyết luôn vấn đề CPU 10 ms của gói free (§10). Người dùng cũ đăng nhập bằng Google hoặc OTP với **cùng email** → tự liên kết. |
| Quên / đặt lại mật khẩu | **Bỏ** | Không còn mật khẩu |
| Phát token OIDC cho client (Portal, các app khác) | **Giữ** (better-auth oauth-provider) | |
| Trang consent | **Giữ, tối giản** | Client "first-party" tin cậy thì bỏ qua consent |
| Admin: CRUD **client OIDC** | **Giữ** | Cần để đăng ký Portal và app khác |
| Admin: danh sách user, **khoá/mở** tài khoản, xem login events | **Giữ, tối giản** | Chỉ đọc + ban/unban |
| Admin: CRUD ban / chức vụ (`departments`, `club_roles`) | **Bỏ** | Do Portal quản lý |
| Profile (họ tên, MSSV, lớp, khoa, SĐT, bio, avatar, khoá hồ sơ), Cloudinary | **Bỏ** | Do Portal quản lý. SSO chỉ giữ `name`, `image` lấy từ Google |
| Liên kết Discord (`connect-discord`) | **Bỏ khỏi SSO** | Portal đã có thẻ Discord ở `/me` |
| API cho Discord bot `/api/users/*` (`X-Service-Key`) | **Bỏ khỏi SSO → bot gọi Portal** | Xem §3.4 |
| Webhook `member.changed`, `auth.login` + `webhook_deliveries` | **Bỏ** | Portal có webhook riêng cho dịch vụ khác |
| Claim tuỳ biến `currentDepartment`, `classOf`, `role`… | **Bỏ** | Token chỉ chứa danh tính (§3.3). Client cần ban/khoá thì gọi Portal API |
| Audit log | **Giữ phần đăng nhập** (`login_events`) | Bỏ audit CRUD domain |

> **Việc cần chốt trước khi cutover (§11):** còn client OIDC nào ngoài Portal đang dựa vào claim `currentDepartment`/`classOf`/`role` không? Nếu có, phải chuyển client đó sang gọi Portal API, hoặc làm cầu nối claim (mục 3.3, phương án B).

## 1. Quyết định kiến trúc

| Mục | Hiện tại | Mới | Ghi chú |
|---|---|---|---|
| HTTP framework | NestJS 11 | **Hono** | Controller → route module; DTO → `zod` + `@hono/zod-validator` |
| Auth / OIDC | Tự viết + Passport + jose | **better-auth** + plugin **oauth-provider** (+ `jwt`, `admin`, `emailOTP` hoặc `magicLink`) | Xem rủi ro §6 |
| ORM | Prisma | **Drizzle** | Schema `src/db/schema.ts`, migration bằng `drizzle-kit` |
| Hosting | Vercel | **Cloudflare Workers + Static Assets** (gói **free**) | Domain `auth.mpclub.dev` |
| DB | PostgreSQL | **Cloudflare D1 (SQLite)** | Free: 5 GB, 5 triệu lượt đọc/ngày, 100 nghìn lượt ghi/ngày — dư cho CLB |
| Login/Consent/Admin UI | React + Vite (multi-entry) | React + Vite gộp 1 SPA nhỏ, chạy chung Worker | Chỉ còn: Login, Consent, Error, Admin (clients + users + login events) |
| Email | Resend | Resend (qua `fetch`) | Gửi OTP / magic link |
| Hash mật khẩu | argon2 | **Không còn** | Không lưu mật khẩu |
| Test | Jest | Vitest | |
| Package manager | pnpm | pnpm | |

**Vì sao vẫn Workers (không Pages):** Cloudflare hướng người dùng mới sang Workers + Static Assets, cùng một `wrangler.jsonc`, dùng đủ binding. Cấu trúc Hono giữ nguyên nếu buộc phải dùng Pages.

**D1:** không quản server, có Time Travel + export, free đủ dùng. Lưu ý: `String[]` → JSON text, enum → text + CHECK, khởi tạo `betterAuth` bằng factory theo request (binding chỉ có trong request), D1 không có transaction đầy đủ → dùng `db.batch()`.

## 2. Cấu trúc thư mục mới

```
.backup/                  # code cũ (tham chiếu, xoá sau khi ổn định)
src/
  index.ts                # Hono app + export default { fetch, scheduled }
  env.ts                  # kiểu Bindings + zod parse env
  auth.ts                 # createAuth(env) -> betterAuth({...}) (factory theo request)
  db/
    schema.ts             # bảng domain còn lại (login_events)
    auth-schema.ts        # sinh bởi `better-auth generate` (user, session, account, verification, oauth_*, jwks)
    index.ts              # drizzle(env.DB)
  routes/
    admin/                # clients, users (xem + ban/unban), login-events
  middleware/             # requireSession, requireAdmin (email ∈ ADMIN_EMAILS), errorHandler (vi/en)
  services/               # mailer (Resend), allowlist
web/                      # React SPA: login, consent, error, admin
drizzle/                  # migration SQL
scripts/
  db-export.ts            # backup → JSONL + manifest
  db-import.ts            # restore
  migrate-legacy.ts       # Postgres cũ → D1 (chỉ phần danh tính, §4.3)
  verify-migration.ts
wrangler.jsonc
drizzle.config.ts
```

Đã **bỏ**: `routes/api.ts` (bot), `routes/profile.ts`, `routes/connect-discord.ts`, webhook, cloudinary, ssrf-guard, `member-utils`.

## 3. Mô hình dữ liệu & hợp đồng với Portal

### 3.1 Bảng do better-auth quản lý

| Bảng cũ | Thay bằng |
|---|---|
| `users` (email, googleId, isDisabled) | `user` (+ plugin `admin` cho `banned`) |
| `users.googleId` | `account` (`providerId='google'`, `accountId=googleId`) |
| `user_sessions`, `admin_sessions` | `session` |
| `password_resets` | `verification` (dùng cho OTP/magic link) |
| `clients` | `oauth_client` |
| `pending_authorizations`, `auth_codes`, `access_tokens`, `refresh_tokens` | `oauth_access_token`, `oauth_refresh_token`, `oauth_consent` + `verification` |
| JWT key tự quản | bảng `jwks` (plugin `jwt`) — hết cần `keys:generate` |

### 3.2 Bảng domain còn lại

- Chỉ `login_events` (user, thời điểm, IP, kết quả). Không thêm trường hồ sơ vào `user`.
- **Giữ nguyên `id` (cuid) của user** khi import để `sub` không đổi.

### 3.3 Claims & hợp đồng OIDC với Portal

Token chỉ chứa danh tính:

| Claim | Giá trị |
|---|---|
| `sub` | `user.id` (giữ id cũ) |
| `email` | email đã xác minh |
| `email_verified` | `true` (bắt buộc đúng — Portal **từ chối** nếu `false`) |
| `name`, `picture` | từ Google / để trống |

Phương án B (chỉ làm nếu §11 cho thấy còn client cũ cần claim tổ chức): SSO không tự giữ, mà tại lúc cấp token gọi Portal `GET /api/service/v1/members?email=…` (khoá `directory:read`) để điền `currentDepartment`, `classOf`. **Mặc định KHÔNG làm** để SSO không phụ thuộc Portal lúc đăng nhập.

**Portal đăng ký như một client OIDC (cấu hình ở Admin → Clients):**

| Thuộc tính | Giá trị |
|---|---|
| Loại | Confidential (có secret), PKCE `S256` bật |
| Redirect URI | `https://<domain-portal>/api/auth/callback/sso` (thêm `http://localhost:3000/api/auth/callback/sso` cho dev) |
| Scopes | `openid email profile` |
| Token endpoint auth | `client_secret_basic` (Auth.js mặc định; nếu SSO chỉ hỗ trợ `client_secret_post` thì báo lại để chỉnh Portal) |
| Consent | Bỏ qua (first-party) |
| Phát hành | `client_id` + `client_secret` → gửi cho bên Portal (đặt vào `SSO_CLIENT_ID`, `SSO_CLIENT_SECRET`) |

**Yêu cầu bắt buộc để Portal chạy được (nghiệm thu ở §7):**
- `GET {ISSUER}/.well-known/openid-configuration` trả JSON, trong đó `issuer` **trùng từng ký tự** với `SSO_ISSUER` mà Portal cấu hình (không thừa/thiếu `/`).
- `jwks_uri`, `authorization_endpoint`, `token_endpoint`, `userinfo_endpoint` hợp lệ; `id_token` ký bằng thuật toán có trong JWKS (ES256 hoặc EdDSA, **không** HS256).
- `id_token` hoặc `userinfo` có `email`, `email_verified`.
- better-auth mặc định đặt endpoint ở `/api/auth/*`. `ISSUER` thực tế là `https://auth.mpclub.dev/api/auth` (hoặc cấu hình `basePath` để gọn). **Chốt một giá trị và báo bên Portal.**

### 3.4 Discord bot

Bot **không** gọi SSO nữa. Bot dùng khoá API của Portal (`directory:read`, tạo ở Portal → Cài đặt → Ứng dụng & API):
- `GET {PORTAL}/api/service/v1/members?email=…` hoặc đồng bộ toàn bộ theo `updated_since`.
- Tra theo Discord ID: danh sách trả `discord.id` trong từng thành viên; Portal sẽ bổ sung tham số lọc `discord_id` (việc bên Portal, ghi nhận để bên bot biết).
- Bảo vệ khoá bot như mật khẩu; một khoá riêng cho bot.
- `docs/DISCORD_BOT_API.md` cũ trở thành tài liệu lịch sử; hợp đồng mới là `docs/sso-application-api.md` của Portal.

## 4. Chiến lược backup & migrate DB

### 4.1 Nguyên tắc

1. **Không bao giờ ghi vào DB cũ.** Đọc Postgres cũ → ghi D1 mới.
2. Mọi bước **idempotent**, chạy lại được (upsert theo `id`).
3. Luôn có **bản backup file** trước khi động vào bất cứ thứ gì.
4. Có bước **verify** tự động trước cutover.

### 4.2 Công cụ (`scripts/`)

| Lệnh | Việc làm |
|---|---|
| `pnpm db:backup` | Xuất DB ra `backups/<timestamp>/` — mỗi bảng 1 `.jsonl` + `manifest.json` (số dòng, sha256, schema version). Nguồn: Postgres cũ (`--from pg`) hoặc D1 (`--from d1`, qua `wrangler d1 export`). |
| `pnpm db:restore <dir>` | Nạp bản backup vào D1 (local hoặc `--remote`), đúng thứ tự khoá ngoại; từ chối nếu DB đích không rỗng trừ khi `--force`. |
| `pnpm db:migrate-legacy` | Postgres cũ (Prisma schema trong `.backup/prisma`) → biến đổi → D1. Có `--dry-run`. |
| `pnpm db:verify` | So số dòng, tập `id`, số user có Google, checksum email. Báo lệch ra bảng. |
| Backup định kỳ | Xem §4.5 (free). |

### 4.3 Bản đồ chuyển đổi dữ liệu (chỉ phần danh tính)

| Dữ liệu cũ | Cách chuyển |
|---|---|
| `users` → `user` | Giữ `id`, `email`, `name` (ghép từ họ tên), `image`(avatar); `isDisabled` → `banned`; `webRole = ADMIN` → ghi nhận để điền `ADMIN_EMAILS`, không cần cột role. `emailVerified = true` cho user có email thật. |
| User **không có email** | Gán `<username>@noemail.invalid`, `emailVerified=false`, đánh dấu. **Họ sẽ không đăng nhập được** (Portal cũng cần email để khớp membership) → script xuất danh sách để BCN bổ sung email **ở Portal** trước cutover. |
| `users.googleId` → `account(google)` | `accountId = googleId`, `providerId='google'`. |
| `users.password` (argon2) | **Không migrate.** Mật khẩu bị loại bỏ; người dùng đăng nhập Google hoặc OTP bằng cùng email. |
| `clients` → `oauth_client` | Giữ `clientId`. `clientSecretHash` (argon2) không dùng được → **phát hành lại secret** cho từng client còn dùng, xuất báo cáo danh sách. `redirectUris`, `allowedScopes` → mảng. Client `mpc-sso-self` bỏ. |
| `login_events` | Copy nguyên (tuỳ chọn, giữ 90 ngày gần nhất là đủ). |
| `refresh_tokens`, `access_tokens`, `auth_codes`, `pending_authorizations`, `*_sessions`, `password_resets` | **Không migrate.** Mọi người đăng nhập lại 1 lần. |
| `departments`, `club_roles`, profile fields (MSSV, lớp, khoa, SĐT, bio, Discord…), `webhooks`, `webhook_deliveries`, `audit_logs` | **Không import vào SSO mới.** Xuất ra JSONL **archive** (`backups/…/legacy-domain/`) để bên Portal tham chiếu/import vào Portal nếu thiếu. Portal đã quản lý thành viên riêng; **không ghi đè** dữ liệu Portal bằng dữ liệu cũ khi chưa đối chiếu. |

### 4.4 Quy trình cutover (downtime ngắn)

1. `pnpm db:backup --from pg` → cất file backup ngoài repo.
2. Tạo D1, `drizzle-kit migrate --remote` (schema rỗng).
3. `pnpm db:migrate-legacy --dry-run` → xem báo cáo (user thiếu email, client cần cấp secret mới…).
4. Chạy thật vào **D1 staging** → `pnpm db:verify` → test tay (Google, OTP, Portal đăng nhập qua SSO).
5. Deploy Worker lên `staging.auth.mpclub.dev`, chạy checklist §7 cùng Portal staging.
6. **Freeze** hệ thống cũ, chạy lại `db:migrate-legacy` (upsert phần thay đổi) + `db:verify` trên D1 production.
7. Đổi DNS / custom domain sang Worker. Giữ hệ thống cũ chạy nguyên ≥ 2 tuần.
8. **Bật SSO bên Portal** (đặt 3 biến `SSO_*`, xem `docs/sso-login.md` của Portal). Portal vẫn giữ **magic link** làm đường dự phòng nên BCN không bị khoá ngoài khi SSO sập.
9. **Rollback:** xoá `SSO_ISSUER` bên Portal để quay lại Google trực tiếp; DNS về Vercel cũ nếu cần (Postgres cũ không bị đụng).

### 4.5 Backup trên gói free

- **D1 Time Travel**: khôi phục về thời điểm bất kỳ trong **7 ngày** (gói free; gói trả phí 30 ngày). Không cần cấu hình.
- **Export định kỳ**: Cron Trigger (free) chạy hằng tuần → `D1 export` → lưu **R2** (10 GB free, nhưng Cloudflare **yêu cầu gắn thẻ** để bật R2). Nếu không muốn gắn thẻ: chạy `pnpm db:backup --from d1` bằng tay / GitHub Actions định kỳ và lưu artifact. Dữ liệu SSO rất nhỏ (vài trăm dòng) nên đủ.

## 5. Các giai đoạn thực hiện

| # | Giai đoạn | Sản phẩm | Kiểm chứng |
|---|---|---|---|
| 1 | **Scaffold**: Hono + wrangler + Drizzle + D1 local + Vitest, CI | `pnpm dev` chạy, `/health` | CI xanh |
| 2 | **Schema**: `schema.ts`, `better-auth generate`, `drizzle-kit generate` | migration đầu | `wrangler d1 migrations apply --local` |
| 3 | **Auth core**: better-auth (Google + email OTP/magic link, admin, jwt, oauth-provider), login/consent | OIDC discovery + authorize/token/userinfo/jwks | Test client mẫu PKCE; **chạy thử với Portal local** |
| 4 | **Công cụ DB** | scripts + test dữ liệu mẫu | backup → restore → verify = 0 lệch |
| 5 | **Admin tối giản**: clients, users (ban/unban), login events; `ADMIN_EMAILS` | route + zod | Test thủ công + Vitest |
| 6 | **UI**: gộp `web-ui` → `web/`, bỏ màn profile/admin domain, giữ i18n vi/en | Login + Consent + Error + Admin | Playwright |
| 7 | **Migrate staging + UAT** (§4.4) với Portal staging | báo cáo verify | Checklist §7 |
| 8 | **Cutover + theo dõi 2 tuần**, sau đó xoá `.backup/` & Vercel | | |

So với bản trước: **bỏ** giai đoạn "Domain API" (admin domain, `/api/*` bot, profile, Discord, avatar) và giai đoạn "Events" (audit + webhook). Khối lượng giảm đáng kể.

## 6. Rủi ro & điểm cần xác minh sớm (spike ở giai đoạn 1–3)

1. **Độ chín của `oauth-provider`**: plugin mới (đã tách package riêng ở các bản 1.4–1.5). Spike 1–2 ngày: client thật + PKCE, `id_token` có `email`/`email_verified`, refresh token, `client_secret_basic`/`post`, discovery đúng `issuer`. **Ghim phiên bản chính xác.** Đọc docs chính thức (better-auth.com/docs/plugins/oauth-provider). Dự phòng: giữ OIDC tự viết trên Hono (port `auth/` + `token/` sang Drizzle).
2. **Discovery & `issuer`**: Auth.js (Portal) kiểm tra `iss` khớp tuyệt đối với `SSO_ISSUER`. Test sớm với Portal local, đây là lỗi hay gặp nhất.
3. **D1 + better-auth**: dùng `drizzleAdapter(db, { provider: 'sqlite' })`, factory theo request, `db.batch()`.
4. **Gửi OTP**: Resend free có hạn mức (khoảng 100 email/ngày, 3000/tháng) — đủ cho CLB; nên chặn spam OTP theo email/IP (rate limit bằng bảng `verification` hoặc KV/Rate Limiting binding).
5. **Chống chiếm tài khoản**: chỉ tự liên kết Google ↔ OTP khi `email_verified = true` ở cả hai bên.
6. Nguồn tài liệu better-auth + Cloudflare phần lớn là bài cộng đồng — kiểm lại bằng docs chính thức trước khi chốt.

## 7. Checklist nghiệm thu trước cutover

- [ ] Đăng nhập Google OK; đăng nhập Email OTP OK; hai cách cùng email → **cùng một `sub`**
- [ ] `/.well-known/openid-configuration` đúng `issuer`; `jwks` hợp lệ; `id_token` ký ES256/EdDSA
- [ ] **Portal staging đăng nhập qua SSO** thành công (email có membership → vào `/today`; email lạ → trang "Chưa có lời mời")
- [ ] `email_verified=false` bị Portal từ chối
- [ ] 1 client OIDC khác (nếu còn): authorize → token → userinfo → refresh → logout
- [ ] Admin: tạo/sửa/xoá client, ban/unban user, xem login events; chỉ email ∈ `ADMIN_EMAILS` vào được admin
- [ ] User bị ban không đăng nhập được và token cũ bị thu hồi
- [ ] `db:verify` = 0 lệch; export/Time Travel thử khôi phục thành công trên DB trống
- [ ] Danh sách user không có email đã được xử lý/giao cho BCN

## 8. Cải thiện "tiện dùng" đi kèm

- `pnpm dev` = Hono + Vite + D1 local (miniflare) — một lệnh.
- `pnpm db:seed` tạo admin + dữ liệu mẫu; `pnpm db:reset` làm sạch local.
- Env gom vào `wrangler.jsonc` (vars) + `.dev.vars` (secret) + `wrangler secret put`. **Bỏ** `JWT_PRIVATE/PUBLIC_KEY`, `SESSION_SECRET`, `SELF_CLIENT_*`, `ADMIN_SECRET`, `X-Service-Key`, `CLOUDINARY_*`, `WEBHOOK_ENC_KEY`, biến argon2.
- Deploy tự động bằng GitHub Actions: `wrangler d1 migrations apply` → `wrangler deploy`.

## 9. Quyết định đã chốt

- Vai trò: **SSO chỉ đăng nhập**; Portal là nguồn sự thật danh bạ và tự kiểm tra invite-only. Portal = client OIDC.
- DB: **D1**. Hosting: **Workers + Static Assets**, gói **free**. Không dùng mật khẩu → hết bài toán CPU 10 ms.
- Phương thức đăng nhập: **Google + Email OTP (Resend)**.
- User không có email: gán `<username>@noemail.invalid`, không đăng nhập được cho tới khi bổ sung email (ở Portal). Script xuất danh sách.
- Cutover: mọi người đăng nhập lại 1 lần; token cũ vô hiệu. Discord bot chuyển sang gọi Portal API (cần đổi cấu hình bot).
- Admin SSO: xác định bằng `ADMIN_EMAILS` (không có tài khoản admin riêng).

## 10. Biến môi trường & binding của SSO (Cloudflare free)

**Binding (`wrangler.jsonc`)**

| Binding | Loại | Bắt buộc | Ghi chú |
|---|---|---|---|
| `DB` | D1 | ✔ | Tạo: `wrangler d1 create mpc-sso` |
| `BACKUPS` | R2 | ✘ (tuỳ chọn) | Chỉ khi chấp nhận gắn thẻ; xem §4.5 |

**Vars (không bí mật — `wrangler.jsonc`)**

| Biến | Ví dụ | Mô tả |
|---|---|---|
| `BETTER_AUTH_URL` | `https://auth.mpclub.dev` | URL gốc công khai của SSO |
| `ISSUER_PATH` | `/api/auth` | Chốt cùng bên Portal (xem §3.3) |
| `MAIL_FROM` | `MPC SSO <no-reply@mpclub.dev>` | Người gửi OTP (domain phải xác minh ở Resend) |
| `ADMIN_EMAILS` | `a@ou.edu.vn,b@ou.edu.vn` | Email được vào trang Admin |
| `ALLOWED_EMAIL_DOMAINS` | *(để trống = mọi domain)* | Tuỳ chọn, vd `ou.edu.vn` để chặn email ngoài trường ngay ở SSO. Portal vẫn tự kiểm tra invite-only |
| `TRUSTED_ORIGINS` | `https://portal.mpclub.dev` | Nguồn được phép (CORS / redirect) |

**Secrets (`wrangler secret put` — không commit)**

| Biến | Cách lấy |
|---|---|
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google Cloud Console → OAuth client "Web". Redirect URI: `https://auth.mpclub.dev/api/auth/callback/google` (+ bản localhost cho dev) |
| `RESEND_API_KEY` | resend.com → API Keys |

Local dev: đặt các secret trong `.dev.vars` (đã gitignore).

**Hạn mức gói free cần nhớ:** Workers 100 nghìn request/ngày, 10 ms CPU/request; D1 5 GB, 5 triệu đọc + 100 nghìn ghi/ngày. Đăng nhập OIDC không dùng hash mật khẩu nên nằm thoải mái trong 10 ms; ký JWT ES256 bằng Web Crypto rất nhẹ — **vẫn cần đo ở spike giai đoạn 3**.

## 11. Còn cần biết

- Số client OIDC hiện có (ngoài Portal) và từng client có dùng claim `currentDepartment` / `classOf` / `role` không → quyết định phương án §3.3.
- Số user không có email (script `--dry-run` sẽ báo).
- Domain chính thức của SSO và của Portal (để điền redirect URI / `TRUSTED_ORIGINS`).
- Có chấp nhận gắn thẻ để dùng R2 cho backup tự động không (mặc định: không).
