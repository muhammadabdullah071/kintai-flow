import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CalendarClock,
  Check,
  Clock,
  Compass,
  Fingerprint,
  Gauge,
  Languages,
  LogIn,
  MapPin,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  demoLoginThunk,
  fetchProfileThunk,
  loginThunk,
  registerThunk,
  Role,
  useAppDispatch,
  useAppSelector,
} from '../app/store';
import { PublicFooter } from '../components/layout/PublicFooter';
import { PublicHeader } from '../components/layout/PublicHeader';
import { KintaiLogo } from '../components/ui/KintaiLogo';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { Reveal } from '../components/ui/Reveal';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { apiFetch, getApiBaseUrl, getApiError, refreshAccessToken } from '../lib/http';
import { staffPhotoFor } from '../lib/staffPhotos';
import { storeImageFor } from '../lib/storeImages';

function Petals() {
  const petals = [
    { left: '6%', delay: '0s', duration: '11s' },
    { left: '18%', delay: '3.5s', duration: '13s' },
    { left: '32%', delay: '1.5s', duration: '10s' },
    { left: '48%', delay: '5s', duration: '14s' },
    { left: '64%', delay: '2.2s', duration: '12s' },
    { left: '78%', delay: '6.5s', duration: '15s' },
    { left: '90%', delay: '4s', duration: '11s' },
  ];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {petals.map((p, i) => (
        <span
          key={i}
          className="kf-petal"
          style={{ left: p.left, animationDelay: p.delay, animationDuration: p.duration }}
        />
      ))}
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
    </svg>
  );
}

function useGoogleAuth() {
  const { t } = useTranslation();
  const [availability, setAvailability] = useState<'unknown' | 'enabled' | 'disabled'>('unknown');
  const [notice, setNotice] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    let alive = true;
    apiFetch<{ data: { enabled: boolean } }>('/auth/google/config', { skipAuthRefresh: true })
      .then((r) => {
        if (alive) setAvailability(r.data.enabled ? 'enabled' : 'disabled');
      })
      .catch(() => {
        if (alive) setAvailability('disabled');
      });
    return () => {
      alive = false;
    };
  }, []);

  const startGoogle = async () => {
    setNotice(null);
    let enabled = availability === 'enabled';
    if (availability === 'unknown') {
      try {
        const r = await apiFetch<{ data: { enabled: boolean } }>('/auth/google/config', { skipAuthRefresh: true });
        enabled = r.data.enabled;
        setAvailability(enabled ? 'enabled' : 'disabled');
      } catch {
        enabled = false;
        setAvailability('disabled');
      }
    }
    if (!enabled) {
      setNotice(t('errors.googleNotConfigured'));
      return;
    }
    setRedirecting(true);
    window.location.assign(`${getApiBaseUrl()}/auth/google/start`);
  };

  return { availability, notice, redirecting, startGoogle };
}

function GoogleAuthButton({ auth, delayMs }: { auth: ReturnType<typeof useGoogleAuth>; delayMs: number }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2 kf-fade-in" style={{ animationDelay: `${delayMs}ms` }}>
      <motion.button
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.98 }}
        type="button"
        onClick={auth.startGoogle}
        disabled={auth.redirecting}
        className="kf-btn-soft w-full h-11 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-70"
      >
        {auth.redirecting ? (
          <span
            aria-hidden
            className="w-4 h-4 rounded-full border-2 border-[var(--ai)]/25 border-t-[var(--ai)] animate-spin"
          />
        ) : (
          <GoogleIcon />
        )}
        <span>{t('auth.continueGoogle')}</span>
      </motion.button>
      <AnimatePresence initial={false}>
        {auth.notice && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -6, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -6, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-2.5 rounded-xl bg-[var(--yamabuki-tint)] border border-[var(--yamabuki)]/30 text-[11px] font-semibold leading-relaxed text-[var(--sumi)]">
              {auth.notice}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AuthHeader() {
  const { t } = useTranslation();
  return (
    <header className="kf-nav-glass kf-nav-sticky z-40 border-b border-[var(--line)] px-4 sm:px-8 h-16 flex items-center justify-between">
      <Link to="/" className="flex items-center">
        <KintaiLogo size={34} />
      </Link>
      <div className="flex items-center gap-3 text-xs">
        <ThemeToggle />
        <LanguageSwitcher />
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 font-bold text-[var(--ai)] hover:text-[var(--ai-deep)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t('app.backHome')}
        </Link>
      </div>
    </header>
  );
}

function HankoSeal({ char, className = '' }: { char: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-flex items-center justify-center w-9 h-9 rounded-[10px] border-2 border-[#d9482b] text-[#d9482b] font-extrabold text-base leading-none rotate-[-6deg] bg-white/80 shadow-[0_6px_14px_-8px_rgba(217,72,43,0.6)] ${className}`}
      style={{ fontFamily: '"Noto Sans JP", sans-serif' }}
    >
      {char}
    </span>
  );
}

function AuthVisualPanel({
  image,
  imageAlt,
  sealChar,
  badge,
  title,
  items,
  chips,
}: {
  image: string;
  imageAlt: string;
  sealChar: string;
  badge: string;
  title: string;
  items?: string[];
  chips?: string[];
}) {
  return (
    <div className="relative hidden lg:flex flex-col justify-between p-7 overflow-hidden bg-[#fbf8f1] min-h-[540px]">
      <img src={image} alt={imageAlt} className="kf-kenburns absolute inset-0 w-full h-full object-cover object-center" />
      <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(251,248,241,0.97)_0%,rgba(251,248,241,0.86)_24%,rgba(251,248,241,0.38)_52%,rgba(251,248,241,0.04)_78%,rgba(255,255,255,0)_100%)]" />
      <div className="absolute inset-0 bg-gradient-to-r from-white/15 via-transparent to-white/10" />
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="kf-petal" style={{ left: '12%', animationDelay: '1s', animationDuration: '12s' }} />
        <span className="kf-petal" style={{ left: '52%', animationDelay: '5s', animationDuration: '14s' }} />
        <span className="kf-petal" style={{ left: '82%', animationDelay: '8s', animationDuration: '11s' }} />
      </div>
      <div className="relative z-10 flex items-start justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/75 px-3 py-1.5 text-[11px] font-bold text-[#1f2630] shadow-[0_10px_24px_-16px_rgba(15,71,99,0.55)] backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-[#d9482b] kf-pulse-ring" />
          {badge}
        </span>
        <div className="flex flex-col items-center gap-2 kf-float">
          <HankoSeal char={sealChar} />
          <span
            lang="ja"
            className="rounded-full border border-white/70 bg-white/70 px-2 py-2.5 text-[11px] font-extrabold tracking-[0.32em] text-[#0f4763] shadow-[0_10px_24px_-16px_rgba(15,71,99,0.55)] backdrop-blur-md [writing-mode:vertical-rl]"
            style={{ fontFamily: '"Noto Sans JP", sans-serif' }}
          >
            勤怠フロー
          </span>
        </div>
      </div>
      <div className="relative z-10 space-y-3.5">
        <span className="block kf-tricolor-bar h-1 w-14 rounded-full" />
        <h2 className="text-[22px] font-extrabold leading-snug text-[#16212b] kf-serif [word-break:auto-phrase] [text-shadow:0_1px_0_rgba(255,255,255,0.6)]">
          {title}
        </h2>
        {items && (
          <ul className="space-y-2">
            {items.map((item, idx) => (
              <li
                key={item}
                className="kf-fade-in flex items-center gap-2.5 rounded-xl border border-white/70 bg-white/70 px-3 py-2 text-xs font-semibold text-[#1f2630] shadow-[0_10px_26px_-20px_rgba(15,71,99,0.6)] backdrop-blur-md"
                style={{ animationDelay: `${180 + idx * 90}ms` }}
              >
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#165e83] text-white">
                  <Check className="h-3 w-3" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        )}
        {chips && (
          <div className="flex flex-wrap gap-2">
            {chips.map((chip) => (
              <span
                key={chip}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/70 px-2.5 py-1 text-[11px] font-bold text-[#1f2630] backdrop-blur-md"
              >
                <Sparkles className="h-3 w-3 text-[#d9482b]" />
                {chip}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const googleErrorParam = searchParams.get('google_error');
  const googleAuth = useGoogleAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const googleError = googleErrorParam
    ? t(googleErrorParam === 'not_configured' ? 'errors.googleNotConfigured' : 'errors.googleAuthFailed')
    : null;
  const shownError = error ?? googleError;

  const clearGoogleError = () => {
    if (searchParams.has('google_error')) setSearchParams({}, { replace: true });
  };

  const completeAndGo = async () => {
    await dispatch(fetchProfileThunk()).unwrap();
    navigate('/app/dashboard');
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    clearGoogleError();
    setSubmitting(true);
    try {
      await dispatch(loginThunk({ email, password })).unwrap();
      await completeAndGo();
    } catch (err) {
      const apiErr = getApiError(err);
      setError(apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network'));
    } finally {
      setSubmitting(false);
    }
  };

  const onDemo = async (role: Role) => {
    setError(null);
    clearGoogleError();
    try {
      await dispatch(demoLoginThunk(role)).unwrap();
      await completeAndGo();
    } catch (err) {
      const apiErr = getApiError(err);
      setError(apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network'));
    }
  };

  return (
    <div className="min-h-screen lg:h-screen kf-paper text-[var(--sumi)] flex flex-col relative overflow-x-hidden lg:overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[var(--ai)]/12 blur-3xl kf-aurora" />
      <div aria-hidden className="pointer-events-none absolute bottom-[-6rem] right-[-4rem] h-96 w-96 rounded-full bg-[var(--sakura)]/35 blur-3xl kf-aurora [animation-delay:-6s]" />
      <div aria-hidden className="pointer-events-none absolute top-1/3 right-1/4 h-52 w-52 rounded-full bg-[var(--yamabuki)]/10 blur-3xl kf-drift" />
      <Petals />
      <AuthHeader />

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-4 sm:py-5 min-h-0">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="relative w-full max-w-[1000px] rounded-[1.75rem] p-[1.5px] kf-animated-border shadow-[0_36px_90px_-40px_rgba(15,71,99,0.45)]"
        >
          <div className="rounded-[calc(1.75rem-1.5px)] overflow-hidden bg-[var(--surface)] grid lg:grid-cols-12 lg:h-[min(620px,calc(100vh-120px))]">
            <div className="lg:col-span-5 flex">
              <AuthVisualPanel
                image="/images/washi_auth_login_team_light.png"
                imageAlt={isJa ? 'カフェで笑顔で働くスタッフ' : 'Smiling cafe staff at work'}
                sealChar="勤"
                badge={t('auth.chip36')}
                title={t('landing.headline')}
                items={[t('auth.onboardCheck1'), t('auth.onboardCheck2'), t('auth.onboardCheck3')]}
              />
            </div>

            <div className="lg:col-span-7 px-5 py-5 sm:px-8 sm:py-6 lg:px-10 flex flex-col justify-center">
              <div className="w-full max-w-[420px] mx-auto space-y-3.5">
                <div className="space-y-1 kf-fade-in" style={{ animationDelay: '80ms' }}>
                  <span className="kf-eyebrow">{t('auth.signIn')}</span>
                  <h1 className="text-[24px] sm:text-[26px] font-extrabold tracking-tight leading-tight">{t('auth.loginTitle')}</h1>
                  <p className="text-[13px] text-[var(--sumi-soft)]">{t('auth.loginSubtitle')}</p>
                </div>

                <GoogleAuthButton auth={googleAuth} delayMs={140} />

                <div className="relative flex items-center kf-fade-in" style={{ animationDelay: '190ms' }}>
                  <div className="flex-1 border-t border-[var(--line)]" />
                  <span className="px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[var(--sumi-soft)]/70">{t('common.or')}</span>
                  <div className="flex-1 border-t border-[var(--line)]" />
                </div>

                <form onSubmit={onSubmit} className="space-y-2.5 kf-fade-in" style={{ animationDelay: '230ms' }}>
                  {shownError && (
                    <div role="alert" className="p-2.5 rounded-xl bg-[var(--kurenai-tint)] border border-[var(--kurenai)]/20 text-[var(--kurenai)] text-xs font-semibold">
                      {shownError}
                    </div>
                  )}
                  <label className="block space-y-1 text-xs">
                    <span className="font-bold text-[var(--sumi-soft)]">{t('auth.email')}</span>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="kf-input h-10 px-3.5 text-sm"
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="font-bold text-[var(--sumi-soft)]">{t('auth.password')}</span>
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="kf-input h-10 px-3.5 text-sm"
                    />
                  </label>
                  <motion.button
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={submitting}
                    className="kf-btn-primary w-full h-11 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
                  >
                    <LogIn className="w-4 h-4" />
                    {t('auth.signIn')}
                  </motion.button>
                </form>

                <div className="rounded-2xl border border-[var(--line)] bg-[var(--washi)]/70 p-2.5 space-y-1.5 kf-fade-in" style={{ animationDelay: '300ms' }}>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[var(--sumi-soft)]">
                      {t('auth.demoAccess')}
                    </span>
                    <span className="h-px flex-1 bg-[var(--line)]" />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <motion.button
                      whileHover={{ y: -3, scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => onDemo('MANAGER')}
                      className="group h-10 px-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--sumi)] text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap hover:border-[var(--ai)]/40 hover:bg-[var(--ai-tint)]/60 transition-all cursor-pointer"
                    >
                      <Briefcase className="w-3.5 h-3.5 text-[var(--ai)] transition-transform group-hover:scale-110" />
                      {t('dashboard.managerTag')}
                    </motion.button>
                    <motion.button
                      whileHover={{ y: -3, scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => onDemo('STAFF')}
                      className="group h-10 px-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--sumi)] text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap hover:border-[var(--shu)]/40 hover:bg-[var(--shu-tint)]/50 transition-all cursor-pointer"
                    >
                      <UserRound className="w-3.5 h-3.5 text-[var(--shu)] transition-transform group-hover:scale-110" />
                      {t('dashboard.staffTag')}
                    </motion.button>
                    <motion.button
                      whileHover={{ y: -3, scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => onDemo('OWNER')}
                      className="group h-10 px-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--sumi)] text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap hover:border-[var(--matcha)]/50 hover:bg-[var(--matcha)]/10 transition-all cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--matcha)] transition-transform group-hover:scale-110" />
                      {t('dashboard.ownerTag')}
                    </motion.button>
                  </div>
                </div>

                <div className="text-center text-xs text-[var(--sumi-soft)] kf-fade-in" style={{ animationDelay: '360ms' }}>
                  <Link to="/register" className="text-[var(--ai)] font-bold hover:underline">
                    {t('auth.noAccount')}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}

export function GoogleCallbackPage() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((s) => s.auth.user);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (user) {
      navigate('/app/dashboard', { replace: true });
      return;
    }
    let alive = true;
    (async () => {
      try {
        const token = await refreshAccessToken();
        if (!token) throw new Error('missing session');
        await dispatch(fetchProfileThunk()).unwrap();
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [dispatch, navigate, user]);

  return (
    <div className="min-h-screen kf-paper text-[var(--sumi)] flex flex-col relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[var(--ai)]/12 blur-3xl kf-aurora" />
      <div aria-hidden className="pointer-events-none absolute bottom-[-6rem] right-[-4rem] h-96 w-96 rounded-full bg-[var(--sakura)]/35 blur-3xl kf-aurora [animation-delay:-6s]" />
      <Petals />
      <AuthHeader />
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="relative w-full max-w-md rounded-[2rem] p-[1.5px] kf-animated-border shadow-[0_36px_90px_-40px_rgba(15,71,99,0.45)]"
        >
          <div className="rounded-[calc(2rem-1.5px)] bg-[var(--surface)] p-8 text-center space-y-4 overflow-hidden relative">
            <div aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[var(--ai)]/10 blur-3xl kf-drift" />
            <div className="relative mx-auto w-14 h-14 rounded-2xl bg-[var(--washi)] border border-[var(--line)] grid place-items-center shadow-[var(--shadow-sm)]">
              <GoogleIcon />
            </div>
            {failed ? (
              <>
                <div className="space-y-1.5">
                  <h1 className="text-lg font-extrabold tracking-tight">{t('auth.googleCallbackFailedTitle')}</h1>
                  <p className="text-xs text-[var(--sumi-soft)] leading-relaxed">{t('errors.googleAuthFailed')}</p>
                </div>
                <div role="alert" className="p-2.5 rounded-xl bg-[var(--kurenai-tint)] border border-[var(--kurenai)]/20 text-[var(--kurenai)] text-xs font-semibold">
                  {t('auth.googleCallbackFailedTitle')}
                </div>
                <Link
                  to="/login"
                  className="kf-btn-primary inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-xl text-sm font-bold"
                >
                  {t('auth.signIn')}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h1 className="text-lg font-extrabold tracking-tight">{t('auth.googleCallbackTitle')}</h1>
                  <p className="text-xs text-[var(--sumi-soft)] leading-relaxed">{t('auth.googleCallbackSub')}</p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-1" aria-hidden>
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--ai)] animate-bounce [animation-delay:-0.24s]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--ai-light)] animate-bounce [animation-delay:-0.12s]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--sakura)] animate-bounce" />
                </div>
                <div aria-hidden className="mx-auto h-1 w-40 rounded-full kf-hairline-tricolor" />
              </>
            )}
          </div>
        </motion.div>
      </main>
    </div>
  );
}

export function RegisterPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [companyNameJa, setCompanyNameJa] = useState('');
  const [companyNameKana, setCompanyNameKana] = useState('');
  const [companyNameEn, setCompanyNameEn] = useState('');
  const [storeNameJa, setStoreNameJa] = useState('');
  const [storeNameEn, setStoreNameEn] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerNameRomaji, setOwnerNameRomaji] = useState('');
  const [prefecture, setPrefecture] = useState('Tokyo');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const googleAuth = useGoogleAuth();

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await dispatch(
        registerThunk({
          companyNameJa,
          companyNameKana,
          companyNameEn,
          storeNameJa,
          storeNameEn,
          ownerName,
          ownerNameRomaji,
          prefecture,
          email,
          password,
        }),
      ).unwrap();
      await dispatch(fetchProfileThunk()).unwrap();
      navigate('/app/dashboard');
    } catch (err) {
      const apiErr = getApiError(err);
      setError(apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network'));
    } finally {
      setSubmitting(false);
    }
  };

  const field = 'kf-input h-10 px-3.5 text-sm';

  return (
    <div className="min-h-screen lg:h-screen kf-paper text-[var(--sumi)] flex flex-col relative overflow-x-hidden lg:overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[var(--ai)]/12 blur-3xl kf-aurora" />
      <div aria-hidden className="pointer-events-none absolute bottom-[-6rem] right-[-4rem] h-96 w-96 rounded-full bg-[var(--sakura)]/35 blur-3xl kf-aurora [animation-delay:-6s]" />
      <div aria-hidden className="pointer-events-none absolute top-1/3 right-1/4 h-52 w-52 rounded-full bg-[var(--yamabuki)]/10 blur-3xl kf-drift" />
      <Petals />
      <AuthHeader />

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-4 sm:py-5 min-h-0">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="relative w-full max-w-[1100px] rounded-[1.75rem] p-[1.5px] kf-animated-border shadow-[0_36px_90px_-40px_rgba(15,71,99,0.45)]"
        >
          <div className="rounded-[calc(1.75rem-1.5px)] overflow-hidden bg-[var(--surface)] grid lg:grid-cols-12 lg:h-[min(640px,calc(100vh-120px))]">
            <div className="lg:col-span-4 flex">
              <AuthVisualPanel
                image="/images/washi_auth_register_owner_light.png"
                imageAlt={isJa ? '新しいカフェを始めるオーナー' : 'Cafe owners opening a new store'}
                sealChar="桜"
                badge={t('registerForm.stepBadge')}
                title={t('auth.registerSubtitle')}
                chips={[t('auth.onboardCheck1'), t('auth.onboardCheck2'), t('auth.onboardCheck3')]}
              />
            </div>

            <div className="lg:col-span-8 px-5 py-5 sm:px-8 sm:py-6 flex flex-col justify-center">
              <div className="w-full max-w-2xl mx-auto space-y-3">
                <div className="flex items-start justify-between gap-4 kf-fade-in" style={{ animationDelay: '80ms' }}>
                  <div className="space-y-1">
                    <span className="kf-eyebrow">{t('auth.register')}</span>
                    <h1 className="text-[24px] sm:text-[26px] font-extrabold tracking-tight leading-tight">{t('auth.registerTitle')}</h1>
                    <p className="text-[13px] text-[var(--sumi-soft)]">{t('auth.registerSubtitle')}</p>
                  </div>
                  <span className="shrink-0 mt-1 inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full bg-[var(--shu-tint)] text-[var(--shu)]">
                    <Fingerprint className="h-3.5 w-3.5" />
                    {t('dashboard.ownerTag')}
                  </span>
                </div>

                <GoogleAuthButton auth={googleAuth} delayMs={140} />

                <div className="relative flex items-center kf-fade-in" style={{ animationDelay: '190ms' }}>
                  <div className="flex-1 border-t border-[var(--line)]" />
                  <span className="px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[var(--sumi-soft)]/70">{t('common.or')}</span>
                  <div className="flex-1 border-t border-[var(--line)]" />
                </div>

                <form onSubmit={onSubmit} className="space-y-2.5 kf-fade-in" style={{ animationDelay: '230ms' }}>
                  {error && (
                    <div role="alert" className="p-2.5 rounded-xl bg-[var(--kurenai-tint)] border border-[var(--kurenai)]/20 text-[var(--kurenai)] text-xs font-semibold">
                      {error}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold tracking-[0.14em] text-[var(--ai)]">01</span>
                      <span className="text-[11px] font-extrabold tracking-wide">{t('registerForm.secOrg')}</span>
                      <span className="h-px flex-1 bg-[var(--line)]" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input required placeholder={t('registerForm.companyJa')} value={companyNameJa} onChange={(e) => setCompanyNameJa(e.target.value)} className={field} />
                      <input required placeholder={t('registerForm.companyKana')} value={companyNameKana} onChange={(e) => setCompanyNameKana(e.target.value)} className={field} />
                      <input required placeholder={t('registerForm.companyEn')} value={companyNameEn} onChange={(e) => setCompanyNameEn(e.target.value)} className={field} />
                      <select value={prefecture} onChange={(e) => setPrefecture(e.target.value)} aria-label={t('registerForm.secOrg')} className={`${field} cursor-pointer`}>
                        <option value="Tokyo">{t('registerForm.prefTokyo')}</option>
                        <option value="Osaka">{t('registerForm.prefOsaka')}</option>
                        <option value="Fukuoka">{t('registerForm.prefFukuoka')}</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold tracking-[0.14em] text-[var(--ai)]">02</span>
                      <span className="text-[11px] font-extrabold tracking-wide">{t('registerForm.secStore')}</span>
                      <span className="h-px flex-1 bg-[var(--line)]" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input required placeholder={t('registerForm.storeJa')} value={storeNameJa} onChange={(e) => setStoreNameJa(e.target.value)} className={field} />
                      <input required placeholder={t('registerForm.storeEn')} value={storeNameEn} onChange={(e) => setStoreNameEn(e.target.value)} className={field} />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold tracking-[0.14em] text-[var(--ai)]">03</span>
                      <span className="text-[11px] font-extrabold tracking-wide">{t('registerForm.secAccount')}</span>
                      <span className="h-px flex-1 bg-[var(--line)]" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input required placeholder={t('registerForm.ownerName')} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={field} />
                      <input required placeholder={t('registerForm.ownerNameRomaji')} value={ownerNameRomaji} onChange={(e) => setOwnerNameRomaji(e.target.value)} className={field} />
                      <input required type="email" autoComplete="email" placeholder={t('auth.email')} value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
                      <input required type="password" minLength={8} autoComplete="new-password" placeholder={t('auth.password')} value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
                    </div>
                  </div>

                  <motion.button
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={submitting}
                    className="kf-btn-primary w-full h-11 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-70"
                  >
                    {t('auth.register')}
                  </motion.button>
                </form>

                <div className="text-center text-xs text-[var(--sumi-soft)] kf-fade-in" style={{ animationDelay: '300ms' }}>
                  <Link to="/login" className="text-[var(--ai)] font-bold hover:underline">
                    {t('auth.hasAccount')}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}

export function AboutPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const [demoStores, setDemoStores] = useState<
    {
      id: string;
      code: string;
      nameEn: string;
      nameJa: string;
      prefecture: string;
      staffCount: number | null;
      staff: { employeeNo: string; nameSei: string; nameMei: string; romaji?: string; role: string }[];
    }[]
  >([]);
  const [storesLoading, setStoresLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    apiFetch<{ data: { id: string; code: string; nameEn: string; nameJa: string; prefecture: string }[] }>('/kiosk/stores', {
      skipAuthRefresh: true,
    })
      .then(async (r) => {
        const stores = r.data ?? [];
        const withCounts = await Promise.all(
          stores.map(async (store) => {
            try {
              const staff = await apiFetch<{
                data: { employeeNo: string; nameSei: string; nameMei: string; romaji?: string; role: string }[];
              }>(`/kiosk/stores/${encodeURIComponent(store.code)}/staff?includeManagers=1`, {
                skipAuthRefresh: true,
              });
              const rows = staff.data ?? [];
              return {
                ...store,
                staffCount: rows.filter((r) => r.role === 'STAFF').length,
                staff: rows,
              };
            } catch {
              return { ...store, staffCount: null, staff: [] };
            }
          }),
        );
        if (alive) {
          setDemoStores(withCounts);
          setStoresLoading(false);
        }
      })
      .catch(() => {
        if (alive) {
          setDemoStores([]);
          setStoresLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  const pillars = [
    {
      icon: Scale,
      tone: 'from-[#2A86AE] to-[#0F4763]',
      title: isJa ? '労働基準法エンジン (34・37条)' : 'Labor Standards Act Engine',
      desc: isJa
        ? '6時間超45分・8時間超60分の休憩チェックと22:00-05:00深夜割増を自動検証します。'
        : 'Pure config-driven rules verify Art. 34 breaks (45m/60m) and Art. 37 1.25x night/overtime premiums.',
    },
    {
      icon: ShieldCheck,
      tone: 'from-[#F0704F] to-[#C23A1F]',
      title: isJa ? '改ざん検知 SHA-256 監査ログ' : 'Tamper-Evident SHA-256 Audit',
      desc: isJa
        ? '打刻・シフト公開・給与確定をすべてハッシュ連鎖で記録し、労基署対応を支援します。'
        : 'Append-only hash-chained logs protect every clock punch, shift publish, and payroll confirmation.',
    },
    {
      icon: Languages,
      tone: 'from-[#7EAC57] to-[#4A7230]',
      title: isJa ? '日英バイリンガル標準対応' : 'Bilingual EN / JA First',
      desc: isJa
        ? '日本人スタッフも外国人留学生スタッフも、ワンクリックで母国語UIに切り替え可能です。'
        : 'Switch seamlessly between English and Japanese across shifts, kiosk terminals, and wage statements.',
    },
  ];

  const steps = [
    {
      icon: Store,
      num: '01',
      title: isJa ? '店舗とスタッフを登録' : 'Register stores & staff',
      desc: isJa
        ? '複数店舗・時給・雇用形態・扶養控除の壁を数分で設定。店舗ごとのスタッフ名簿を自動で分離します。'
        : 'Set up multiple cafes, hourly wages, employment types, and income-wall limits in minutes. Rosters stay exclusive per store.',
    },
    {
      icon: CalendarClock,
      num: '02',
      title: isJa ? 'コンプライアンス付きシフト作成' : 'Draft compliant shifts',
      desc: isJa
        ? 'シフトを組む瞬間に36協定・休憩・深夜割増・学生28時間ルールをリアルタイム検証します。'
        : 'Every draft shift is validated live for 36-Agreement caps, break rules, night premiums, and student hour limits.',
    },
    {
      icon: Fingerprint,
      num: '03',
      title: isJa ? 'キオスクでワンタップ打刻' : 'One-tap kiosk clock-in',
      desc: isJa
        ? 'タブレット打刻はべき等処理で二重打刻ゼロ。打刻はすべて改ざん検知ログに記録されます。'
        : 'Idempotent tablet punches make double clock-ins impossible, and every punch enters the tamper-evident audit chain.',
    },
    {
      icon: Wallet,
      num: '04',
      title: isJa ? '給与・勤怠CSVを出力' : 'Export payroll & audit CSV',
      desc: isJa
        ? 'Shift-JIS (CP932) 対応の給与CSVと監査ログをワンクリックで出力し、月末締めを短縮します。'
        : 'Download Shift-JIS (CP932) payroll CSVs and audit logs in one click to close the month without spreadsheet errors.',
    },
  ];

  const values = [
    { icon: Gauge, label: isJa ? '36協定アラート' : '36-Agreement alerts' },
    { icon: Clock, label: isJa ? '正確な休憩・深夜計算' : 'Exact break & night pay' },
    { icon: Users, label: isJa ? '店舗ごとの専属スタッフ' : 'Exclusive staff per store' },
    { icon: MapPin, label: isJa ? 'ジオフェンス打刻検証' : 'Geofenced clock-in' },
    { icon: Sparkles, label: isJa ? 'リアルタイム勤務状況' : 'Live on-duty board' },
    { icon: ShieldCheck, label: isJa ? 'SHA-256 監査チェーン' : 'SHA-256 audit chain' },
  ];

  const totalStaff = demoStores.reduce((acc, s) => acc + (s.staffCount ?? 0), 0);
  const allTeamCards = demoStores.flatMap((store) =>
    store.staff.map((member) => ({
      key: `${store.code}-${member.employeeNo}`,
      name: (isJa ? [member.nameSei, member.nameMei].join(' ') : member.romaji || [member.nameSei, member.nameMei].join(' ')).trim(),
      employeeNo: member.employeeNo,
      isManager: member.role === 'MANAGER',
      role: member.role === 'MANAGER' ? (isJa ? '店長' : 'Store Manager') : isJa ? 'スタッフ' : 'Staff',
      storeName: isJa ? store.nameJa : store.nameEn,
      storeCode: store.code,
      img: staffPhotoFor(member.employeeNo),
    })),
  );
  const featuredManager = allTeamCards.find((m) => m.isManager);
  const featuredStaff = allTeamCards.filter((m) => !m.isManager).slice(0, 2);
  const liveTeam = featuredManager ? [featuredManager, ...featuredStaff] : allTeamCards.slice(0, 3);

  return (
    <div className="min-h-screen kf-paper text-[var(--sumi)] flex flex-col relative overflow-x-clip">
      <PublicHeader />

      <main className="flex-1 relative z-10 pt-28">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[var(--ai)]/10 blur-3xl kf-aurora" />
          <div className="absolute top-40 right-[-5rem] h-96 w-96 rounded-full bg-[var(--sakura)]/35 blur-3xl kf-aurora [animation-delay:-6s]" />
          <div className="absolute top-[60rem] left-10 h-64 w-64 rounded-full bg-[var(--yamabuki)]/10 blur-3xl kf-drift" />
          <Petals />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pb-16 space-y-16 sm:space-y-24">
          <motion.section
            initial={{ opacity: 0, y: 14, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="rounded-[2rem] overflow-hidden bg-[var(--surface)] border border-[var(--line)] shadow-[var(--shadow-lg)] grid grid-cols-1 lg:grid-cols-12"
          >
            <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center space-y-6 relative overflow-hidden">
              <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[var(--ai)]/10 blur-3xl kf-drift" />
              <div aria-hidden className="pointer-events-none absolute -left-10 bottom-[-4rem] h-44 w-44 rounded-full bg-[var(--sakura)]/35 blur-3xl kf-drift [animation-delay:-7s]" />
              <div className="relative space-y-4">
                <span className="kf-eyebrow inline-flex items-center gap-2">
                  <span className="w-6 h-[2px] rounded-full bg-[var(--shu)]" />
                  {isJa ? '私たちについて' : 'About Kintai Flow'}
                </span>
                <h1 lang={isJa ? 'ja' : 'en'} className="text-3xl sm:text-4xl font-extrabold leading-tight kf-serif [word-break:auto-phrase]">
                  {isJa
                    ? '日本のシフト・勤怠管理に、法適合と安心を。'
                    : 'Built in Tokyo for mistake-free Japanese shift & attendance operations.'}
                </h1>
                <p className="text-sm text-[var(--sumi-soft)] leading-relaxed">{t('landing.subheadline')}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {(isJa
                    ? ['カフェ・飲食店向け', '多店舗マルチテナント', '日英バイリンガル']
                    : ['Made for cafes & restaurants', 'Multi-store ready', 'Bilingual EN / JA']
                  ).map((chip) => (
                    <span
                      key={chip}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ai)]/15 bg-[var(--ai-tint)]/70 px-3 py-1.5 text-[11px] font-bold text-[var(--ai)]"
                    >
                      <Check className="w-3 h-3" />
                      {chip}
                    </span>
                  ))}
                </div>
              </div>
              <div className="relative grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                {[
                  { value: storesLoading ? '…' : String(demoStores.length), label: t('landing.statStores'), tone: 'text-[var(--ai)]' },
                  { value: storesLoading ? '…' : String(totalStaff), label: t('landing.statStaff'), tone: 'text-[var(--shu)]' },
                  { value: '4', label: t('landing.statPerStore'), tone: 'text-[var(--matcha)]' },
                  { value: '34 / 37', label: isJa ? '労基法 条文対応' : 'Labor Act articles', tone: 'text-[var(--ai)]' },
                ].map((stat) => (
                  <motion.div
                    key={stat.label}
                    whileHover={{ y: -3 }}
                    className="p-3.5 rounded-2xl bg-[var(--washi)] border border-[var(--line)] transition-shadow hover:shadow-[0_12px_26px_-16px_rgba(22,94,131,0.45)]"
                  >
                    <div className={`font-extrabold text-lg sm:text-xl font-mono ${stat.tone}`}>{stat.value}</div>
                    <div className="text-[var(--sumi-soft)] mt-0.5 leading-snug">{stat.label}</div>
                  </motion.div>
                ))}
              </div>
              <div className="relative flex flex-wrap gap-3">
                <Link to="/login" className="kf-btn-primary px-5 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 group">
                  {t('auth.tryManager')}
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link to="/register" className="kf-btn-soft px-5 py-2.5 rounded-xl text-sm font-bold">
                  {t('auth.register')}
                </Link>
              </div>
            </div>
            <div className="lg:col-span-6 min-h-[300px] relative overflow-hidden">
              <img
                src={storeImageFor('sakura-shibuya')}
                alt={isJa ? 'カフェさくら 渋谷店' : 'Cafe Sakura Shibuya'}
                className="kf-kenburns absolute inset-0 w-full h-full object-cover"
              />
              <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#0A2231]/25 via-transparent to-transparent hidden lg:block" />
              <div className="absolute bottom-4 left-4 right-4 hidden sm:flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)]/80 px-4 py-3 backdrop-blur-xl shadow-sm">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ai)]">
                  {isJa ? '東京・渋谷発' : 'From Shibuya, Tokyo'}
                </div>
                <div className="font-mono text-lg font-extrabold text-[var(--ai)]">勤怠フロー</div>
              </div>
              <div className="kf-hairline-tricolor absolute bottom-0 inset-x-0 h-1 lg:hidden" />
            </div>
          </motion.section>

          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {pillars.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <Reveal key={pillar.title} delay={idx * 0.08} className="h-full">
                  <motion.div whileHover={{ y: -4 }} className="group kf-card p-6 space-y-3 h-full">
                    <span className={`kf-icon-tile w-11 h-11 text-white bg-gradient-to-br ${pillar.tone}`}>
                      <Icon className="w-5 h-5" />
                    </span>
                    <h2 className="font-extrabold text-base">{pillar.title}</h2>
                    <p className="text-xs text-[var(--sumi-soft)] leading-relaxed">{pillar.desc}</p>
                  </motion.div>
                </Reveal>
              );
            })}
          </section>

          <section className="space-y-7">
            <Reveal className="text-center max-w-xl mx-auto space-y-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--ai)]/20 bg-[var(--ai)]/[0.06] px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[var(--ai)]">
                <Sparkles className="h-3.5 w-3.5" />
                {isJa ? '仕組み' : 'How it works'}
              </span>
              <h2 className="text-2xl sm:text-[2rem] font-black tracking-tight">
                {isJa ? '4つのステップで、月末の残業チェックから解放' : 'Four steps from setup to a closed, audit-ready month'}
              </h2>
              <p className="text-sm leading-relaxed text-[var(--sumi-soft)]">
                {isJa
                  ? '店舗登録から給与CSV出力まで、ひとつの流れで完結します。'
                  : 'Everything connects end to end — store setup, compliant schedules, kiosk punches, and payroll-ready exports.'}
              </p>
            </Reveal>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {steps.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <Reveal key={step.num} delay={idx * 0.08} className="h-full">
                    <motion.div
                      whileHover={{ y: -4 }}
                      className="group relative h-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)] transition-shadow hover:shadow-[0_24px_50px_-28px_rgba(22,94,131,0.45)]"
                    >
                      <span className="pointer-events-none absolute inset-x-0 top-0 h-[3px] kf-hairline-tricolor opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                      <div className="flex items-center justify-between">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ai-tint)] text-[var(--ai)] transition-transform duration-300 group-hover:scale-110">
                          <Icon className="h-[18px] w-[18px]" />
                        </span>
                        <span className="font-mono text-2xl font-black text-[var(--ai)]/15 group-hover:text-[var(--ai)]/30 transition-colors">
                          {step.num}
                        </span>
                      </div>
                      <h3 className="mt-4 font-extrabold text-sm">{step.title}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--sumi-soft)]">{step.desc}</p>
                    </motion.div>
                  </Reveal>
                );
              })}
            </div>
          </section>

          <section className="space-y-6">
            <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-2">
                <span className="kf-eyebrow">{isJa ? 'デモ店舗' : 'Live demo cafes'}</span>
                <h2 className="text-2xl font-extrabold tracking-tight">
                  {isJa
                    ? `${demoStores.length || 3}つのカフェ、各店4名の専属スタッフと専用キオスク`
                    : `${demoStores.length || 3} cafes, each with 4 exclusive staff and its own kiosk`}
                </h2>
                <p className="text-sm text-[var(--sumi-soft)] leading-relaxed max-w-2xl">
                  {isJa
                    ? 'デモテナントの店舗はすべて実際のデータで動いています。キオスクを開いて、店舗ごとのスタッフと打刻を確認してください。'
                    : 'These demo stores are live in the workspace. Open a kiosk to see that each cafe has its own exclusive staff roster and clock-in flow.'}
                </p>
              </div>
              <span className="hidden md:block h-px flex-1 bg-[var(--line)] mb-3" />
            </Reveal>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {storesLoading &&
                [0, 1, 2].map((i) => (
                  <div key={i} className="h-80 rounded-2xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
                    <div className="kf-skeleton h-40 w-full" />
                    <div className="p-5 space-y-3">
                      <div className="kf-skeleton h-4 w-2/3 rounded-md" />
                      <div className="kf-skeleton h-3 w-1/2 rounded-md" />
                      <div className="kf-skeleton h-12 w-full rounded-xl" />
                    </div>
                  </div>
                ))}
              {!storesLoading && demoStores.length === 0 && (
                <div className="md:col-span-3 rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)] p-8 text-center text-sm font-semibold text-[var(--sumi-soft)]">
                  {t('common.empty')}
                </div>
              )}
              {!storesLoading && demoStores.map((store, idx) => (
                <Reveal key={store.code} delay={idx * 0.08} className="h-full">
                  <motion.div whileHover={{ y: -4 }} className="group h-full">
                    <Link
                      to={`/kiosk/${store.code}`}
                      className="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-sm)] transition-shadow hover:shadow-[0_24px_54px_-28px_rgba(22,94,131,0.45)]"
                    >
                      <div className="relative h-40 overflow-hidden">
                        <img
                          src={storeImageFor(store.code, `${store.nameEn} ${store.nameJa}`)}
                          alt={isJa ? store.nameJa : store.nameEn}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                        />
                        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--matcha)]/90 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur">
                          <span className="kf-pulse-ring h-1.5 w-1.5 rounded-full bg-white" />
                          {isJa ? 'デモ営業中' : 'Demo live'}
                        </span>
                        <span className="kf-hairline-tricolor absolute bottom-0 inset-x-0 h-0.5" />
                      </div>
                      <div className="flex flex-1 flex-col gap-2 p-5">
                        <div className="font-extrabold text-sm">{isJa ? store.nameJa : store.nameEn}</div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--sumi-soft)]">
                          <MapPin className="w-3.5 h-3.5 text-[var(--shu)]" />
                          {store.prefecture} · <span className="font-mono">{store.code}</span>
                        </div>
                        {store.staff.length > 0 && (
                          <div className="mt-1 grid grid-cols-1 gap-1.5">
                            {store.staff.map((member) => {
                              const memberName = (isJa
                                ? `${member.nameSei} ${member.nameMei}`
                                : member.romaji || `${member.nameSei} ${member.nameMei}`
                              ).trim();
                              return (
                                <div
                                  key={member.employeeNo}
                                  className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--washi)]/70 px-2 py-1.5"
                                >
                                  <img
                                    src={staffPhotoFor(member.employeeNo)}
                                    alt=""
                                    loading="lazy"
                                    className="h-7 w-7 rounded-full object-cover object-top ring-1 ring-[var(--line)]"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate text-[11px] font-bold leading-tight">{memberName}</div>
                                    <div className="font-mono text-[10px] text-[var(--sumi-soft)]">{member.employeeNo}</div>
                                  </div>
                                  <span
                                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                      member.role === 'MANAGER'
                                        ? 'bg-[var(--ai-tint)] text-[var(--ai)]'
                                        : 'bg-[var(--sakura)]/35 text-[var(--sumi)]'
                                    }`}
                                  >
                                    {member.role === 'MANAGER' ? (isJa ? '店長' : 'Manager') : isJa ? 'スタッフ' : 'Staff'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 font-bold text-[var(--ai)]">
                            <Users className="w-3.5 h-3.5" />
                            {store.staffCount === null
                              ? isJa ? 'スタッフ確認中…' : 'Loading staff…'
                              : isJa
                                ? `専属スタッフ ${store.staffCount}名`
                                : `${store.staffCount} exclusive staff`}
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-[var(--ai)] opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0">
                            {t('nav.kiosk')}
                            <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </div>
                    </Link>
                  </motion.div>
                </Reveal>
              ))}
            </div>
          </section>

          <section className="rounded-[2rem] border border-[var(--line)] bg-gradient-to-br from-[var(--ai-tint)] via-[var(--surface)] to-[var(--washi)] p-6 sm:p-9 space-y-6 relative overflow-hidden">
            <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[var(--ai)]/10 blur-3xl kf-drift" />
            <div aria-hidden className="pointer-events-none absolute -left-10 bottom-[-4rem] h-44 w-44 rounded-full bg-[var(--sakura)]/30 blur-3xl kf-drift [animation-delay:-6s]" />
            <Reveal className="relative space-y-2 max-w-2xl">
              <span className="kf-eyebrow">{isJa ? '選ばれる理由' : 'Why teams choose us'}</span>
              <h2 className="text-2xl font-extrabold tracking-tight">
                {isJa ? '現場の負担を減らし、法令遵守を当たり前に' : 'Less admin work on the floor, compliance by default'}
              </h2>
            </Reveal>
            <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {values.map((value, idx) => {
                const Icon = value.icon;
                return (
                  <Reveal key={value.label} delay={idx * 0.05}>
                    <motion.div
                      whileHover={{ y: -3 }}
                      className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)]/85 px-4 py-3.5 text-xs font-bold shadow-sm backdrop-blur"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--ai-tint)] text-[var(--ai)]">
                        <Icon className="w-4 h-4" />
                      </span>
                      {value.label}
                    </motion.div>
                  </Reveal>
                );
              })}
            </div>
          </section>

          <section className="space-y-5">
            <Reveal className="flex items-end justify-between gap-4">
              <div>
                <span className="kf-eyebrow">{isJa ? 'スタッフ' : 'Team'}</span>
                <h2 className="text-2xl font-extrabold tracking-tight mt-1">
                  {isJa ? '導入店舗・スタッフモデル' : 'Real Storefront & Staff Workflows'}
                </h2>
              </div>
              <span className="hidden sm:block h-px flex-1 bg-[var(--line)] mb-3" />
            </Reveal>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {liveTeam.map((p, idx) => (
                <Reveal key={p.key} delay={(idx % 3) * 0.05} className="h-full">
                  <motion.div whileHover={{ y: -4 }} className="group kf-card overflow-hidden h-full">
                    <div className="relative h-52 overflow-hidden">
                      <img src={p.img} alt={p.name} loading="lazy" decoding="async" className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.06]" />
                      <div aria-hidden className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/35 to-transparent" />
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[var(--surface)]/85 px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--ai)] backdrop-blur">
                        {p.employeeNo}
                      </span>
                      <span className="kf-hairline-tricolor absolute bottom-0 inset-x-0 h-0.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <div className="p-4">
                      <div className="text-[11px] font-bold text-[var(--ai)]">{p.role} · {p.storeName}</div>
                      <div className="font-extrabold text-sm mt-0.5">{p.name}</div>
                    </div>
                  </motion.div>
                </Reveal>
              ))}
              {!storesLoading && liveTeam.length === 0 && (
                <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)] p-8 text-center text-sm font-semibold text-[var(--sumi-soft)]">
                  {t('common.empty')}
                </div>
              )}
            </div>
          </section>

          <Reveal>
            <section className="rounded-[2rem] overflow-hidden bg-[var(--surface)] border border-[var(--line)] shadow-[var(--shadow-md)] grid grid-cols-1 md:grid-cols-12 items-center relative">
              <div className="md:col-span-5 h-56 md:h-full relative min-h-[240px] overflow-hidden">
                <img
                  src="/images/washi_team_meeting.png"
                  alt={t('landing.servicesTitle')}
                  loading="lazy"
                  decoding="async"
                  className="kf-kenburns absolute inset-0 w-full h-full object-cover"
                />
                <div className="kf-hairline-tricolor absolute bottom-0 inset-x-0 h-1 md:hidden" />
              </div>
              <div className="md:col-span-7 p-6 sm:p-10 space-y-4 relative overflow-hidden">
                <div aria-hidden className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full bg-[var(--ai)]/10 blur-3xl kf-drift" />
                <div aria-hidden className="pointer-events-none absolute -left-10 bottom-[-3rem] h-36 w-36 rounded-full bg-[var(--yamabuki)]/15 blur-3xl kf-drift [animation-delay:-5s]" />
                <div className="relative space-y-4">
                  <span className="kf-eyebrow">{isJa ? '東京・渋谷 · 勤怠フロー株式会社' : 'Shibuya, Tokyo · Kintai Flow Inc.'}</span>
                  <h3 lang={isJa ? 'ja' : 'en'} className="text-2xl font-extrabold kf-serif [word-break:auto-phrase]">
                    {isJa ? '30秒で貴社専用の勤怠ワークスペースを開設' : 'Launch your compliant Japanese workspace in 30 seconds'}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--sumi-soft)] max-w-lg">
                    {isJa
                      ? 'クレジットカード不要のデモから始めて、店舗・シフト・打刻・給与CSVまで一気通貫でお試しいただけます。'
                      : 'Start with a no-signup demo, then walk through stores, shifts, kiosk clock-ins, and payroll CSV export in one flow.'}
                  </p>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <Link to="/register" className="kf-btn-primary px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 group">
                      {t('auth.getStarted')}
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                    </Link>
                    <Link to="/kiosk/sakura-shibuya" className="kf-btn-soft px-5 py-2.5 rounded-xl text-xs font-bold">
                      {t('nav.kiosk')}
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          </Reveal>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen kf-paper text-[var(--sumi)] relative overflow-hidden flex flex-col items-center justify-center p-6 text-center">
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[var(--ai)]/10 blur-3xl kf-aurora" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-[var(--sakura)]/35 blur-3xl kf-aurora" />
      <Petals />
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
        className="relative z-10 flex flex-col items-center space-y-4"
      >
        <span className="kf-icon-tile w-16 h-16 bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white kf-float">
          <KintaiLogo size={38} showText={false} />
        </span>
        <div className="text-7xl font-extrabold text-[var(--ai)] kf-serif tracking-tight">404</div>
        <p className="inline-flex items-center gap-2 text-sm text-[var(--sumi-soft)] font-medium">
          <Compass className="w-4 h-4 text-[var(--shu)]" />
          {t('common.notFoundMessage')}
        </p>
        <Link to="/" className="kf-btn-primary px-6 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 mt-2">
          <ArrowLeft className="w-4 h-4" />
          {t('common.home')}
        </Link>
      </motion.div>
    </div>
  );
}

export function ForbiddenPage() {
  const { t } = useTranslation();
  return (
    <div className="py-12 px-4 flex items-center justify-center">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="relative overflow-hidden kf-card rounded-[2rem] px-10 py-12 text-center space-y-4 max-w-md w-full"
      >
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-[var(--shu)]/10 blur-3xl kf-drift" />
        <div aria-hidden className="pointer-events-none absolute -left-12 -bottom-16 h-40 w-40 rounded-full bg-[var(--ai)]/10 blur-3xl kf-drift [animation-delay:-6s]" />
        <div className="relative flex flex-col items-center space-y-3">
          <span className="kf-icon-tile w-14 h-14 bg-gradient-to-br from-[#F0704F] to-[#C23A1F] text-white kf-float">
            <ShieldAlert className="w-6 h-6" />
          </span>
          <div className="text-5xl font-extrabold text-[var(--kurenai)] kf-serif">403</div>
          <p className="text-sm text-[var(--sumi-soft)] font-medium">{t('common.forbiddenMessage')}</p>
        </div>
      </motion.div>
    </div>
  );
}
