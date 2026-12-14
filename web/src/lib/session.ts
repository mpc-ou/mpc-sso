import { useEffect, useState } from 'react';
import { api } from './api';

export interface SessionUser { id: string; email: string; name: string; image?: string | null }

export function useSession() {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  useEffect(() => { api('/api/auth/get-session').then((s) => setUser(s?.user ?? null)).catch(() => setUser(null)); }, []);
  return user;
}

/** Sau khi đăng nhập: đến từ OIDC authorize (query đã ký) → quay lại authorize; ngược lại → trang cá nhân /me. */
export function resumeAfterLogin() {
  const q = location.search;
  location.href = q.includes('sig=') ? `/api/auth/oauth2/authorize${q}` : '/me';
}
