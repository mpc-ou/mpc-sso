import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuthShell } from '@/components/AuthShell';
import { Button } from '@/components/ui/button';

export default function ErrorPage() {
  const { t } = useTranslation();
  const p = new URLSearchParams(location.search);
  const code = p.get('error') ?? '';
  const msg = t(`errorPage.codes.${code}`, { defaultValue: '' }) || p.get('error_description') || t('errorPage.unknown');
  return (
    <AuthShell title={t('errorPage.title')}>
      <div className="mb-6 flex items-start gap-3 rounded-md border border-red-900 bg-red-950 p-3 text-sm text-red-300">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>{msg}</span>
      </div>
      <Button className="w-full bg-linear-to-r from-brand-500 to-orange-500 text-slate-950" onClick={() => (location.href = '/login')}>{t('common.back')}</Button>
      {code && <p className="mt-4 text-center text-xs text-slate-600">{code}</p>}
    </AuthShell>
  );
}
