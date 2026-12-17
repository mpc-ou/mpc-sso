// Portal giả để thử đồng bộ: node scripts/mock-portal.mjs  (cổng 9911). Sửa danh sách qua POST /__set
import { createServer } from 'node:http';
let members = [
  { id: 'm1', email: 'active@example.com', status: 'active', accountDisabled: false, updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'm2', email: 'paused@example.com', status: 'paused', accountDisabled: false, updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'm3', email: 'candidate@example.com', status: 'candidate', accountDisabled: false, updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'm4', email: 'left@example.com', status: 'left', accountDisabled: false, updatedAt: '2026-12-01T00:00:00.000Z' },
];
let down = false;
let issued = 0;
const valid = new Set();
createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__stats') return res.end(JSON.stringify({ issued }));
  if (u.pathname === '/__set') { let b = ''; req.on('data', (d) => (b += d)).on('end', () => { const j = JSON.parse(b); if (j.revokeTokens) valid.clear(); if ('members' in j) members = j.members; if ('down' in j) down = j.down; res.end('ok'); }); return; }
  if (down) { res.statusCode = 503; return res.end('down'); }
  if (u.pathname === '/api/oauth/token' && req.method === 'POST') {
    let b = ''; req.on('data', (d) => (b += d)).on('end', () => {
      const basic = 'Basic ' + Buffer.from('client_test:cpk_test').toString('base64');
      const p = new URLSearchParams(b);
      res.setHeader('content-type', 'application/json');
      if (req.headers.authorization !== basic) { res.statusCode = 401; return res.end('{"error":"invalid_client"}'); }
      if (p.get('grant_type') !== 'client_credentials' || p.get('scope') !== 'directory:read') { res.statusCode = 400; return res.end('{"error":"invalid_request"}'); }
      const t = 'at_' + ++issued; valid.add(t);
      res.end(JSON.stringify({ access_token: t, token_type: 'Bearer', expires_in: 3600, scope: 'directory:read' }));
    });
    return;
  }
  // API chỉ nhận access token (Bearer cpk_… trực tiếp bị từ chối, giống Portal thật)
  if (!valid.has((req.headers.authorization ?? '').replace('Bearer ', ''))) { res.statusCode = 401; return res.end('unauthorized'); }
  if (u.pathname !== '/api/service/v1/members') { res.statusCode = 404; return res.end(); }
  const since = u.searchParams.get('updated_since');
  const items = members.filter((m) => !since || new Date(m.updatedAt) > new Date(since));
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ items, nextCursor: null, syncedAt: new Date().toISOString() }));
}).listen(9911, () => console.log('mock portal :9911'));
