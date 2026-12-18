// E2E màn "Tiếp tục với tài khoản này?". Cần: pnpm dev (log .wrangler/dev.log), .dev.vars trỏ localhost, ADMIN_EMAILS=admin@example.com
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
const app = createServer((_, r) => r.end('app')).listen(3999); // "ứng dụng" nhận callback
const base = 'http://localhost:8787', shots = '.wrangler/shots';
const otpCount = () => [...readFileSync('.wrangler/dev.log', 'utf8').matchAll(/là <b[^>]*>(\d{6})/g)].length;
const lastOtp = () => [...readFileSync('.wrangler/dev.log', 'utf8').matchAll(/là <b[^>]*>(\d{6})/g)].pop()?.[1];
const ageSessions = () => execSync(`pnpm exec wrangler d1 execute DB --local --command "UPDATE session SET created_at = created_at - 600000"`, { stdio: 'pipe' });
let fails = 0; const ok = (n, c, x = '') => { console.log(c ? '  ✓' : '  ✗ FAIL', n, c ? '' : x); if (!c) fails++; };
const b = await chromium.launch({ channel: 'msedge' });
const ctx = await b.newContext({ viewport: { width: 1100, height: 800 }, locale: 'vi-VN' }); const p = await ctx.newPage();

await p.goto(base + '/login'); await p.waitForSelector('#email'); const n = otpCount();
await p.fill('#email', 'admin@example.com'); await p.click('button:has-text("Gửi mã đăng nhập")');
await p.waitForSelector('#otp'); while (otpCount() === n) await p.waitForTimeout(100);
await p.fill('#otp', lastOtp()); await p.click('button:has-text("Đăng nhập"):not([disabled])'); await p.waitForURL('**/me');

const cl = await (await p.request.post(`${base}/api/admin/clients`, { headers: { Origin: base }, data: { name: 'Portal', redirectUris: ['http://localhost:3999/cb'], skipConsent: true } })).json();
const authUrl = () => { const v = randomBytes(32).toString('base64url'); return `${base}/api/auth/oauth2/authorize?` + new URLSearchParams({ response_type: 'code', client_id: cl.client_id, redirect_uri: 'http://localhost:3999/cb', scope: 'openid email', state: 'x', code_challenge: createHash('sha256').update(v).digest('base64url'), code_challenge_method: 'S256' }); };

console.log('1. Phiên vừa đăng nhập → đi thẳng, không hỏi');
await p.goto(authUrl()); await p.waitForURL('http://localhost:3999/cb**', { timeout: 8000 }).catch(() => {});
ok('không qua /select-account', p.url().startsWith('http://localhost:3999/cb') && p.url().includes('code='), p.url());

console.log('2. Phiên cũ (đã đăng nhập sẵn) → hỏi xác nhận');
ageSessions();
await p.goto(authUrl()); await p.waitForURL('**/select-account**', { timeout: 8000 }).catch(() => {});
ok('chuyển tới /select-account', p.url().includes('/select-account'), p.url());
await p.waitForSelector('text=Tiếp tục với tài khoản này?'); await p.waitForSelector('text=admin@example.com');
ok('hiện email đang đăng nhập', (await p.locator('text=admin@example.com').count()) > 0);
await p.waitForSelector('text=để đăng nhập vào Portal', { timeout: 5000 }).catch(() => {});
ok('hiện tên ứng dụng', (await p.locator('text=để đăng nhập vào Portal').count()) > 0);
await p.screenshot({ path: `${shots}/select-account.png` });
await p.click('button:has-text("Tiếp tục")'); await p.waitForURL('http://localhost:3999/cb**', { timeout: 8000 }).catch(() => {});
ok('"Tiếp tục" → về app kèm code', p.url().startsWith('http://localhost:3999/cb') && p.url().includes('code='), p.url());

console.log('3. "Dùng tài khoản khác" → đăng xuất SSO, về trang đăng nhập giữ nguyên yêu cầu');
ageSessions();
await p.goto(authUrl()); await p.waitForURL('**/select-account**'); await p.waitForSelector('text=Dùng tài khoản khác');
await p.click('button:has-text("Dùng tài khoản khác")'); await p.waitForURL('**/login**', { timeout: 8000 }).catch(() => {});
ok('về /login có chữ ký yêu cầu cũ', p.url().includes('/login') && p.url().includes('sig='), p.url());
await p.waitForSelector('#email');
const s = await (await p.request.get(`${base}/api/auth/get-session`)).json();
ok('phiên SSO đã bị đăng xuất', !s?.user);
ok('form đăng nhập hiện (không kẹt overlay)', await p.locator('#email').isVisible());
console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ OK'); await b.close(); app.close(); process.exit(fails ? 1 : 0);
