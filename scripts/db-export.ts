// pnpm db:backup [--remote]  → backups/<timestamp>/<table>.jsonl + manifest.json
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { d1Query, listTables, TABLE_ORDER } from './lib';

const dir = join('backups', new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(dir, { recursive: true });
const all = listTables();
const tables = [...TABLE_ORDER.filter((t) => all.includes(t)), ...all.filter((t) => !TABLE_ORDER.includes(t))];
const manifest: Record<string, { rows: number; sha256: string }> = {};

for (const t of tables) {
  const rows = d1Query(`SELECT * FROM ${t}`);
  const body = rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '');
  writeFileSync(join(dir, `${t}.jsonl`), body);
  manifest[t] = { rows: rows.length, sha256: createHash('sha256').update(body).digest('hex') };
  console.log(`${t.padEnd(26)} ${rows.length}`);
}
writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ createdAt: new Date().toISOString(), tables: manifest }, null, 2));
console.log(`\nBackup → ${dir}`);
