// Portal giả để thử đồng bộ: node scripts/mock-portal.mjs  (cổng 9911). Sửa danh sách qua POST /__set
import { createServer } from 'node:http';
let members = [
  { id: 'm1', email: 'active@example.com', status: 'active', accountDisabled: false, updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'm2', email: 'paused@example.com', status: 'paused', accountDisabled: false, updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'm3', email: 'candidate@example.com', status: 'candidate', accountDisabled: false, updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'm4', email: 'left@example.com', status: 'left', accountDisabled: false, updatedAt: '2026-12-01T00:00:00.000Z' },
];
let down = false;
createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__set') { let b = ''; req.on('data', (d) => (b += d)).on('end', () => { const j = JSON.parse(b); if ('members' in j) members = j.members; if ('down' in j) down = j.down; res.end('ok'); }); return; }
  if (down) { res.statusCode = 503; return res.end('down'); }
  if (req.headers.authorization !== 'Bearer cpk_test') { res.statusCode = 401; return res.end('unauthorized'); }
  if (u.pathname !== '/api/service/v1/members') { res.statusCode = 404; return res.end(); }
  const since = u.searchParams.get('updated_since');
  const items = members.filter((m) => !since || new Date(m.updatedAt) > new Date(since));
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ items, nextCursor: null, syncedAt: new Date().toISOString() }));
}).listen(9911, () => console.log('mock portal :9911'));
