import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { i18n, t } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');

  const setLang = (lng: 'en' | 'ja') => {
    void i18n.changeLanguage(lng);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('kf_locale', lng);
    }
  };

  return (
    <div
      role="group"
      aria-label={t('common.languageSwitcher')}
      className={`inline-flex items-center rounded-full border border-black/10 dark:border-white/15 bg-[var(--surface)]/80 backdrop-blur-md p-0.5 text-xs font-bold shadow-[0_2px_10px_-4px_rgba(15,71,99,0.25)] ${className}`}
    >
      <Globe className="w-3.5 h-3.5 mx-1.5 opacity-60 shrink-0" />
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={!isJa}
        className={`px-2.5 py-1 rounded-full transition-all duration-200 cursor-pointer ${
          !isJa
            ? 'bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white shadow-xs'
            : 'text-[var(--sumi)] opacity-70 hover:opacity-100 hover:bg-[var(--ai-tint)]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('ja')}
        aria-pressed={isJa}
        className={`px-2.5 py-1 rounded-full transition-all duration-200 cursor-pointer ${
          isJa
            ? 'bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white shadow-xs'
            : 'text-[var(--sumi)] opacity-70 hover:opacity-100 hover:bg-[var(--ai-tint)]'
        }`}
      >
        日本語
      </button>
    </div>
  );
}
