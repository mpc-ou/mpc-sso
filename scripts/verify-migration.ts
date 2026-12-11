// pnpm db:verify  (cần LEGACY_DATABASE_URL) — so D1 với Postgres cũ
import pg from 'pg';
import { d1Query } from './lib';

const db = new pg.Client({ connectionString: process.env.LEGACY_DATABASE_URL });
await db.connect();
const old = (await db.query('SELECT id, lower(coalesce(email, username || \'@noemail.invalid\')) AS email, ("googleId" IS NOT NULL) AS g FROM users')).rows as any[];
const now = d1Query<{ id: string; email: string }>('SELECT id, email FROM user');
const google = d1Query<{ n: number }>("SELECT COUNT(*) n FROM account WHERE provider_id='google'")[0].n;
const ids = new Set(now.map((u) => u.id));
const byId = new Map(now.map((u) => [u.id, u.email]));
const rows = [
  ['số user', old.length, now.length],
  ['user thiếu id', old.filter((u) => !ids.has(u.id)).length, 0],
  ['email lệch', old.filter((u) => byId.get(u.id) !== u.email).length, 0],
  ['số tài khoản Google', old.filter((u) => u.g).length, google],
];
console.table(rows.map(([k, a, b]) => ({ kiểm_tra: k, cũ: a, mới: b, ok: a === b })));
await db.end();
process.exit(rows.every(([, a, b]) => a === b) ? 0 : 1);
