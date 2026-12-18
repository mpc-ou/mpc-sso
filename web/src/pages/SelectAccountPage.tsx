import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, AuthShell } from '@/components/AuthShell';
import { RedirectOverlay } from '@/components/RedirectOverlay';
import { Button } from '@/components/ui/button';
import { api, post } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Bước xác nhận khi đã có phiên SSO: "Tiếp tục với tài khoản này" hoặc "Dùng tài khoản khác". */
export default function SelectAccountPage() {
  const { t } = useTranslation();
  const user = useSession();
  const [client, setClient] = useState('');
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (user === null) { location.href = `/login${location.search}`; return; }
    const id = new URLSearchParams(location.search).get('client_id');
    if (user && id) api(`/api/auth/oauth2/public-client?client_id=${encodeURIComponent(id)}`).then((c) => setClient(c.client_name ?? c.name ?? '')).catch(() => {});
  }, [user]);

  const proceed = async () => {
    setBusy(true); setErr('');
    try {
      const r = await post('/api/auth/oauth2/continue', { selected: true, oauth_query: location.search.slice(1) });
      setRedirecting(true); location.href = r.url ?? r.redirect_uri;
    } catch (e: any) { setErr(e.message); setBusy(false); }
  };
  const other = async () => {
    setBusy(true);
    try { await post('/api/auth/sign-out'); } finally { location.href = `/login${location.search}`; }
  };

  if (!user) return null;
  return (
    <>
      {redirecting && <RedirectOverlay />}
      <AuthShell title={t('selectAccount.title')} subtitle={client ? t('selectAccount.toApp', { client }) : undefined}>
        {err && <Alert>{err}</Alert>}
        <div className="mb-6 flex items-center gap-3 rounded-lg border border-slate-700 bg-slate-950 p-3">
          {user.image
            ? <img src={user.image} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded-full object-cover" />
            : <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-500/20 font-bold text-brand-500">{(user.name || user.email)[0].toUpperCase()}</div>}
          <div className="min-w-0">
            {user.name && <div className="truncate text-sm font-medium text-white">{user.name}</div>}
            <div className="truncate text-sm text-slate-400">{user.email}</div>
          </div>
        </div>
        <p className="mb-4 text-center text-xs text-slate-500">
          <Trans i18nKey="selectAccount.hint" components={[<span key="0" />]} />
        </p>
        <div className="space-y-3">
          <Button disabled={busy} onClick={proceed} className="w-full bg-linear-to-r from-brand-500 to-orange-500 text-slate-950 hover:brightness-105">{t('selectAccount.continue', { email: user.email })}</Button>
          <Button variant="outline" disabled={busy} onClick={other} className="w-full border-slate-700 bg-slate-950 text-white hover:bg-slate-800 hover:text-white">{t('selectAccount.other')}</Button>
        </div>
      </AuthShell>
    </>
  );
}
