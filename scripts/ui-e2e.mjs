// E2E UI: node scripts/ui-e2e.mjs  (cần wrangler dev đang chạy, log ở .wrangler/dev.log, ADMIN_EMAILS=admin@example.com)
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
const base = 'http://localhost:8787', shots = '.wrangler/shots';
const otpFrom = () => [...readFileSync('.wrangler/dev.log', 'utf8').matchAll(/là <b[^>]*>(\d{6})/g)].pop()?.[1];
const b = await chromium.launch({ channel: 'msedge' });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'vi-VN' });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));

// 0. Tạo client trước (cần session admin) → làm sau; bước 1: login OTP qua UI
await p.goto(`${base}/login`); await p.screenshot({ path: `${shots}/1-login.png` });
await p.fill('#email', 'admin@example.com'); await p.click('text=Gửi mã đăng nhập');
await p.waitForSelector('#otp'); await p.waitForTimeout(800);
await p.fill('#otp', otpFrom()); await p.screenshot({ path: `${shots}/2-otp.png` });
await p.click('button:has-text("Đăng nhập")');
await p.waitForURL('**/admin/clients'); await p.waitForSelector('text=Thêm ứng dụng');

// 2. Admin: tạo client
await p.click('text=Thêm ứng dụng'); await p.fill('#cn', 'Portal');
await p.fill('#cu', 'http://localhost:3000/cb'); await p.screenshot({ path: `${shots}/3-client-form.png` });
await p.click('button:has-text("Tạo")'); await p.waitForSelector('text=client_secret');
await p.screenshot({ path: `${shots}/4-client-secret.png` });
const [cid, secret] = await p.$$eval('input[readonly]', (els) => els.slice(0, 2).map((e) => e.value));
await p.click('button:has-text("OK")');
await p.screenshot({ path: `${shots}/5-clients.png` });
await p.click('text=Người dùng'); await p.waitForSelector('td:has-text("admin@example.com")'); await p.screenshot({ path: `${shots}/6-users.png` });
await p.click('text=Lịch sử đăng nhập'); await p.waitForSelector('text=email-otp'); await p.screenshot({ path: `${shots}/7-events.png` });

// 3. OIDC với consent (client third-party): dùng context mới để có màn login rồi consent
const c2 = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'vi-VN' }); const q = await c2.newPage();
const v = randomBytes(32).toString('base64url'), ch = createHash('sha256').update(v).digest('base64url');
const auth = `${base}/api/auth/oauth2/authorize?` + new URLSearchParams({ response_type: 'code', client_id: cid, redirect_uri: 'http://localhost:3000/cb', scope: 'openid email profile', state: 'x', code_challenge: ch, code_challenge_method: 'S256' });
await q.goto(auth); await q.waitForURL('**/login**'); await q.waitForSelector('text=Đăng nhập vào Portal');
await q.screenshot({ path: `${shots}/8-login-client.png` });
await q.fill('#email', 'admin@example.com'); await q.click('text=Gửi mã đăng nhập'); await q.waitForSelector('#otp'); await q.waitForTimeout(800);
await q.fill('#otp', otpFrom()); await q.click('button:has-text("Đăng nhập")');
await q.waitForURL('**/consent**'); await q.waitForSelector('b:has-text("Portal")'); await q.screenshot({ path: `${shots}/9-consent.png` });
let redirected; q.on('request', (r) => r.url().startsWith('http://localhost:3000/cb') && (redirected = r.url()));
await q.route('http://localhost:3000/**', (r) => r.fulfill({ body: 'ok' }));
await q.click('button:has-text("Cho phép")'); await q.waitForURL('http://localhost:3000/cb**');
const code = new URL(q.url()).searchParams.get('code');
const tok = await (await fetch(`${base}/api/auth/oauth2/token`, { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${cid}:${secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: 'http://localhost:3000/cb', code_verifier: v }) })).json();
console.log('consent → code OK, id_token:', !!tok.id_token);

// 4. Error page + ban
await q.goto(`${base}/error?error=access_denied`); await q.screenshot({ path: `${shots}/10-error.png` });
console.log('console errors:', errs);
await b.close();
