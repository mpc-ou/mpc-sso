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
