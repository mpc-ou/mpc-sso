import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** Lịch sử đăng nhập (chỉ thông tin xác thực, không có dữ liệu CLB). */
export const loginEvents = sqliteTable(
  'login_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id'),
    email: text('email'),
    method: text('method').notNull(), // google | email-otp
    result: text('result').notNull().default('success'), // success | failure
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index('login_events_user_idx').on(t.userId), index('login_events_created_idx').on(t.createdAt)],
);

/** Bản sao tối thiểu danh sách thành viên từ Portal — chỉ để quyết định ai được đăng nhập. */
export const memberAllowlist = sqliteTable('member_allowlist', {
  email: text('email').primaryKey(), // lowercase
  portalMembershipId: text('portal_membership_id').notNull(),
  status: text('status').notNull(),
  accountDisabled: integer('account_disabled', { mode: 'boolean' }).notNull().default(false),
  portalUpdatedAt: integer('portal_updated_at', { mode: 'timestamp_ms' }).notNull(),
  syncedAt: integer('synced_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

/** Trạng thái đồng bộ: last_synced_at (mốc updated_since), last_run_at, last_full_at, last_error, last_source. */
export const syncState = sqliteTable('sync_state', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
