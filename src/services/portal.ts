import { eq, inArray, sql } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { memberAllowlist, syncState } from '../db/schema';
import { list, type Bindings } from '../env';

type Db = DrizzleD1Database<any>;

/** Mọi thành viên trong Portal đều được đăng nhập trừ khi bị vô hiệu hoá tài khoản (`accountDisabled`). */
export const canLogin = (m: { status?: string; accountDisabled: boolean }) => !m.accountDisabled;

/** Phần MemberSnapshot của Portal mà SSO dùng (docs/sso-application-api.md §2.2). */
export interface PortalMember {
  id: string;
  email: string | null;
  status: string;
  accountDisabled: boolean;
  updatedAt: string;
}

/** Admin trong ADMIN_EMAILS luôn đăng nhập được (để không tự khoá mình khi Portal/đồng bộ lỗi). */
export async function isEmailAllowed(env: Bindings, db: Db, rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();
  if (list(env.ADMIN_EMAILS).includes(email)) return true;
  const [row] = await db.select().from(memberAllowlist).where(eq(memberAllowlist.email, email)).limit(1);
  return !!row && canLogin(row);
}

// ── Webhook ─────────────────────────────────────────────────────────────
const hex = (s: string) => Uint8Array.from(s.match(/../g)!.map((b) => parseInt(b, 16)));

/** X-Portal-Signature: t=<unix>,v1=<hex>; v1 = HMAC_SHA256(secret, "<t>.<body>"). Lệch giờ > 5 phút thì từ chối. */
export async function verifySignature(secret: string, rawBody: string, header: string | undefined, nowSec = Date.now() / 1000) {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? '');
  if (!m) return false;
  if (Math.abs(nowSec - Number(m[1])) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, hex(m[2]), new TextEncoder().encode(`${m[1]}.${rawBody}`));
}

// ── Đồng bộ ─────────────────────────────────────────────────────────────
const setState = (db: Db, key: string, value: string) =>
  db.insert(syncState).values({ key, value }).onConflictDoUpdate({ target: syncState.key, set: { value } });

export async function getSyncState(db: Db) {
  const rows = await db.select().from(syncState);
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(memberAllowlist);
  const [{ a }] = await db.select({ a: sql<number>`count(*)` }).from(memberAllowlist).where(eq(memberAllowlist.accountDisabled, false));
  return { ...s, members: n, allowed: a };
}

// Access token của Portal (OAuth client_credentials, sống 1 giờ). Cache theo isolate; mất cache thì xin lại.
let cachedToken: { token: string; exp: number; key: string } | null = null;

async function portalToken(env: Bindings, force = false) {
  const key = `${env.PORTAL_URL}|${env.PORTAL_CLIENT_ID}`;
  if (!force && cachedToken && cachedToken.key === key && cachedToken.exp > Date.now() + 60_000) return cachedToken.token;
  const res = await fetch(new URL('/api/oauth/token', env.PORTAL_URL), {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + btoa(`${env.PORTAL_CLIENT_ID}:${env.PORTAL_CLIENT_SECRET}`),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'directory:read' }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Portal token ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { token: j.access_token, exp: Date.now() + j.expires_in * 1000, key };
  return cachedToken.token;
}

async function fetchPage(env: Bindings, params: Record<string, string>) {
  const url = new URL('/api/service/v1/members', env.PORTAL_URL);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const call = async (force: boolean) =>
    fetch(url, { headers: { Authorization: `Bearer ${await portalToken(env, force)}`, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
  let res = await call(false);
  if (res.status === 401) res = await call(true); // token hết hạn / bị thu hồi → xin token mới và thử lại một lần
  if (!res.ok) throw new Error(`Portal ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as { items: PortalMember[]; nextCursor: string | null; syncedAt: string };
}

const toRow = (m: PortalMember) => ({
  email: m.email!.trim().toLowerCase(),
  portalMembershipId: m.id,
  status: m.status,
  accountDisabled: !!m.accountDisabled,
  portalUpdatedAt: new Date(m.updatedAt),
  syncedAt: new Date(),
});

/** Upsert; bỏ qua bản cũ hơn bản đã có (webhook có thể đến sai thứ tự). */
export async function upsertMembers(db: Db, members: PortalMember[]) {
  const rows = members.filter((m) => m.email).map(toRow);
  for (let i = 0; i < rows.length; i += 40) {
    const chunk = rows.slice(i, i + 40);
    await db.batch(
      chunk.map((r) =>
        db.insert(memberAllowlist).values(r).onConflictDoUpdate({
          target: memberAllowlist.email,
          set: { portalMembershipId: r.portalMembershipId, status: r.status, accountDisabled: r.accountDisabled, portalUpdatedAt: r.portalUpdatedAt, syncedAt: r.syncedAt },
          setWhere: sql`${memberAllowlist.portalUpdatedAt} <= ${r.portalUpdatedAt.getTime()}`,
        }),
      ) as any,
    );
  }
  return rows.length;
}

/** Thu hồi session/token của mọi user (trừ admin) không còn đủ điều kiện đăng nhập. */
export async function revokeIneligible(env: Bindings, db: Db) {
  const admins = list(env.ADMIN_EMAILS);
  const notAdmin = admins.length ? sql`AND lower(u.email) NOT IN (${sql.join(admins.map((a) => sql`${a}`), sql`, `)})` : sql``;
  const bad = sql`(SELECT u.id FROM user u WHERE NOT EXISTS (SELECT 1 FROM member_allowlist m WHERE m.email = lower(u.email) AND m.account_disabled = 0) ${notAdmin})`;
  for (const table of ['session', 'oauth_access_token', 'oauth_refresh_token']) {
    await db.run(sql`DELETE FROM ${sql.raw(table)} WHERE user_id IN ${bad}`);
  }
}

let running: Promise<unknown> | undefined;

/** mode `full`: tải toàn bộ rồi xoá người không còn trong Portal. `incremental`: chỉ từ mốc updated_since. */
export function syncFromPortal(env: Bindings, db: Db, mode: 'full' | 'incremental', source: string) {
  running ??= doSync(env, db, mode, source).finally(() => (running = undefined));
  return running as Promise<{ fetched: number; mode: string }>;
}

async function doSync(env: Bindings, db: Db, requested: 'full' | 'incremental', source: string) {
  try {
    if (!env.PORTAL_URL || !env.PORTAL_CLIENT_ID || !env.PORTAL_CLIENT_SECRET) throw new Error('Chưa cấu hình PORTAL_URL / PORTAL_CLIENT_ID / PORTAL_CLIENT_SECRET');
    const since = (await db.select().from(syncState).where(eq(syncState.key, 'last_synced_at')))[0]?.value;
    const mode = requested === 'incremental' && since ? 'incremental' : 'full';

    const items: PortalMember[] = [];
    let cursor: string | null = null;
    let syncedAt: string | undefined;
    do {
      const page: Awaited<ReturnType<typeof fetchPage>> = await fetchPage(env, {
        limit: '500',
        ...(mode === 'incremental' ? { updated_since: since! } : {}),
        ...(cursor ? { cursor } : {}),
      });
      syncedAt ??= page.syncedAt; // mốc của trang đầu: không bỏ sót thay đổi xảy ra giữa chừng
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);

    if (mode === 'full') {
      const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(memberAllowlist);
      if (items.length === 0 && n > 0) throw new Error('Portal trả danh sách rỗng — bỏ qua để tránh xoá nhầm toàn bộ');
    }

    await upsertMembers(db, items);
    if (mode === 'full') {
      const keep = items.filter((m) => m.email).map((m) => m.email!.trim().toLowerCase());
      if (keep.length) {
        const existing = (await db.select({ email: memberAllowlist.email }).from(memberAllowlist)).map((r) => r.email);
        const gone = existing.filter((e) => !keep.includes(e));
        for (let i = 0; i < gone.length; i += 80) await db.delete(memberAllowlist).where(inArray(memberAllowlist.email, gone.slice(i, i + 80)));
      }
    }
    await revokeIneligible(env, db);

    const now = new Date().toISOString();
    await db.batch([
      setState(db, 'last_synced_at', syncedAt ?? now),
      setState(db, 'last_run_at', now),
      setState(db, 'last_source', `${source}:${mode}`),
      setState(db, 'last_error', ''),
      ...(mode === 'full' ? [setState(db, 'last_full_at', now)] : []),
    ] as any);
    return { fetched: items.length, mode };
  } catch (e: any) {
    await db.batch([setState(db, 'last_run_at', new Date().toISOString()), setState(db, 'last_error', String(e.message ?? e).slice(0, 300))] as any);
    throw e;
  }
}
