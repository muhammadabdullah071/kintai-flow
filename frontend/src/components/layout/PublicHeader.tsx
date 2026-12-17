import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { KintaiLogo } from '../ui/KintaiLogo';
import { ThemeToggle } from '../ui/ThemeToggle';

export function PublicHeader() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const goSection = (id: string) => {
    if (location.pathname === '/') {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    navigate('/', { state: { scrollTo: id } });
  };

  const sectionLinks = [
    { id: 'services', label: t('nav.services') },
    { id: 'compliance-features', label: t('nav.compliance') },
    { id: 'live-simulator', label: t('nav.calculator') },
  ];
  const isAbout = location.pathname === '/about';

  return (
    <header
      className={`fixed inset-x-0 z-50 px-3 sm:px-6 pointer-events-none transition-all duration-500 ease-out ${
        scrolled ? 'top-2' : 'top-3'
      }`}
    >
      <div
        className={`kf-nav-glass pointer-events-auto max-w-7xl mx-auto px-4 sm:px-6 rounded-2xl border ring-1 ring-[var(--line)] flex items-center justify-between gap-3 transition-[height,box-shadow,border-color] duration-500 ease-out ${
          scrolled
            ? 'kf-nav-glass-strong h-14 border-[var(--line)] shadow-[var(--shadow-md)]'
            : 'h-16 border-[var(--line)] shadow-[var(--shadow-sm)]'
        }`}
      >
        <Link
          to="/"
          aria-label="Kintai Flow Home"
          className="shrink-0"
          onClick={() => {
            if (location.pathname === '/') window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <KintaiLogo size={34} />
        </Link>

        <nav className="hidden lg:flex items-center gap-1 text-xs font-bold whitespace-nowrap">
          {sectionLinks.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => goSection(item.id)}
              className="px-3.5 py-2 rounded-xl hover:bg-[var(--ai)]/10 hover:text-[var(--ai)] transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
          <Link
            to="/about"
            aria-current={isAbout ? 'page' : undefined}
            className={`relative px-3.5 py-2 rounded-xl transition-colors ${
              isAbout ? 'text-[var(--ai)]' : 'hover:bg-[var(--ai)]/10 hover:text-[var(--ai)]'
            }`}
          >
            {t('nav.about')}
            {isAbout && (
              <span
                aria-hidden
                className="absolute inset-x-3.5 bottom-1 h-[2px] rounded-full bg-gradient-to-r from-[var(--ai)] via-[var(--ai-light)] to-[var(--shu)]"
              />
            )}
          </Link>
          <Link
            to="/kiosk/sakura-shibuya"
            className="px-3.5 py-2 rounded-xl hover:bg-[var(--ai)]/10 hover:text-[var(--ai)] transition-colors"
          >
            {t('nav.kiosk')}
          </Link>
        </nav>

        <div className="flex items-center gap-2 text-xs shrink-0 whitespace-nowrap">
          <ThemeToggle />
          <LanguageSwitcher />
          <Link
            to="/login"
            className="px-3.5 py-2 rounded-xl border border-[var(--ai)]/30 text-[var(--ai)] font-bold hover:bg-[var(--ai)]/8 transition-colors"
          >
            {t('auth.signIn')}
          </Link>
          <Link
            to="/register"
            className="hidden sm:inline-flex items-center px-4 py-2 rounded-xl bg-gradient-to-r from-[#165E83] to-[#1E78A6] text-white font-bold shadow-md shadow-[#165E83]/25 hover:opacity-95 transition-opacity"
          >
            {t('auth.getStarted')}
          </Link>
        </div>
      </div>
    </header>
  );
}
