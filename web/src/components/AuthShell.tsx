import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { LanguageSwitcher } from './LanguageSwitcher';

/** Khung chung cho Login / Consent / Error: ảnh bên trái, thẻ bên phải. */
export function AuthShell({ title, subtitle, children }: { title: ReactNode; subtitle?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen bg-slate-950">
      <div className="relative hidden flex-[1.4] flex-col justify-between overflow-hidden p-12 text-white md:flex">
        <img src="/mpclub-common.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-linear-to-t from-slate-950/90 via-slate-950/40 to-slate-950/70" />
        <div className="relative font-extrabold tracking-wide">
          MPC
          <small className="block text-[0.62rem] font-bold tracking-widest text-brand-500">MOBILE PROGRAMING CLUB</small>
        </div>
        <div className="relative">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-brand-500">{t('login.sideLabel')}</p>
          <h1 className="mb-2 text-3xl font-extrabold leading-tight">
            <Trans i18nKey="login.sideTitle" components={[<span key="0" />, <br key="1" />, <span key="2" className="text-brand-500" />]} />
          </h1>
          <p className="text-sm text-slate-300">{t('login.sideSubtitle')}</p>
        </div>
      </div>
      <div className="relative flex flex-1 items-center justify-center px-4 py-12">
        <LanguageSwitcher />
        <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-slate-800 p-2">
              <img src="/logo.png" alt="MPC" className="h-full w-full rounded-full object-cover" />
            </div>
            <h2 className="mt-1 text-lg font-semibold text-white">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
          </div>
          {children}
          <div className="mt-6 text-center text-xs text-slate-500">© {new Date().getFullYear()} {t('common.rights')}</div>
        </div>
      </div>
    </div>
  );
}

export const Alert = ({ kind = 'error', children }: { kind?: 'error' | 'ok'; children: ReactNode }) => (
  <div className={`mb-4 rounded-md border px-3 py-2 text-sm ${kind === 'error' ? 'border-red-900 bg-red-950 text-red-300' : 'border-green-900 bg-green-950 text-green-300'}`}>{children}</div>
);
