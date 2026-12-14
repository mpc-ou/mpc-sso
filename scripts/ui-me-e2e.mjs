// E2E trang /me + lớp phủ chuyển hướng. Cần: pnpm dev, scripts/mock-portal.mjs, .dev.vars trỏ Portal giả (xem README)
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
const base = 'http://localhost:8787', shots = '.wrangler/shots';
const otpCount = () => [...readFileSync('.wrangler/dev.log', 'utf8').matchAll(/là <b[^>]*>(\d{6})/g)].length;
const lastOtp = () => [...readFileSync('.wrangler/dev.log', 'utf8').matchAll(/là <b[^>]*>(\d{6})/g)].pop()?.[1];
let fails = 0; const ok = (n, c, x = '') => { console.log(c ? '  ✓' : '  ✗ FAIL', n, c ? '' : x); if (!c) fails++; };
const b = await chromium.launch({ channel: 'msedge' });

async function otpLogin(p, email, path = '/login') {
  await p.goto(base + path); await p.waitForSelector('#email');
  const n = otpCount(); await p.fill('#email', email); await p.click('button:has-text("Gửi mã đăng nhập")');
  await p.waitForSelector('#otp'); while (otpCount() === n) await p.waitForTimeout(100);
  await p.fill('#otp', lastOtp()); await p.click('button:has-text("Đăng nhập"):not([disabled])');
}
const mk = () => b.newContext({ viewport: { width: 1100, height: 900 }, locale: 'vi-VN' });

// admin: đồng bộ Portal giả + tạo client
const ca = await mk(); const pa = await ca.newPage();
await otpLogin(pa, 'admin@example.com'); await pa.waitForURL('**/me');
ok('admin đăng nhập /login → /me (không phải /admin)', pa.url().endsWith('/me'));
await pa.waitForSelector('text=Vào trang quản trị'); await pa.screenshot({ path: `${shots}/me-admin.png` });
const sync = await pa.request.post(`${base}/api/admin/sync`, { headers: { Origin: base } }); ok('sync Portal giả', sync.ok(), await sync.text());
const cl = await (await pa.request.post(`${base}/api/admin/clients`, { headers: { Origin: base }, data: { name: 'Portal', redirectUris: ['http://localhost:3000/cb'], skipConsent: true } })).json();
await pa.click('text=Vào trang quản trị'); await pa.waitForURL('**/admin/**'); ok('nút "Vào trang quản trị" dẫn tới /admin', pa.url().includes('/admin'));

// thành viên thường
const cm = await mk(); const pm = await cm.newPage();
await otpLogin(pm, 'active@example.com'); await pm.waitForURL('**/me');
await pm.waitForSelector('text=Thiết bị đang đăng nhập');
ok('thành viên thường vào /me', pm.url().endsWith('/me'));
ok('không có nút quản trị', (await pm.locator('text=Vào trang quản trị').count()) === 0);
ok('hiện email', (await pm.locator('text=active@example.com').count()) > 0);
ok('đánh dấu thiết bị hiện tại', (await pm.locator('text=Thiết bị này').count()) === 1);
ok('hiện cách đăng nhập "Mã qua email"', (await pm.locator('text=Mã qua email').count()) >= 1);
await pm.screenshot({ path: `${shots}/me-member.png`, fullPage: true });
await pm.goto(base + '/admin'); await pm.waitForURL('**/me'); ok('thành viên thường vào /admin → bị đưa về /me', pm.url().endsWith('/me'));
await pm.goto(base + '/login'); await pm.waitForURL('**/me'); ok('đã đăng nhập mà mở /login → /me', true);

// Lớp phủ: đã có session, quay lại /login từ app (get-session chậm) → phải thấy overlay chứ không phải form
const ch = await mk(); const ph = await ch.newPage();
await otpLogin(ph, 'active@example.com'); await ph.waitForURL('**/me');
const v = randomBytes(32).toString('base64url'), chal = createHash('sha256').update(v).digest('base64url');
const authUrl = `${base}/api/auth/oauth2/authorize?` + new URLSearchParams({ response_type: 'code', client_id: cl.client_id, redirect_uri: 'http://localhost:3000/cb', scope: 'openid email', state: 'x', code_challenge: chal, code_challenge_method: 'S256' });
// 1) chưa có session ở context mới → thấy login thường (không overlay kẹt)
const cn = await mk(); const pn = await cn.newPage();
await pn.goto(authUrl); await pn.waitForSelector('#email');
await pn.waitForTimeout(600);
ok('chưa đăng nhập: overlay biến mất, form hiện ra', (await pn.locator('text=Đang chuyển hướng').count()) === 0 && await pn.locator('#email').isVisible());
// 2) đã có session + vào /login có query ký: bắt khoảnh khắc trước khi rời trang
await ph.route('**/api/auth/oauth2/authorize**', async (r) => { await new Promise((s) => setTimeout(s, 2500)); r.continue(); });
await ph.route('http://localhost:3000/**', (r) => r.fulfill({ body: 'app' }));
await ph.goto(authUrl.replace('/api/auth/oauth2/authorize', '/login')).catch(() => {});
// dùng URL login có query như SSO tạo ra: đi qua authorize thật để lấy query ký
await ph.unroute('**/api/auth/oauth2/authorize**');
const resp = await ph.request.get(authUrl, { maxRedirects: 0 }).catch(() => null);
console.log('  (info) authorize khi đã có session:', resp?.status());
// Mô phỏng quay về từ Google: session đã có, trang /login có chữ ký → trang phải che form ngay
const cs = await mk(); const ps = await cs.newPage();
await otpLogin(ps, 'active@example.com'); await ps.waitForURL('**/me');
await ps.route('**/api/auth/get-session', async (r) => { await new Promise((s) => setTimeout(s, 1500)); r.continue(); });
ps.goto(`${base}/login?client_id=${cl.client_id}&sig=fake&x=1`).catch(() => {});
await ps.waitForSelector('text=Đang chuyển hướng, vui lòng chờ', { timeout: 1200 }).then(
  async () => { ok('overlay hiện ngay khi vào /login đã có session', true); await ps.screenshot({ path: `${shots}/overlay.png` }); },
  () => ok('overlay hiện ngay khi vào /login đã có session', false));
console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ OK'); await b.close(); process.exit(fails ? 1 : 0);
