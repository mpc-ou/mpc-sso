import { Mail, KeyRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AuthShell } from '@/components/AuthShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, post } from '@/lib/api';
import { RedirectOverlay } from '@/components/RedirectOverlay';
import { resumeAfterLogin } from '@/lib/session';

const submitCls = 'w-full bg-linear-to-r from-brand-500 to-orange-500 text-slate-950 hover:brightness-105';
const inputCls = 'border-slate-700 bg-slate-950 pl-8 text-white placeholder:text-slate-600';

export default function LoginPage() {
  const { t } = useTranslation();
  const params = new URLSearchParams(location.search);
  const [client, setClient] = useState<string>();
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cooldown, setCooldown] = useState(0);
  // Quay lại từ Google đã có session → đang chuyển hướng: che form bằng lớp phủ thay vì nháy trang đăng nhập.
  const [redirecting, setRedirecting] = useState(true);
  const go = () => { setRedirecting(true); resumeAfterLogin(); };

  useEffect(() => {
    api('/api/auth/get-session').then((s) => (s?.user ? go() : setRedirecting(false))).catch(() => setRedirecting(false));
    const id = params.get('client_id');
    if (id) post('/api/auth/oauth2/public-client-prelogin', { client_id: id, oauth_query: location.search.slice(1) }).then((c) => setClient(c.client_name ?? c.name)).catch(() => {});
  }, []);
  useEffect(() => { if (cooldown > 0) { const x = setTimeout(() => setCooldown(cooldown - 1), 1000); return () => clearTimeout(x); } }, [cooldown]);

  const fail = (e: any) => setErr(t(`login.errors.${e.code}`, { defaultValue: t('login.errors.generic') }));

  const google = async () => {
    setErr('');
    try { const r = await post('/api/auth/sign-in/social', { provider: 'google', callbackURL: location.pathname + location.search, errorCallbackURL: '/error' }); location.href = r.url; }
    catch (e) { fail(e); }
  };
  const send = async (e?: FormEvent) => {
    e?.preventDefault(); setErr(''); setBusy(true);
    try { await post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' }); setSent(true); setCooldown(60); }
    catch (x) { fail(x); } finally { setBusy(false); }
  };
  const verify = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await post('/api/auth/sign-in/email-otp', { email, otp }); go(); }
    catch (x) { fail(x); setBusy(false); }
  };

  return (
    <>
    {redirecting && <RedirectOverlay />}
    <AuthShell title={client ? t('login.headingClient', { client }) : t('login.heading')} subtitle={t('login.subtitle')}>
      {err && <Alert>{err}</Alert>}
      <Button type="button" variant="outline" onClick={google} className="w-full gap-2 border-slate-700 bg-slate-950 py-5 text-white hover:bg-slate-800 hover:text-white">
        <img src="/google-icon.svg" alt="" className="h-4 w-4" />{t('login.google')}
      </Button>
      <div className="my-5 flex items-center gap-3 text-[0.68rem] uppercase tracking-widest text-slate-500">
        <span className="h-px flex-1 bg-slate-800" />{t('login.divider')}<span className="h-px flex-1 bg-slate-800" />
      </div>
      {!sent ? (
        <form onSubmit={send} className="space-y-4">
          <div>
            <Label htmlFor="email" className="mb-2 text-slate-300">{t('common.email')}</Label>
            <div className="relative">
              <Mail className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input id="email" type="email" required autoComplete="email" placeholder={t('login.emailPlaceholder')} className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <Button type="submit" className={submitCls} disabled={busy}>{busy ? t('login.sending') : t('login.sendCode')}</Button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-4">
          <Alert kind="ok">{t('login.codeSent', { email })}</Alert>
          <div>
            <Label htmlFor="otp" className="mb-2 text-slate-300">{t('login.codeLabel')}</Label>
            <div className="relative">
              <KeyRound className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input id="otp" required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" className={`${inputCls} tracking-[0.4em]`} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
            </div>
          </div>
          <Button type="submit" className={submitCls} disabled={busy || otp.length !== 6}>{busy ? t('login.verifying') : t('login.verify')}</Button>
          <div className="flex justify-between text-xs">
            <button type="button" className="font-semibold text-slate-400 hover:text-slate-200 hover:underline" onClick={() => { setSent(false); setOtp(''); setErr(''); }}>{t('login.changeEmail')}</button>
            <button type="button" disabled={cooldown > 0 || busy} className="font-semibold text-brand-500 hover:underline disabled:text-slate-600 disabled:no-underline" onClick={() => send()}>
              {cooldown > 0 ? t('login.resendIn', { s: cooldown }) : t('login.resend')}
            </button>
          </div>
        </form>
      )}
    </AuthShell>
    </>
  );
}
