import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { i18n } = useTranslation();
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
      aria-label="Language switcher"
      className={`inline-flex items-center rounded-lg border border-black/15 dark:border-white/15 bg-[var(--surface)] p-0.5 text-xs font-bold shadow-xs ${className}`}
    >
      <Globe className="w-3.5 h-3.5 mx-1.5 opacity-60 shrink-0" />
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={!isJa}
        className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
          !isJa
            ? 'bg-[var(--ai)] text-white shadow-xs'
            : 'text-[var(--sumi)] opacity-75 hover:opacity-100'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('ja')}
        aria-pressed={isJa}
        className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
          isJa
            ? 'bg-[var(--ai)] text-white shadow-xs'
            : 'text-[var(--sumi)] opacity-75 hover:opacity-100'
        }`}
      >
        日本語
      </button>
    </div>
  );
}
