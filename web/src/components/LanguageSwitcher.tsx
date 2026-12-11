import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export function LanguageSwitcher({ className = 'absolute top-4 right-4 z-10' }: { className?: string }) {
  const { i18n } = useTranslation();
  const cur = i18n.language?.startsWith('en') ? 'en' : 'vi';
  return (
    <Button variant="outline" size="sm" type="button" className={className} onClick={() => i18n.changeLanguage(cur === 'vi' ? 'en' : 'vi')}>
      {cur === 'vi' ? '🇻🇳 VI' : '🇬🇧 EN'}
    </Button>
  );
}
