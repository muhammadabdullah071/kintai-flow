import { useEffect, useState } from 'react';
import { ArrowRight, MapPin, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { apiFetch } from '../../lib/http';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { KintaiLogo } from '../ui/KintaiLogo';
import { ThemeToggle } from '../ui/ThemeToggle';

interface FooterCafe {
  code: string;
  nameEn: string;
  nameJa: string;
}

export function PublicFooter() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const location = useLocation();
  const navigate = useNavigate();
  const [cafes, setCafes] = useState<FooterCafe[]>([]);

  useEffect(() => {
    let alive = true;
    apiFetch<{ data: FooterCafe[] }>('/kiosk/stores', { skipAuthRefresh: true })
      .then((r) => {
        if (alive) setCafes((r.data ?? []).slice(0, 5));
      })
      .catch(() => {
        if (alive) setCafes([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const goSection = (id: string) => {
    if (location.pathname === '/') {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    navigate('/', { state: { scrollTo: id } });
  };

  return (
    <footer className="relative mt-auto overflow-hidden border-t border-[var(--line)] bg-gradient-to-b from-[var(--footer-from)] via-[var(--surface-soft)] to-[var(--washi-deep)]/70 text-[var(--sumi)]">
      <div className="h-1 kf-hairline-tricolor" />
      <div className="kf-drift pointer-events-none absolute -left-24 top-0 h-64 w-64 rounded-full bg-[var(--ai)]/10 blur-3xl" />
      <div className="kf-drift pointer-events-none absolute -right-20 bottom-0 h-72 w-72 rounded-full bg-[var(--sakura)]/30 blur-3xl [animation-delay:-9s]" />
      <div className="kf-aurora pointer-events-none absolute left-1/2 top-10 h-48 w-48 -translate-x-1/2 rounded-full bg-[var(--yamabuki)]/10 blur-3xl" />

      <div className="relative mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-14 sm:px-6 md:grid-cols-12">
        <div className="space-y-4 md:col-span-4">
          <Link
            to="/"
            aria-label="Kintai Flow Home"
            className="inline-flex"
            onClick={() => {
              if (location.pathname === '/') window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <KintaiLogo size={36} />
          </Link>
          <p className="max-w-sm text-xs leading-relaxed text-[var(--sumi-soft)]">{t('landing.footerDesc')}</p>
          <p className="max-w-sm text-xs leading-relaxed font-semibold text-[var(--ai)]">{t('landing.footerTagline')}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ai)]/15 bg-[var(--surface)]/70 px-3 py-1.5 text-[11px] font-bold text-[var(--ai)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {t('landing.trust1Title')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)]/70 px-3 py-1.5 text-[11px] font-bold text-[var(--sumi-soft)]">
              <MapPin className="h-3.5 w-3.5 text-[var(--shu)]" />
              {t('landing.footerBuiltIn')}
            </span>
          </div>
        </div>

        <div className="space-y-3 md:col-span-2">
          <div className="kf-eyebrow">{t('landing.footerProduct')}</div>
          <div className="flex flex-col items-start gap-2 text-xs font-semibold text-[var(--sumi-soft)]">
            <button type="button" onClick={() => goSection('services')} className="hover:text-[var(--ai)] transition-colors cursor-pointer">
              {t('nav.services')}
            </button>
            <button type="button" onClick={() => goSection('compliance-features')} className="hover:text-[var(--ai)] transition-colors cursor-pointer">
              {t('nav.compliance')}
            </button>
            <button type="button" onClick={() => goSection('live-simulator')} className="hover:text-[var(--ai)] transition-colors cursor-pointer">
              {t('nav.calculator')}
            </button>
            <Link to="/about" className="hover:text-[var(--ai)] transition-colors">
              {t('nav.about')}
            </Link>
            <Link to="/kiosk/sakura-shibuya" className="hover:text-[var(--ai)] transition-colors">
              {t('nav.kiosk')}
            </Link>
          </div>
        </div>

        <div className="space-y-3 md:col-span-3">
          <div className="kf-eyebrow">{t('landing.footerStores')}</div>
          <div className="flex flex-col items-start gap-2 text-xs font-semibold text-[var(--sumi-soft)]">
            {cafes.length === 0 && <span className="text-[11px] text-[var(--sumi-soft)]/70">{t('common.loading')}</span>}
            {cafes.map((cafe) => (
              <Link
                key={cafe.code}
                to={`/kiosk/${cafe.code}`}
                className="group inline-flex items-center gap-1.5 hover:text-[var(--ai)] transition-colors"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--matcha)] kf-pulse-ring" />
                {isJa ? cafe.nameJa : cafe.nameEn}
                <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0" />
              </Link>
            ))}
          </div>
        </div>

        <div className="md:col-span-3">
          <div className="relative overflow-hidden rounded-2xl border border-[var(--ai)]/15 bg-gradient-to-br from-[var(--ai-tint)] via-[var(--surface)] to-[var(--sakura-soft)] p-5 shadow-[var(--shadow-sm)]">
            <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-[var(--ai)]/10 blur-2xl kf-drift" />
            <div className="relative space-y-2">
              <div className="text-sm font-extrabold tracking-tight">{t('landing.footerDemoCta')}</div>
              <p className="text-[11px] leading-relaxed text-[var(--sumi-soft)]">{t('landing.footerDemoCtaSub')}</p>
              <div className="flex flex-wrap gap-2 pt-2">
                <Link to="/register" className="kf-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold group">
                  {t('auth.getStarted')}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link to="/login" className="kf-btn-soft inline-flex items-center rounded-xl px-4 py-2 text-xs font-bold">
                  {t('auth.signIn')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="relative mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] px-4 py-4 text-[11px] text-[var(--sumi-soft)] sm:px-6">
        <span>
          © 2026 {t('app.title')}. {t('app.legalNotice')}
        </span>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </div>
    </footer>
  );
}
