import { History, KeySquare, LogOut, RefreshCw, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router-dom';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api, post } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface AdminCtx { email: string; issuer: string }

const nav = [
  { to: '/admin/clients', key: 'clients', icon: KeySquare },
  { to: '/admin/users', key: 'users', icon: Users },
  { to: '/admin/events', key: 'events', icon: History },
  { to: '/admin/sync', key: 'sync', icon: RefreshCw },
] as const;

export default function AdminLayout() {
  const { t } = useTranslation();
  const [me, setMe] = useState<AdminCtx>();
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    api('/api/admin/me').then(setMe).catch((e) => (e.status === 401 ? (location.href = '/login') : setForbidden(true)));
  }, []);

  const logout = async () => { await post('/api/auth/sign-out'); location.href = '/login'; };

  if (forbidden) return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50">
      <p className="text-slate-700">{t('admin.forbidden')}</p>
      <Button variant="outline" onClick={logout}>{t('common.logout')}</Button>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="flex h-14 items-center gap-2 border-b border-slate-100 px-5 font-semibold text-slate-900">
          <img src="/logo.png" alt="" className="h-6 w-6 rounded-full" />{t('admin.title')}
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {nav.map(({ to, key, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100', isActive && 'bg-brand-50 text-brand-700')}>
              <Icon className="h-4 w-4" />{t(`admin.nav.${key}`)}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-end gap-3 border-b border-slate-200 bg-white px-6">
          <span className="text-sm text-slate-500">{t('admin.signedInAs')} <b className="text-slate-800">{me?.email}</b></span>
          <LanguageSwitcher className="" />
          <Button variant="outline" size="sm" onClick={logout}><LogOut className="mr-1 h-4 w-4" />{t('common.logout')}</Button>
        </header>
        <main className="flex-1 p-6">
          {me ? <Outlet context={me} /> : <Skeleton className="h-64 w-full" />}
        </main>
      </div>
    </div>
  );
}
