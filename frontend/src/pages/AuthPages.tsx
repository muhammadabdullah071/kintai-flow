import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  Compass,
  Languages,
  LogIn,
  Scale,
  ShieldAlert,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import {
  demoLoginThunk,
  fetchProfileThunk,
  googleLoginThunk,
  loginThunk,
  registerThunk,
  Role,
  useAppDispatch,
} from '../app/store';
import { KintaiLogo } from '../components/ui/KintaiLogo';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { getApiError } from '../lib/http';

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

function GoogleAccountModal({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (email: string, name: string) => void;
}) {
  const { t } = useTranslation();
  const [customEmail, setCustomEmail] = useState('');
  const [customName, setCustomName] = useState('');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1B26]/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-sm rounded-2xl bg-[var(--surface)] text-[var(--sumi)] border border-[var(--line)] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--line)] pb-3.5">
          <span className="w-9 h-9 rounded-xl bg-[var(--washi)] border border-[var(--line)] grid place-items-center">
            <GoogleIcon />
          </span>
          <div>
            <div className="font-bold text-sm">{t('auth.googleTitle')}</div>
            <div className="text-xs text-[var(--sumi-soft)]">{t('auth.googleSub')}</div>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onSelect('manager@demo.kintai.example', '佐藤 健太郎')}
            className="w-full p-2.5 rounded-xl border border-[var(--line)] hover:border-[var(--ai)]/30 hover:bg-[var(--ai-tint)]/60 flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <img
              src="/images/washi_manager.png"
              alt="Sato"
              className="w-9 h-9 rounded-full object-cover object-top ring-2 ring-white shadow-sm"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold">{t('auth.googleManagerName')}</div>
              <div className="text-[11px] text-[var(--sumi-soft)] truncate">manager@demo.kintai.example</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelect('kenji.google@cafe-sakura.jp', 'Kenji Takahashi')}
            className="w-full p-2.5 rounded-xl border border-[var(--line)] hover:border-[var(--ai)]/30 hover:bg-[var(--ai-tint)]/60 flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <img
              src="/images/washi_staff_kenji.png"
              alt="Kenji"
              className="w-9 h-9 rounded-full object-cover object-top ring-2 ring-white shadow-sm"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold">{t('auth.googleOwnerName')}</div>
              <div className="text-[11px] text-[var(--sumi-soft)] truncate">kenji.google@cafe-sakura.jp</div>
            </div>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (customEmail.trim()) {
              onSelect(customEmail.trim(), customName.trim() || customEmail.split('@')[0]);
            }
          }}
          className="pt-3 border-t border-[var(--line)] space-y-2"
        >
          <input
            type="text"
            placeholder={t('auth.namePlaceholder')}
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            className="kf-input px-3 py-2 text-xs"
          />
          <input
            type="email"
            required
            placeholder="you@gmail.com"
            value={customEmail}
            onChange={(e) => setCustomEmail(e.target.value)}
            className="kf-input px-3 py-2 text-xs"
          />
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="kf-btn-soft flex-1 py-2 rounded-xl text-xs font-semibold cursor-pointer">
              {t('common.cancel')}
            </button>
            <button type="submit" className="kf-btn-primary flex-1 py-2 rounded-xl text-xs font-bold cursor-pointer">
              {t('auth.signIn')}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function AuthHeader() {
  const { t } = useTranslation();
  return (
    <header className="sticky top-0 z-40 kf-glass border-x-0 border-t-0 border-b border-b-[var(--line)] px-4 sm:px-8 h-16 flex items-center justify-between">
      <Link to="/" className="flex items-center">
        <KintaiLogo size={34} />
      </Link>
      <div className="flex items-center gap-3 text-xs">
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

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [email, setEmail] = useState('manager@demo.kintai.example');
  const [password, setPassword] = useState('DemoPass2026!');
  const [error, setError] = useState<string | null>(null);
  const [googleOpen, setGoogleOpen] = useState(false);

  const completeAndGo = async () => {
    await dispatch(fetchProfileThunk()).unwrap();
    navigate('/app/dashboard');
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await dispatch(loginThunk({ email, password })).unwrap();
      await completeAndGo();
    } catch (err) {
      const apiErr = getApiError(err);
      setError(apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network'));
    }
  };

  const onDemo = async (role: Role) => {
    setError(null);
    try {
      await dispatch(demoLoginThunk(role)).unwrap();
      await completeAndGo();
    } catch (err) {
      const apiErr = getApiError(err);
      setError(apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network'));
    }
  };

  const onGoogleSelect = async (gEmail: string, gName: string) => {
    setGoogleOpen(false);
    setError(null);
    try {
      await dispatch(googleLoginThunk({ email: gEmail, name: gName })).unwrap();
      await completeAndGo();
    } catch (err) {
      const apiErr = getApiError(err);
      setError(apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network'));
    }
  };

  return (
    <div className="min-h-screen kf-paper text-[var(--sumi)] flex flex-col relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[var(--ai)]/12 blur-3xl kf-aurora" />
      <div aria-hidden className="pointer-events-none absolute bottom-[-6rem] right-[-4rem] h-96 w-96 rounded-full bg-[var(--sakura)]/35 blur-3xl kf-aurora [animation-delay:-6s]" />
      <div aria-hidden className="pointer-events-none absolute top-1/3 right-1/4 h-52 w-52 rounded-full bg-[var(--yamabuki)]/10 blur-3xl kf-drift" />
      <Petals />
      <AuthHeader />

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-5 sm:py-8">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="relative w-full max-w-[960px] rounded-[2rem] p-[1.5px] kf-animated-border shadow-[0_36px_90px_-40px_rgba(15,71,99,0.45)]"
        >
          <div className="rounded-[calc(2rem-1.5px)] overflow-hidden bg-[var(--surface)] grid lg:grid-cols-12">
          <div className="hidden lg:flex lg:col-span-5 relative flex-col justify-end p-8 min-h-[560px] text-white overflow-hidden">
            <img
              src="/images/washi_team_login.png"
              alt=""
              className="kf-kenburns absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#07131E]/95 via-[#0F4763]/55 to-[#0F4763]/10" />
            <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
              <span className="kf-petal" style={{ left: '16%', animationDelay: '1s', animationDuration: '12s' }} />
              <span className="kf-petal" style={{ left: '58%', animationDelay: '5s', animationDuration: '14s' }} />
              <span className="kf-petal" style={{ left: '82%', animationDelay: '8s', animationDuration: '11s' }} />
            </div>
            <div className="absolute top-7 left-7 z-10 kf-float">
              <KintaiLogo size={30} variant="light" />
            </div>
            <div className="relative z-10 space-y-3 max-w-sm">
              <span className="block kf-hairline-tricolor h-1 w-12 rounded-full" />
              <h2 lang={isJa ? 'ja' : 'en'} className="text-2xl font-extrabold leading-snug kf-serif [word-break:auto-phrase]">
                {t('landing.headline')}
              </h2>
              <p className="text-xs sm:text-sm text-white/80 leading-relaxed">{t('auth.loginSubtitle')}</p>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex items-center">
            <div className="w-full max-w-[400px] mx-auto space-y-5">
              <div className="space-y-1.5 kf-fade-in" style={{ animationDelay: '80ms' }}>
                <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight">{t('auth.loginTitle')}</h1>
                <p className="text-sm text-[var(--sumi-soft)]">{t('auth.loginSubtitle')}</p>
              </div>

              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setGoogleOpen(true)}
                className="kf-btn-soft w-full h-11 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer kf-fade-in"
                style={{ animationDelay: '140ms' }}
              >
                <GoogleIcon />
                <span>{t('auth.continueGoogle')}</span>
              </motion.button>

              <div className="relative flex items-center kf-fade-in" style={{ animationDelay: '190ms' }}>
                <div className="flex-1 border-t border-[var(--line)]" />
                <span className="px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[var(--sumi-soft)]/70">{t('common.or')}</span>
                <div className="flex-1 border-t border-[var(--line)]" />
              </div>

              <form onSubmit={onSubmit} className="space-y-3.5 kf-fade-in" style={{ animationDelay: '230ms' }}>
                {error && (
                  <div role="alert" className="p-2.5 rounded-xl bg-[var(--kurenai-tint)] border border-[var(--kurenai)]/20 text-[var(--kurenai)] text-xs font-semibold">
                    {error}
                  </div>
                )}
                <label className="block space-y-1.5 text-xs">
                  <span className="font-bold text-[var(--sumi-soft)]">{t('auth.email')}</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="kf-input h-10 px-3.5 text-sm"
                  />
                </label>
                <label className="block space-y-1.5 text-xs">
                  <span className="font-bold text-[var(--sumi-soft)]">{t('auth.password')}</span>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="kf-input h-10 px-3.5 text-sm"
                  />
                </label>
                <motion.button
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  className="kf-btn-primary w-full h-11 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  {t('auth.signIn')}
                </motion.button>
              </form>

              <div className="rounded-2xl border border-[var(--line)] bg-[var(--washi)]/70 p-3 space-y-2 kf-fade-in" style={{ animationDelay: '300ms' }}>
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
                    className="group h-[52px] px-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--sumi)] text-[11px] font-bold flex flex-col items-center justify-center gap-1 whitespace-nowrap hover:border-[var(--ai)]/40 hover:bg-[var(--ai-tint)]/60 hover:shadow-[0_10px_22px_-12px_rgba(22,94,131,0.5)] transition-all cursor-pointer"
                  >
                    <Briefcase className="w-4 h-4 text-[var(--ai)] transition-transform group-hover:scale-110" />
                    {t('dashboard.managerTag')}
                  </motion.button>
                  <motion.button
                    whileHover={{ y: -3, scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => onDemo('STAFF')}
                    className="group h-[52px] px-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--sumi)] text-[11px] font-bold flex flex-col items-center justify-center gap-1 whitespace-nowrap hover:border-[var(--shu)]/40 hover:bg-[var(--shu-tint)]/50 hover:shadow-[0_10px_22px_-12px_rgba(217,72,43,0.45)] transition-all cursor-pointer"
                  >
                    <UserRound className="w-4 h-4 text-[var(--shu)] transition-transform group-hover:scale-110" />
                    {t('dashboard.staffTag')}
                  </motion.button>
                  <motion.button
                    whileHover={{ y: -3, scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => onDemo('OWNER')}
                    className="group h-[52px] px-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--sumi)] text-[11px] font-bold flex flex-col items-center justify-center gap-1 whitespace-nowrap hover:border-[var(--matcha)]/50 hover:bg-[var(--matcha)]/10 hover:shadow-[0_10px_22px_-12px_rgba(94,139,58,0.45)] transition-all cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[var(--matcha)] transition-transform group-hover:scale-110" />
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

      <GoogleAccountModal open={googleOpen} onClose={() => setGoogleOpen(false)} onSelect={onGoogleSelect} />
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
  const [prefecture, setPrefecture] = useState('Tokyo');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [googleOpen, setGoogleOpen] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await dispatch(
        registerThunk({ companyNameJa, companyNameKana, companyNameEn, storeNameJa, storeNameEn, prefecture, email, password }),
      ).unwrap();
      await dispatch(fetchProfileThunk()).unwrap();
      navigate('/app/dashboard');
    } catch (err) {
      const apiErr = getApiError(err);
      setError(apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network'));
    }
  };

  const onGoogleSelect = async (gEmail: string, gName: string) => {
    setGoogleOpen(false);
    setError(null);
    try {
      await dispatch(googleLoginThunk({ email: gEmail, name: gName })).unwrap();
      await dispatch(fetchProfileThunk()).unwrap();
      navigate('/app/dashboard');
    } catch (err) {
      const apiErr = getApiError(err);
      setError(apiErr ? t(apiErr.messageKey, { defaultValue: apiErr.message }) : t('errors.network'));
    }
  };

  const sections = [
    {
      no: '01',
      title: t('registerForm.secOrg'),
      fields: (
        <>
          <input
            required
            placeholder={t('registerForm.companyJa')}
            value={companyNameJa}
            onChange={(e) => setCompanyNameJa(e.target.value)}
            className="kf-input h-10 px-3.5 text-sm"
          />
          <input
            required
            placeholder={t('registerForm.companyKana')}
            value={companyNameKana}
            onChange={(e) => setCompanyNameKana(e.target.value)}
            className="kf-input h-10 px-3.5 text-sm"
          />
          <input
            required
            placeholder={t('registerForm.companyEn')}
            value={companyNameEn}
            onChange={(e) => setCompanyNameEn(e.target.value)}
            className="kf-input h-10 px-3.5 text-sm"
          />
          <select
            value={prefecture}
            onChange={(e) => setPrefecture(e.target.value)}
            className="kf-input h-10 px-3.5 text-sm cursor-pointer"
          >
            <option value="Tokyo">{t('registerForm.prefTokyo')}</option>
            <option value="Osaka">{t('registerForm.prefOsaka')}</option>
            <option value="Fukuoka">{t('registerForm.prefFukuoka')}</option>
          </select>
        </>
      ),
    },
    {
      no: '02',
      title: t('registerForm.secStore'),
      fields: (
        <>
          <input
            required
            placeholder={t('registerForm.storeJa')}
            value={storeNameJa}
            onChange={(e) => setStoreNameJa(e.target.value)}
            className="kf-input h-10 px-3.5 text-sm"
          />
          <input
            required
            placeholder={t('registerForm.storeEn')}
            value={storeNameEn}
            onChange={(e) => setStoreNameEn(e.target.value)}
            className="kf-input h-10 px-3.5 text-sm"
          />
        </>
      ),
    },
    {
      no: '03',
      title: t('registerForm.secAccount'),
      fields: (
        <>
          <input
            required
            type="email"
            placeholder={t('auth.email')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="kf-input h-10 px-3.5 text-sm"
          />
          <input
            required
            type="password"
            minLength={8}
            placeholder={t('auth.password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="kf-input h-10 px-3.5 text-sm"
          />
        </>
      ),
    },
  ];

  return (
    <div className="min-h-screen kf-paper text-[var(--sumi)] flex flex-col relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[var(--ai)]/12 blur-3xl kf-aurora" />
      <div aria-hidden className="pointer-events-none absolute bottom-[-6rem] right-[-4rem] h-96 w-96 rounded-full bg-[var(--sakura)]/35 blur-3xl kf-aurora [animation-delay:-6s]" />
      <div aria-hidden className="pointer-events-none absolute top-1/3 right-1/4 h-52 w-52 rounded-full bg-[var(--yamabuki)]/10 blur-3xl kf-drift" />
      <Petals />
      <AuthHeader />

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-5 sm:py-8">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="relative w-full max-w-[1080px] rounded-[2rem] p-[1.5px] kf-animated-border shadow-[0_36px_90px_-40px_rgba(15,71,99,0.45)]"
        >
          <div className="rounded-[calc(2rem-1.5px)] overflow-hidden bg-[var(--surface)] grid lg:grid-cols-12">
          <div className="hidden lg:flex lg:col-span-4 relative flex-col justify-between p-8 min-h-[580px] text-white overflow-hidden">
            <img
              src="/images/washi_register_tokyo.png"
              alt=""
              className="kf-kenburns absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#07131E]/95 via-[#0F4763]/55 to-[#0F4763]/10" />
            <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
              <span className="kf-petal" style={{ left: '14%', animationDelay: '2s', animationDuration: '13s' }} />
              <span className="kf-petal" style={{ left: '54%', animationDelay: '6s', animationDuration: '11s' }} />
              <span className="kf-petal" style={{ left: '80%', animationDelay: '9s', animationDuration: '15s' }} />
            </div>
            <span className="relative z-10 inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-bold kf-float">
              <span className="w-1.5 h-1.5 rounded-full bg-[#F2A28F] kf-pulse-ring" />
              {t('registerForm.stepBadge')}
            </span>
            <div className="relative z-10 space-y-4">
              <span className="block kf-hairline-tricolor h-1 w-12 rounded-full" />
              <h2 lang={isJa ? 'ja' : 'en'} className="text-2xl font-extrabold leading-snug kf-serif [word-break:auto-phrase]">
                {t('auth.registerSubtitle')}
              </h2>
              <ul className="text-xs sm:text-sm text-white/85 space-y-2.5">
                {[t('auth.onboardCheck1'), t('auth.onboardCheck2'), t('auth.onboardCheck3')].map((item, idx) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 kf-fade-in"
                    style={{ animationDelay: `${260 + idx * 90}ms` }}
                  >
                    <span className="mt-0.5 w-4.5 h-4.5 rounded-full bg-white/15 border border-white/30 grid place-items-center shrink-0">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-8 p-6 sm:p-8 lg:p-10 flex items-center">
            <div className="w-full max-w-xl mx-auto space-y-4">
              <div className="flex items-start justify-between gap-4 kf-fade-in" style={{ animationDelay: '80ms' }}>
                <div className="space-y-1.5">
                  <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight">{t('auth.registerTitle')}</h1>
                  <p className="text-sm text-[var(--sumi-soft)]">{t('auth.registerSubtitle')}</p>
                </div>
                <span className="shrink-0 mt-1 text-[11px] font-bold px-3 py-1 rounded-full bg-[var(--shu-tint)] text-[var(--shu)]">
                  {t('dashboard.ownerTag')}
                </span>
              </div>

              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setGoogleOpen(true)}
                className="kf-btn-soft w-full h-11 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer kf-fade-in"
                style={{ animationDelay: '140ms' }}
              >
                <GoogleIcon />
                <span>{t('auth.continueGoogle')}</span>
              </motion.button>

              <div className="relative flex items-center kf-fade-in" style={{ animationDelay: '190ms' }}>
                <div className="flex-1 border-t border-[var(--line)]" />
                <span className="px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[var(--sumi-soft)]/70">{t('common.or')}</span>
                <div className="flex-1 border-t border-[var(--line)]" />
              </div>

              <form onSubmit={onSubmit} className="space-y-3.5 kf-fade-in" style={{ animationDelay: '230ms' }}>
                {error && (
                  <div role="alert" className="p-2.5 rounded-xl bg-[var(--kurenai-tint)] border border-[var(--kurenai)]/20 text-[var(--kurenai)] text-xs font-semibold">
                    {error}
                  </div>
                )}
                {sections.map((section) => (
                  <div key={section.no} className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold tracking-[0.14em] text-[var(--ai)]">{section.no}</span>
                      <span className="text-xs font-extrabold tracking-wide">{section.title}</span>
                      <span className="h-px flex-1 bg-[var(--line)]" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{section.fields}</div>
                  </div>
                ))}
                <motion.button
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  className="kf-btn-primary w-full h-11 rounded-xl text-sm font-bold cursor-pointer"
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

      <GoogleAccountModal open={googleOpen} onClose={() => setGoogleOpen(false)} onSelect={onGoogleSelect} />
    </div>
  );
}

export function AboutPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');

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

  return (
    <div className="min-h-screen kf-paper text-[var(--sumi)] flex flex-col relative overflow-hidden">
      <header className="sticky top-0 z-30 kf-glass border-x-0 border-t-0 border-b border-b-[var(--line)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/"><KintaiLogo size={38} /></Link>
          <div className="flex items-center gap-3 text-sm font-semibold">
            <LanguageSwitcher />
            <Link to="/" className="hidden sm:inline hover:text-[var(--ai)] transition-colors">{t('app.backHome')}</Link>
            <Link to="/login" className="kf-btn-primary px-4 py-2 rounded-xl text-xs font-bold">{t('auth.signIn')}</Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-14 flex-1 relative z-10">
        <motion.section
          initial={{ opacity: 0, y: 14, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
          className="rounded-[2rem] overflow-hidden bg-[var(--surface)] border border-[var(--line)] shadow-[var(--shadow-lg)] grid grid-cols-1 lg:grid-cols-12"
        >
          <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center space-y-5 relative overflow-hidden">
            <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[var(--ai)]/10 blur-3xl kf-drift" />
            <div aria-hidden className="pointer-events-none absolute -left-10 bottom-[-4rem] h-44 w-44 rounded-full bg-[var(--sakura)]/35 blur-3xl kf-drift [animation-delay:-7s]" />
            <div className="relative space-y-4">
              <span className="kf-eyebrow inline-flex items-center gap-2">
                <span className="w-6 h-[2px] rounded-full bg-[var(--shu)]" />
                {t('nav.about')}
              </span>
              <h1 lang={isJa ? 'ja' : 'en'} className="text-3xl sm:text-4xl font-extrabold leading-tight kf-serif [word-break:auto-phrase]">
                {isJa
                  ? '日本のシフト・勤怠管理に、法適合と安心を。'
                  : 'Built in Tokyo for mistake-free Japanese shift & attendance operations.'}
              </h1>
              <p className="text-sm text-[var(--sumi-soft)] leading-relaxed">{t('landing.subheadline')}</p>
              <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                <motion.div whileHover={{ y: -3 }} className="p-4 rounded-2xl bg-[var(--washi)] border border-[var(--line)] transition-shadow hover:shadow-[0_12px_26px_-16px_rgba(22,94,131,0.45)]">
                  <div className="font-extrabold text-2xl text-[var(--ai)] font-mono">99.98%</div>
                  <div className="text-[var(--sumi-soft)] mt-0.5">{isJa ? '稼働率 SLA (JST)' : 'Uptime SLA (JST)'}</div>
                </motion.div>
                <motion.div whileHover={{ y: -3 }} className="p-4 rounded-2xl bg-[var(--washi)] border border-[var(--line)] transition-shadow hover:shadow-[0_12px_26px_-16px_rgba(217,72,43,0.45)]">
                  <div className="font-extrabold text-2xl text-[var(--shu)] font-mono">CP932</div>
                  <div className="text-[var(--sumi-soft)] mt-0.5">{isJa ? 'Shift-JIS給与出力' : 'Native Shift-JIS CSV'}</div>
                </motion.div>
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link to="/login" className="kf-btn-primary px-5 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 group">
                  {t('auth.tryManager')}
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link to="/register" className="kf-btn-soft px-5 py-2.5 rounded-xl text-sm font-bold">
                  {t('auth.register')}
                </Link>
              </div>
            </div>
          </div>
          <div className="lg:col-span-6 min-h-[280px] relative overflow-hidden">
            <img
              src="/images/washi_izakaya_twilight.png"
              alt={t('landing.servicesTitle')}
              className="kf-kenburns absolute inset-0 w-full h-full object-cover"
            />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#0A2231]/30 via-transparent to-transparent hidden lg:block" />
            <div className="kf-hairline-tricolor absolute bottom-0 inset-x-0 h-1 lg:hidden" />
          </div>
        </motion.section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {pillars.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <motion.div
                key={pillar.title}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.15 + idx * 0.09, ease: 'easeOut' }}
                whileHover={{ y: -4 }}
                className="group kf-card p-6 space-y-3"
              >
                <span className={`kf-icon-tile w-11 h-11 text-white bg-gradient-to-br ${pillar.tone}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <h2 className="font-extrabold text-base">{pillar.title}</h2>
                <p className="text-xs text-[var(--sumi-soft)] leading-relaxed">{pillar.desc}</p>
              </motion.div>
            );
          })}
        </section>

        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="kf-eyebrow">{isJa ? 'スタッフ' : 'Team'}</span>
              <h2 className="text-2xl font-extrabold tracking-tight mt-1">
                {isJa ? '導入店舗・スタッフモデル' : 'Real Storefront & Staff Workflows'}
              </h2>
            </div>
            <span className="hidden sm:block h-px flex-1 bg-[var(--line)] mb-3" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { name: isJa ? '佐藤 健太郎' : 'Kentaro Sato', role: isJa ? '店長' : 'Store Manager', img: '/images/washi_manager.png' },
              { name: isJa ? '佐藤 健' : 'Kenji Sato', role: isJa ? 'バリスタ' : 'Barista', img: '/images/washi_staff_kenji.png' },
              { name: isJa ? '高橋 メイ' : 'Mei Takahashi', role: isJa ? '103万円の壁対策' : '¥1.03M Wall Guard', img: '/images/washi_staff_mei.png' },
              { name: isJa ? '林 アオイ' : 'Aoi Hayashi', role: isJa ? '留学生 (週28h)' : 'Intl Student (28h)', img: '/images/washi_staff_aoi.png' },
            ].map((p, idx) => (
              <motion.div
                key={p.name}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: idx * 0.08, ease: 'easeOut' }}
                whileHover={{ y: -4 }}
                className="group kf-card overflow-hidden"
              >
                <div className="relative h-52 overflow-hidden">
                  <img src={p.img} alt={p.name} loading="lazy" decoding="async" className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.06]" />
                  <div aria-hidden className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/35 to-transparent" />
                  <span className="kf-hairline-tricolor absolute bottom-0 inset-x-0 h-0.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <div className="p-4">
                  <div className="text-[11px] font-bold text-[var(--ai)]">{p.role}</div>
                  <div className="font-extrabold text-sm mt-0.5">{p.name}</div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: 'easeOut' }}
          className="rounded-[2rem] overflow-hidden bg-[var(--surface)] border border-[var(--line)] shadow-[var(--shadow-md)] grid grid-cols-1 md:grid-cols-12 items-center relative"
        >
          <div className="md:col-span-5 h-56 md:h-full relative min-h-[220px] overflow-hidden">
            <img
              src="/images/washi_team_meeting.png"
              alt={t('landing.compQuoteBy')}
              loading="lazy"
              decoding="async"
              className="kf-kenburns absolute inset-0 w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-7 p-6 sm:p-10 space-y-3 relative overflow-hidden">
            <div aria-hidden className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full bg-[var(--ai)]/10 blur-3xl kf-drift" />
            <div aria-hidden className="pointer-events-none absolute -left-10 bottom-[-3rem] h-36 w-36 rounded-full bg-[var(--yamabuki)]/15 blur-3xl kf-drift [animation-delay:-5s]" />
            <div className="relative space-y-3">
              <span className="kf-eyebrow">{isJa ? '東京・渋谷 · 勤怠フロー株式会社' : 'Shibuya, Tokyo · Kintai Flow Inc.'}</span>
              <h3 lang={isJa ? 'ja' : 'en'} className="text-2xl font-extrabold kf-serif [word-break:auto-phrase]">
                {isJa ? '30秒で貴社専用の勤怠ワークスペースを開設' : 'Launch your compliant Japanese workspace in 30 seconds'}
              </h3>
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
        </motion.section>
      </main>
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
