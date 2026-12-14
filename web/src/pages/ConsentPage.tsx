import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, AuthShell } from '@/components/AuthShell';
import { Button } from '@/components/ui/button';
import { api, post } from '@/lib/api';
import { RedirectOverlay } from '@/components/RedirectOverlay';
import { useSession } from '@/lib/session';

export default function ConsentPage() {
  const { t } = useTranslation();
  const user = useSession();
  const p = new URLSearchParams(location.search);
  const [client, setClient] = useState(p.get('client_id') ?? '');
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [err, setErr] = useState('');
  const scopes = (p.get('scope') ?? '').split(' ').filter(Boolean);

  useEffect(() => {
    if (user === null) location.href = `/login${location.search}`;
    const id = p.get('client_id');
    if (user && id) api(`/api/auth/oauth2/public-client?client_id=${encodeURIComponent(id)}`).then((c) => setClient(c.client_name ?? c.name ?? id)).catch(() => {});
  }, [user]);

  const respond = async (accept: boolean) => {
    setBusy(true); setErr('');
    try { const r = await post('/api/auth/oauth2/consent', { accept, oauth_query: location.search.slice(1) }); setRedirecting(true); location.href = r.url ?? r.redirect_uri; }
    catch (e: any) { setErr(e.message); setBusy(false); }
  };

  return (
    <>
    {redirecting && <RedirectOverlay />}
    <AuthShell title={t('consent.title')} subtitle={user ? t('consent.as', { email: user.email }) : undefined}>
      {err && <Alert>{err}</Alert>}
      <p className="mb-4 text-sm text-slate-300">
        <Trans i18nKey="consent.body" values={{ client }} components={[<span key="0" />, <b key="1" className="text-white" />]} />
      </p>
      <ul className="mb-6 space-y-2">
        {scopes.map((s) => (
          <li key={s} className="flex items-start gap-2 text-sm text-slate-200">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />{t(`consent.scopes.${s}`, { defaultValue: s })}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" disabled={busy} onClick={() => respond(false)} className="border-slate-700 bg-slate-950 text-white hover:bg-slate-800 hover:text-white">{t('consent.deny')}</Button>
        <Button disabled={busy} onClick={() => respond(true)} className="bg-linear-to-r from-brand-500 to-orange-500 text-slate-950 hover:brightness-105">{t('consent.allow')}</Button>
      </div>
    </AuthShell>
    </>
  );
}
