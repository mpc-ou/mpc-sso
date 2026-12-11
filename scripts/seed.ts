// pnpm db:seed — tạo user admin mẫu (local). Đăng nhập bằng Email OTP (mã in ra log của wrangler dev).
import { d1File, lit } from './lib';
const email = process.argv[2] ?? 'admin@example.com';
d1File(`INSERT OR IGNORE INTO user (id,name,email,email_verified,role,banned,created_at,updated_at) VALUES ('seed-admin',${lit('Admin')},${lit(email)},1,'admin',0,unixepoch()*1000,unixepoch()*1000);`);
console.log(`Seed ${email}. Nhớ đặt ADMIN_EMAILS=${email} trong wrangler.jsonc/.dev.vars.`);
