import { Laptop, LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, post } from '@/lib/api';
import { describeUA } from '@/lib/device';

const when = (v: number | string) => new Date(v).toLocaleString();
const isMobile = (ua?: string | null) => /Android|iPhone|iPad|Mobile/.test(ua ?? '');

export default function MePage() {
  const { t } = useTranslation();
  const [d, setD] = useState<any>();

  useEffect(() => {
    api('/api/me').then(setD).catch((e) => { if (e.status === 401) location.href = '/login'; });
  }, []);

  const logout = async () => { await post('/api/auth/sign-out'); location.href = '/login'; };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-6">
        <div className="flex items-center gap-2 font-semibold text-slate-900"><img src="/logo.png" alt="" className="h-6 w-6 rounded-full" />MPC SSO</div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher className="" />
          <Button variant="outline" size="sm" onClick={logout}><LogOut className="mr-1 h-4 w-4" />{t('common.logout')}</Button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 p-4 sm:p-6">
        {!d ? <Skeleton className="h-96 w-full" /> : (
          <>
            <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
              {d.user.image
                ? <img src={d.user.image} alt="" referrerPolicy="no-referrer" className="h-14 w-14 rounded-full object-cover" />
                : <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-xl font-bold text-brand-700">{(d.user.name || d.user.email)[0].toUpperCase()}</div>}
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="truncate text-lg font-semibold text-slate-900">{d.user.name || d.user.email.split('@')[0]}</div>
                <div className="truncate text-sm text-slate-500">{d.user.email}</div>
                <div className="mt-1 flex flex-wrap justify-center gap-1.5 sm:justify-start">
                  {d.user.emailVerified && <Badge variant="secondary"><ShieldCheck className="mr-1 h-3 w-3" />{t('me.verified')}</Badge>}
                  {d.isAdmin && <Badge>{t('me.admin')}</Badge>}
                </div>
              </div>
              {d.isAdmin && <Button onClick={() => (location.href = '/admin')}>{t('me.goAdmin')}</Button>}
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">{t('me.lastLogins')}</h2>
              {d.lastLogins.length === 0 ? <p className="text-sm text-slate-400">{t('common.empty')}</p> : (
                <ul className="divide-y divide-slate-100">
                  {d.lastLogins.map((e: any) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="text-slate-700">{when(e.createdAt)}</span>
                      <span className="flex items-center gap-2 text-slate-500">
                        <Badge variant="secondary">{t(`me.methods.${e.method}`, { defaultValue: e.method })}</Badge>
                        <span className="hidden sm:inline">{describeUA(e.userAgent)}</span>
                        {e.ip && <span className="font-mono text-xs">{e.ip}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">{t('me.devices')} <span className="font-normal text-slate-400">({d.sessions.length})</span></h2>
              <ul className="divide-y divide-slate-100">
                {d.sessions.map((s: any) => (
                  <li key={s.id} className="flex items-center gap-3 py-2.5 text-sm">
                    {isMobile(s.userAgent) ? <Smartphone className="h-5 w-5 shrink-0 text-slate-400" /> : <Laptop className="h-5 w-5 shrink-0 text-slate-400" />}
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-slate-800">{describeUA(s.userAgent)} {s.current && <Badge className="ml-1">{t('me.thisDevice')}</Badge>}</div>
                      <div className="text-xs text-slate-500">{[s.ip, `${t('me.active')} ${when(s.updatedAt)}`].filter(Boolean).join(' · ')}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">{t('me.platforms')}</h2>
              <div className="mb-3">
                <div className="mb-1 text-xs uppercase tracking-wide text-slate-400">{t('me.signInMethods')}</div>
                <div className="flex flex-wrap gap-1.5">{d.methods.length ? d.methods.map((m: string) => <Badge key={m} variant="secondary">{t(`me.methods.${m}`, { defaultValue: m })}</Badge>) : <span className="text-sm text-slate-400">—</span>}</div>
              </div>
              <div>
                <div className="mb-1 text-xs uppercase tracking-wide text-slate-400">{t('me.apps')}</div>
                {d.apps.length === 0 ? <p className="text-sm text-slate-400">{t('me.noApps')}</p> : (
                  <ul className="divide-y divide-slate-100">
                    {d.apps.map((a: any) => (
                      <li key={a.clientId} className="flex items-center justify-between py-2 text-sm"><span className="font-medium text-slate-800">{a.name}</span><span className="text-xs text-slate-500">{when(a.lastAt)}</span></li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
