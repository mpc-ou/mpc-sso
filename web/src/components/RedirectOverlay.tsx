import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Lớp phủ toàn màn hình khi đang chuyển hướng (sau Google/OTP, trước khi quay về ứng dụng). */
export function RedirectOverlay() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-slate-950/90 backdrop-blur-sm">
      <Loader2 className="h-10 w-10 animate-spin text-brand-500" />
      <p className="text-sm font-medium text-slate-200">{t('login.redirecting')}</p>
    </div>
  );
}
