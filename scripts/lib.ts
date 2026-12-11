import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? undefined : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? 'true' : process.argv[i + 1];
};
export const flag = (name: string) => process.argv.includes(`--${name}`);
export const target = () => (flag('remote') ? '--remote' : '--local');

function wrangler(args: string[]) {
  const r = spawnSync('pnpm', ['exec', 'wrangler', ...args], { encoding: 'utf8', shell: true, maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`wrangler ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

export function d1Query<T = Record<string, unknown>>(sql: string): T[] {
  const out = wrangler(['d1', 'execute', 'DB', target(), '--json', '--command', JSON.stringify(sql)]);
  return JSON.parse(out)[0].results as T[];
}

export function d1File(sql: string) {
  const f = join(mkdtempSync(join(tmpdir(), 'sso-')), 'run.sql');
  writeFileSync(f, sql);
  wrangler(['d1', 'execute', 'DB', target(), '--yes', '--file', f]);
}

export const lit = (v: unknown): string => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (v instanceof Date) return String(v.getTime());
  return `'${String(v).replace(/'/g, "''")}'`;
};

export const upsert = (table: string, row: Record<string, unknown>) =>
  `INSERT OR REPLACE INTO ${table} (${Object.keys(row).join(',')}) VALUES (${Object.values(row).map(lit).join(',')});`;

/** Thứ tự an toàn theo khoá ngoại (cha trước, con sau). */
export const TABLE_ORDER = [
  'user', 'jwks', 'verification', 'oauth_resource', 'oauth_client', 'account', 'session',
  'oauth_client_resource', 'oauth_refresh_token', 'oauth_access_token', 'oauth_consent', 'oauth_client_assertion', 'login_events',
];

export const listTables = () =>
  d1Query<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations'").map((r) => r.name);
