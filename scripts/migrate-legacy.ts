// pnpm db:migrate-legacy [--dry-run] [--remote]   (đặt LEGACY_DATABASE_URL = Postgres cũ, chỉ ĐỌC)
// Chỉ chuyển phần danh tính (§4.3). Idempotent: upsert theo id.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { d1File, flag, upsert } from './lib';

const url = process.env.LEGACY_DATABASE_URL;
if (!url) throw new Error('Thiếu LEGACY_DATABASE_URL');
const db = new pg.Client({ connectionString: url });
await db.connect();
const q = async (sql: string) => (await db.query(sql)).rows as any[];

const users = await q('SELECT * FROM users');
const noEmail: string[] = [];
const admins: string[] = [];
const stmts: string[] = [];

for (const u of users) {
  const hasEmail = !!u.email;
  const email = hasEmail ? String(u.email).toLowerCase() : `${u.username}@noemail.invalid`;
  if (!hasEmail) noEmail.push(u.username);
  if (u.webRole === 'ADMIN' && hasEmail) admins.push(email);
  const name = [u.lastName, u.middleName, u.firstName].filter(Boolean).join(' ') || u.username;
  stmts.push(upsert('user', {
    id: u.id, name, email, email_verified: hasEmail ? 1 : 0, image: u.avatar ?? null,
    role: u.webRole === 'ADMIN' ? 'admin' : 'user', banned: u.isDisabled ? 1 : 0,
    created_at: new Date(u.createdAt).getTime(), updated_at: new Date(u.updatedAt).getTime(),
  }));
  if (u.googleId) {
    stmts.push(upsert('account', {
      id: `google_${u.id}`, account_id: u.googleId, provider_id: 'google', user_id: u.id,
      created_at: new Date(u.createdAt).getTime(), updated_at: new Date(u.updatedAt).getTime(),
    }));
  }
}

const since = Date.now() - 90 * 864e5;
for (const e of await q('SELECT * FROM login_events WHERE "createdAt" > $1'.replace('$1', `to_timestamp(${since / 1000})`))) {
  stmts.push(upsert('login_events', { id: e.id, user_id: e.userId, method: e.method, ip: e.ip, user_agent: e.userAgent, created_at: new Date(e.createdAt).getTime() }));
}

const clients = await q('SELECT "clientId", name, "redirectUris", "allowedScopes", "isActive" FROM clients');
const report = {
  users: users.length, usersWithoutEmail: noEmail, adminEmailsForEnv: admins.join(','),
  clientsNeedingNewSecret: clients.filter((c) => c.clientId !== 'mpc-sso-self').map((c) => ({ clientId: c.clientId, name: c.name, redirectUris: c.redirectUris, active: c.isActive })),
};

// Archive phần domain để bên Portal đối chiếu — KHÔNG import vào SSO.
const archive = join('backups', 'legacy-domain');
mkdirSync(archive, { recursive: true });
for (const t of ['departments', 'club_roles', 'audit_logs']) writeFileSync(join(archive, `${t}.json`), JSON.stringify(await q(`SELECT * FROM ${t}`), null, 1));
writeFileSync(join(archive, 'users-profile.json'), JSON.stringify(users.map(({ password, ...rest }) => rest), null, 1));
await db.end();

console.log(JSON.stringify(report, null, 2));
if (flag('dry-run')) console.log(`\n[dry-run] ${stmts.length} câu lệnh, chưa ghi gì.`);
else { d1File(stmts.join('\n')); console.log(`\nĐã ghi ${stmts.length} dòng.`); }
