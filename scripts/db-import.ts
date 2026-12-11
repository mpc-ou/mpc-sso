// pnpm db:restore <dir> [--remote] [--force]
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { d1File, d1Query, flag, listTables, TABLE_ORDER, upsert } from './lib';

const dir = process.argv[2];
if (!dir || dir.startsWith('--')) throw new Error('Usage: pnpm db:restore <backup-dir> [--remote] [--force]');
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).tables as Record<string, { rows: number; sha256: string }>;

const nonEmpty = listTables().filter((t) => d1Query<{ n: number }>(`SELECT COUNT(*) n FROM ${t}`)[0].n > 0);
if (nonEmpty.length && !flag('force')) throw new Error(`DB đích không rỗng (${nonEmpty.join(', ')}). Dùng --force để ghi đè (upsert).`);

const names = Object.keys(manifest);
const ordered = [...TABLE_ORDER.filter((t) => names.includes(t)), ...names.filter((t) => !TABLE_ORDER.includes(t))];
const stmts: string[] = [];
for (const t of ordered) {
  const file = join(dir, `${t}.jsonl`);
  if (!existsSync(file)) throw new Error(`Thiếu ${file}`);
  const body = readFileSync(file, 'utf8');
  if (createHash('sha256').update(body).digest('hex') !== manifest[t].sha256) throw new Error(`Checksum sai: ${t}`);
  for (const line of body.split('\n').filter(Boolean)) stmts.push(upsert(t, JSON.parse(line)));
}
d1File(stmts.join('\n'));
console.log(`Đã khôi phục ${stmts.length} dòng từ ${dir}`);
