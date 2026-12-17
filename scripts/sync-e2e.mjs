// E2E đồng bộ Portal. Cần: wrangler dev (:8787, log .wrangler/dev.log), scripts/mock-portal.mjs, ADMIN_EMAILS=admin@example.com
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
const base = 'http://localhost:8787', H = { 'Content-Type': 'application/json', Origin: base };
const mock = (b) => fetch('http://localhost:9911/__set', { method: 'POST', body: JSON.stringify(b) });
const otpFor = async (email) => { const n = [...readFileSync('.wrangler/dev.log', 'utf8').matchAll(/là <b[^>]*>(\d{6})/g)].length; return { n }; };
const lastOtp = () => [...readFileSync('.wrangler/dev.log', 'utf8').matchAll(/là <b[^>]*>(\d{6})/g)].pop()?.[1];
let fails = 0; const ok = (name, cond, extra = '') => { console.log(cond ? '  ✓' : '  ✗ FAIL', name, cond ? '' : extra); if (!cond) fails++; };

async function login(email) {
  const before = otpCount();
  const s = await fetch(`${base}/api/auth/email-otp/send-verification-otp`, { method: 'POST', headers: H, body: JSON.stringify({ email, type: 'sign-in' }) });
  if (!s.ok) return { step: 'send', status: s.status, body: await s.json().catch(() => ({})) };
  await new Promise((r) => setTimeout(r, 700));
  if (otpCount() === before) return { step: 'send', status: 200, body: { mailNotSent: true } };
  const v = await fetch(`${base}/api/auth/sign-in/email-otp`, { method: 'POST', headers: H, body: JSON.stringify({ email, otp: lastOtp() }) });
  const cookie = (v.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  return { step: 'verify', status: v.status, body: await v.json().catch(() => ({})), cookie };
}
const otpCount = () => [...readFileSync('.wrangler/dev.log', 'utf8').matchAll(/là <b[^>]*>(\d{6})/g)].length;
const hasSession = async (cookie) => !!(await (await fetch(`${base}/api/auth/get-session`, { headers: { Cookie: cookie } })).json())?.user;
const sign = (body) => { const t = Math.floor(Date.now() / 1000); return `t=${t},v1=${createHmac('sha256', 'whsec_test').update(`${t}.${body}`).digest('hex')}`; };
const hook = (evt, sig) => fetch(`${base}/api/portal/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Portal-Signature': sig ?? sign(JSON.stringify(evt)) }, body: JSON.stringify(evt) });

const T = '2026-12-01T00:00:00.000Z', M = (id, email, status, accountDisabled = false) => ({ id, email, status, accountDisabled, updatedAt: T });
await mock({ down: false, members: [M('m1', 'active@example.com', 'active'), M('m2', 'paused@example.com', 'paused'), M('m3', 'alumni@example.com', 'alumni'), M('m4', 'disabled@example.com', 'active', true)] });

console.log('1. Allowlist trống → chặn, trừ admin');
let r = await login('active@example.com');
ok('thành viên bị chặn khi chưa đồng bộ', r.step === 'send' && r.status === 403 && r.body?.code === 'NOT_A_MEMBER', JSON.stringify(r));
r = await login('admin@example.com');
ok('admin vẫn đăng nhập được', r.step === 'verify' && r.status === 200, JSON.stringify(r));
const adminCookie = r.cookie;

console.log('2. Đồng bộ từ Portal');
let s = await fetch(`${base}/api/admin/sync`, { method: 'POST', headers: { ...H, Cookie: adminCookie } });
let j = await s.json(); ok('sync ok, lấy 4 thành viên', s.status === 200 && j.fetched === 4, JSON.stringify(j));
ok('3 người được đăng nhập (accountDisabled = false)', j.state?.allowed === 3, JSON.stringify(j.state));

console.log('3. Cổng theo accountDisabled');
const act = await login('active@example.com'); ok('active → vào được', act.step === 'verify' && act.status === 200, JSON.stringify(act));
const pau = await login('paused@example.com'); ok('paused → vào được', pau.step === 'verify' && pau.status === 200, JSON.stringify(pau));
const alu = await login('alumni@example.com'); ok('alumni → vào được', alu.step === 'verify' && alu.status === 200, JSON.stringify(alu));
for (const e of ['disabled@example.com', 'stranger@example.com']) {
  const x = await login(e); ok(`${e} bị chặn`, x.step === 'send' && x.status === 403 && x.body?.code === 'NOT_A_MEMBER', JSON.stringify(x));
}

console.log('4. Webhook');
const evt = { id: 'd1', type: 'member.updated', data: { reason: 'x', member: { id: 'm1', email: 'active@example.com', status: 'active', accountDisabled: true, updatedAt: '2026-12-10T00:00:00.000Z' } } };
ok('chữ ký sai → 401', (await hook(evt, 't=1,v1=' + '0'.repeat(64))).status === 401);
ok('thiếu chữ ký → 401', (await hook(evt, '')).status === 401);
ok('active còn session trước webhook', await hasSession(act.cookie));
ok('webhook hợp lệ → 200', (await hook(evt)).status === 200);
ok('session bị thu hồi sau khi bị đuổi', !(await hasSession(act.cookie)));
const again = await login('active@example.com'); ok('không đăng nhập lại được', again.status === 403, JSON.stringify(again));
const stale = { ...evt, data: { ...evt.data, member: { ...evt.data.member, accountDisabled: false, updatedAt: '2026-12-05T00:00:00.000Z' } } };
await hook(stale); const still = await login('active@example.com'); ok('webhook cũ hơn không ghi đè bản mới', still.status === 403);
ok('ping → 200', (await hook({ id: 'p', type: 'ping' })).status === 200);
ok('directory.changed → 202', (await hook({ id: 'c', type: 'directory.changed', data: {} })).status === 202);

console.log('5. Portal sập → dùng bản đồng bộ gần nhất');
await mock({ down: true });
s = await fetch(`${base}/api/admin/sync`, { method: 'POST', headers: { ...H, Cookie: adminCookie } });
ok('sync báo lỗi 502', s.status === 502);
const pau2 = await login('paused@example.com'); ok('paused vẫn đăng nhập được khi Portal sập', pau2.step === 'verify' && pau2.status === 200, JSON.stringify(pau2));
const st = await (await fetch(`${base}/api/admin/sync`, { headers: { Cookie: adminCookie } })).json();
ok('lỗi được ghi lại', /503/.test(st.last_error ?? ''), JSON.stringify(st));
await mock({ down: false });

console.log('6. Người bị xoá khỏi Portal (full sync) bị thu hồi');
await mock({ members: [{ id: 'm9', email: 'only@example.com', status: 'active', accountDisabled: false, updatedAt: '2026-12-11T00:00:00.000Z' }] });
s = await fetch(`${base}/api/admin/sync`, { method: 'POST', headers: { ...H, Cookie: adminCookie } });
ok('full sync ok', s.status === 200);
ok('paused@ mất session', !(await hasSession(pau.cookie)));
ok('admin vẫn còn session', await hasSession(adminCookie));
await mock({ members: [] });
s = await fetch(`${base}/api/admin/sync`, { method: 'POST', headers: { ...H, Cookie: adminCookie } });
ok('Portal trả rỗng → từ chối xoá hàng loạt', s.status === 502);
console.log('7. Access token: cache, và tự xin lại khi bị thu hồi');
const issued = async () => (await (await fetch('http://localhost:9911/__stats')).json()).issued;
await mock({ members: [{ id: 'm9', email: 'only@example.com', status: 'active', accountDisabled: false, updatedAt: '2026-12-11T00:00:00.000Z' }] });
const i0 = await issued();
await fetch(`${base}/api/admin/sync`, { method: 'POST', headers: { ...H, Cookie: adminCookie } });
await fetch(`${base}/api/admin/sync`, { method: 'POST', headers: { ...H, Cookie: adminCookie } });
const i1 = await issued(); ok('hai lần sync liên tiếp dùng chung một token (không xin lại)', i1 - i0 <= 1, `xin thêm ${i1 - i0}`);
await mock({ revokeTokens: true });
s = await fetch(`${base}/api/admin/sync`, { method: 'POST', headers: { ...H, Cookie: adminCookie } });
ok('token bị thu hồi → tự xin token mới, sync vẫn thành công', s.status === 200, await s.text());
ok('đã xin token mới', (await issued()) > i1);
console.log(fails ? `\n${fails} FAIL` : '\nTẤT CẢ OK'); process.exit(fails ? 1 : 0);
