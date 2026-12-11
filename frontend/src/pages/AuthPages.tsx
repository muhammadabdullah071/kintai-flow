import { motion } from 'framer-motion';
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
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-sm rounded-2xl bg-[var(--surface)] text-[var(--sumi)] border border-black/15 p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-black/10 pb-3">
          <GoogleIcon />
          <div>
            <div className="font-bold text-sm">{t('auth.googleTitle')}</div>
            <div className="text-xs opacity-65">{t('auth.googleSub')}</div>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onSelect('manager@demo.kintai.example', '佐藤 健太郎')}
            className="w-full p-2.5 rounded-xl border border-black/10 hover:bg-black/5 flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <img src="/images/tokyo_store_manager_portrait_1796879915549.jpg" alt="Sato" className="w-9 h-9 rounded-full object-cover object-top" />
            <div className="min-w-0">
              <div className="text-xs font-bold">佐藤 健太郎 (Manager)</div>
              <div className="text-[11px] opacity-65 truncate">manager@demo.kintai.example</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelect('kenji.google@cafe-sakura.jp', 'Kenji Takahashi')}
            className="w-full p-2.5 rounded-xl border border-black/10 hover:bg-black/5 flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <img src="/images/staff_kenji.jpg" alt="Kenji" className="w-9 h-9 rounded-full object-cover object-top" />
            <div className="min-w-0">
              <div className="text-xs font-bold">Kenji Takahashi (Owner)</div>
              <div className="text-[11px] opacity-65 truncate">kenji.google@cafe-sakura.jp</div>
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
          className="pt-2 border-t border-black/10 space-y-2"
        >
          <input type="text" placeholder="Name" value={customName} onChange={(e) => setCustomName(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-black/15 text-xs bg-transparent" />
          <input type="email" required placeholder="you@gmail.com" value={customEmail} onChange={(e) => setCustomEmail(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-black/15 text-xs bg-transparent" />
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="flex-1 py-1.5 rounded-lg border border-black/15 text-xs cursor-pointer">{t('common.cancel')}</button>
            <button type="submit" className="flex-1 py-1.5 rounded-lg bg-[var(--ai)] text-white text-xs font-semibold cursor-pointer">{t('auth.signIn')}</button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export function LoginPage() {
  const { t } = useTranslation();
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
    } catch {
      setError(t('errors.invalidCredentials'));
    }
  };

  const onDemo = async (role: Role) => {
    setError(null);
    try {
      await dispatch(demoLoginThunk(role)).unwrap();
      await completeAndGo();
    } catch {
      setError('Demo login failed');
    }
  };

  const onGoogleSelect = async (gEmail: string, gName: string) => {
    setGoogleOpen(false);
    setError(null);
    try {
      await dispatch(googleLoginThunk({ email: gEmail, name: gName })).unwrap();
      await completeAndGo();
    } catch {
      setError('Google sign-in failed');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--washi)] text-[var(--sumi)] flex flex-col">
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-black/10 px-4 sm:px-8 h-16 flex items-center justify-between shadow-xs">
        <Link to="/"><KintaiLogo size={34} /></Link>
        <div className="flex items-center gap-3 text-xs">
          <LanguageSwitcher />
          <Link to="/" className="font-bold text-[var(--ai)] hover:underline">← {t('app.backHome')}</Link>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-6 relative min-h-[280px] lg:min-h-full overflow-hidden flex items-end"
        >
          <img
            src="/images/tokyo_team_login.jpg"
            alt="Japanese Bakery and Cafe Team"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D2333]/92 via-[#165E83]/45 to-transparent" />
          <div className="relative z-10 p-6 sm:p-10 text-white space-y-3 max-w-xl">
            <span className="inline-block px-3.5 py-1 rounded-full bg-white/15 backdrop-blur border border-white/25 text-xs font-bold">
              {t('kiosk.storeName')} · Tokyo
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight">{t('landing.headline')}</h2>
            <p className="text-xs sm:text-sm text-white/85">{t('auth.loginSubtitle')}</p>
            <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-semibold">
              <span className="px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur">✓ Art. 34 &amp; 37</span>
              <span className="px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur">✓ 36 Agreement</span>
              <span className="px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur">✓ Shift-JIS CP932</span>
            </div>
          </div>
        </motion.div>

        <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-md rounded-[2rem] bg-white/95 backdrop-blur-xl border border-white/80 shadow-[0_24px_60px_rgba(22,94,131,0.16)] ring-1 ring-black/5 overflow-hidden"
          >
            <div className="h-1.5 bg-gradient-to-r from-[#165E83] via-[#4BA3C7] to-[#D9482B]" />
            <div className="p-7 sm:p-8 space-y-5">
              <div className="flex items-center justify-between pb-3.5 border-b border-black/10">
                <KintaiLogo size={32} />
                <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-[var(--ai)]/10 text-[var(--ai)]">JST</span>
              </div>
              <h1 className="text-xl font-extrabold tracking-tight text-left">{t('auth.loginTitle')}</h1>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setGoogleOpen(true)}
                className="w-full h-11 px-4 rounded-xl border border-black/15 bg-white text-[#1F2328] hover:bg-black/5 text-sm font-semibold flex items-center justify-center gap-2.5 shadow-xs cursor-pointer transition-colors"
              >
                <GoogleIcon />
                <span>{t('auth.continueGoogle')}</span>
              </motion.button>

              <div className="grid grid-cols-3 gap-2">
                <motion.button whileTap={{ scale: 0.97 }} type="button" onClick={() => onDemo('MANAGER')} className="h-10 px-2 rounded-xl bg-[var(--ai)] text-white text-xs font-bold flex items-center justify-center whitespace-nowrap shadow-xs cursor-pointer">
                  {t('dashboard.managerTag')}
                </motion.button>
                <motion.button whileTap={{ scale: 0.97 }} type="button" onClick={() => onDemo('STAFF')} className="h-10 px-2 rounded-xl bg-[var(--shu)] text-white text-xs font-bold flex items-center justify-center whitespace-nowrap shadow-xs cursor-pointer">
                  {t('dashboard.staffTag')}
                </motion.button>
                <motion.button whileTap={{ scale: 0.97 }} type="button" onClick={() => onDemo('OWNER')} className="h-10 px-2 rounded-xl border border-black/15 bg-[var(--washi)]/60 hover:bg-[var(--washi)] text-xs font-bold flex items-center justify-center whitespace-nowrap cursor-pointer">
                  {t('dashboard.ownerTag')}
                </motion.button>
              </div>

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-black/10" />
                <span className="px-3 text-[11px] font-bold uppercase tracking-wider opacity-45">OR</span>
                <div className="flex-1 border-t border-black/10" />
              </div>

              <form onSubmit={onSubmit} className="space-y-3.5">
                {error && <div role="alert" className="p-2.5 rounded-xl bg-[var(--kurenai)]/10 text-[var(--kurenai)] text-xs font-medium">{error}</div>}
                <label className="block space-y-1.5 text-xs text-left">
                  <span className="font-bold opacity-80">{t('auth.email')}</span>
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-11 px-3.5 rounded-xl border border-black/15 bg-[var(--washi)]/35 focus:bg-white focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/15 outline-none text-sm transition-all" />
                </label>
                <label className="block space-y-1.5 text-xs text-left">
                  <span className="font-bold opacity-80">{t('auth.password')}</span>
                  <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full h-11 px-3.5 rounded-xl border border-black/15 bg-[var(--washi)]/35 focus:bg-white focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/15 outline-none text-sm transition-all" />
                </label>
                <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }} type="submit" className="w-full h-11 rounded-xl bg-gradient-to-r from-[#1F2328] to-[#323942] text-white text-sm font-bold shadow-md cursor-pointer">
                  {t('auth.signIn')}
                </motion.button>
              </form>

              <div className="text-center text-xs pt-1">
                <Link to="/register" className="text-[var(--ai)] font-bold hover:underline">
                  {t('auth.noAccount')}
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      <GoogleAccountModal open={googleOpen} onClose={() => setGoogleOpen(false)} onSelect={onGoogleSelect} />
    </div>
  );
}

export function RegisterPage() {
  const { t } = useTranslation();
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
    } catch {
      setError('Registration failed — email may already be in use');
    }
  };

  const onGoogleSelect = async (gEmail: string, gName: string) => {
    setGoogleOpen(false);
    setError(null);
    try {
      await dispatch(googleLoginThunk({ email: gEmail, name: gName })).unwrap();
      await dispatch(fetchProfileThunk()).unwrap();
      navigate('/app/dashboard');
    } catch {
      setError('Google sign-up failed');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--washi)] text-[var(--sumi)] flex flex-col">
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-black/10 px-4 sm:px-8 h-16 flex items-center justify-between shadow-xs">
        <Link to="/"><KintaiLogo size={34} /></Link>
        <div className="flex items-center gap-3 text-xs">
          <LanguageSwitcher />
          <Link to="/" className="font-bold text-[var(--ai)] hover:underline">← {t('app.backHome')}</Link>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-5 relative min-h-[280px] lg:min-h-full overflow-hidden flex items-end"
        >
          <img
            src="/images/tokyo_org_onboarding.jpg"
            alt="Shibuya Headquarters Onboarding"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D2333]/94 via-[#165E83]/50 to-transparent" />
          <div className="relative z-10 p-6 sm:p-10 text-white space-y-4">
            <span className="inline-block px-3.5 py-1 rounded-full bg-white/15 backdrop-blur border border-white/25 text-xs font-bold">
              {t('registerForm.stepBadge')}
            </span>
            <h2 className="text-2xl font-extrabold leading-snug">{t('auth.registerSubtitle')}</h2>
            <ul className="text-xs text-white/90 space-y-2">
              <li>✓ {t('auth.onboardCheck1')}</li>
              <li>✓ {t('auth.onboardCheck2')}</li>
              <li>✓ {t('auth.onboardCheck3')}</li>
            </ul>
          </div>
        </motion.div>

        <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-xl rounded-[2rem] bg-white/95 backdrop-blur-xl border border-white/80 shadow-[0_24px_60px_rgba(22,94,131,0.16)] ring-1 ring-black/5 overflow-hidden"
          >
            <div className="h-1.5 bg-gradient-to-r from-[#165E83] via-[#4BA3C7] to-[#D9482B]" />
            <div className="p-7 sm:p-8 space-y-4">
              <div className="flex items-center justify-between pb-3.5 border-b border-black/10">
                <KintaiLogo size={32} />
                <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-[var(--shu)]/10 text-[var(--shu)]">
                  {t('dashboard.ownerTag')}
                </span>
              </div>
              <h1 className="text-xl font-extrabold tracking-tight text-left">{t('auth.registerTitle')}</h1>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setGoogleOpen(true)}
                className="w-full h-11 px-4 rounded-xl border border-black/15 bg-white text-[#1F2328] hover:bg-black/5 text-sm font-semibold flex items-center justify-center gap-2.5 shadow-xs cursor-pointer transition-colors"
              >
                <GoogleIcon />
                <span>{t('auth.continueGoogle')}</span>
              </motion.button>

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-black/10" />
                <span className="px-3 text-[11px] font-bold uppercase tracking-wider opacity-45">OR</span>
                <div className="flex-1 border-t border-black/10" />
              </div>

              <form onSubmit={onSubmit} className="space-y-3.5">
                {error && <div className="p-2.5 rounded-xl bg-[var(--kurenai)]/10 text-[var(--kurenai)] text-xs font-medium">{error}</div>}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <input required placeholder={t('registerForm.companyJa')} value={companyNameJa} onChange={(e) => setCompanyNameJa(e.target.value)} className="h-11 px-3.5 rounded-xl border border-black/15 bg-[var(--washi)]/35 focus:bg-white focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/15 outline-none transition-all" />
                  <input required placeholder={t('registerForm.companyKana')} value={companyNameKana} onChange={(e) => setCompanyNameKana(e.target.value)} className="h-11 px-3.5 rounded-xl border border-black/15 bg-[var(--washi)]/35 focus:bg-white focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/15 outline-none transition-all" />
                  <input required placeholder={t('registerForm.companyEn')} value={companyNameEn} onChange={(e) => setCompanyNameEn(e.target.value)} className="h-11 px-3.5 rounded-xl border border-black/15 bg-[var(--washi)]/35 focus:bg-white focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/15 outline-none transition-all" />
                  <select value={prefecture} onChange={(e) => setPrefecture(e.target.value)} className="h-11 px-3.5 rounded-xl border border-black/15 bg-[var(--washi)]/35 focus:bg-white focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/15 outline-none transition-all">
                    <option value="Tokyo">Tokyo (¥1,280 min)</option>
                    <option value="Osaka">Osaka (¥1,231 min)</option>
                    <option value="Fukuoka">Fukuoka (¥1,114 min)</option>
                  </select>
                  <input required placeholder={t('registerForm.storeJa')} value={storeNameJa} onChange={(e) => setStoreNameJa(e.target.value)} className="h-11 px-3.5 rounded-xl border border-black/15 bg-[var(--washi)]/35 focus:bg-white focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/15 outline-none transition-all" />
                  <input required placeholder={t('registerForm.storeEn')} value={storeNameEn} onChange={(e) => setStoreNameEn(e.target.value)} className="h-11 px-3.5 rounded-xl border border-black/15 bg-[var(--washi)]/35 focus:bg-white focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/15 outline-none transition-all" />
                  <input required type="email" placeholder={t('auth.email')} value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 px-3.5 rounded-xl border border-black/15 bg-[var(--washi)]/35 focus:bg-white focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/15 outline-none transition-all" />
                  <input required type="password" minLength={8} placeholder={t('auth.password')} value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 px-3.5 rounded-xl border border-black/15 bg-[var(--washi)]/35 focus:bg-white focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/15 outline-none transition-all" />
                </div>
                <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }} type="submit" className="w-full h-11 rounded-xl bg-gradient-to-r from-[#165E83] to-[#1E78A6] text-white text-sm font-bold shadow-md shadow-[#165E83]/20 cursor-pointer">
                  {t('auth.register')}
                </motion.button>
              </form>

              <div className="text-center text-xs pt-1">
                <Link to="/login" className="text-[var(--ai)] font-bold hover:underline">
                  {t('auth.hasAccount')}
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      <GoogleAccountModal open={googleOpen} onClose={() => setGoogleOpen(false)} onSelect={onGoogleSelect} />
    </div>
  );
}

export function AboutPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');

  return (
    <div className="min-h-screen bg-[var(--washi)] text-[var(--sumi)] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-black/10 bg-[var(--surface)]/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/"><KintaiLogo size={38} /></Link>
          <div className="flex items-center gap-3 text-sm font-semibold">
            <LanguageSwitcher />
            <Link to="/" className="hover:text-[var(--ai)]">{t('app.backHome')}</Link>
            <Link to="/login" className="px-4 py-2 rounded-xl bg-[var(--ai)] text-white">{t('auth.signIn')}</Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-12 flex-1">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl overflow-hidden bg-[var(--surface)] border border-black/10 shadow-xl grid grid-cols-1 lg:grid-cols-12"
        >
          <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center space-y-4">
            <span className="text-xs font-bold uppercase tracking-widest text-[var(--shu)]">{t('nav.about')}</span>
            <h1 className="text-3xl font-extrabold leading-tight">
              {isJa
                ? '日本のシフト・勤怠管理に、法適合と安心を。'
                : 'Built in Tokyo for mistake-free Japanese shift & attendance operations.'}
            </h1>
            <p className="text-sm opacity-80 leading-relaxed">{t('landing.subheadline')}</p>
            <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
              <div className="p-3 rounded-xl bg-[var(--washi)] border border-black/10">
                <div className="font-extrabold text-lg text-[var(--ai)] font-mono">99.98%</div>
                <div className="opacity-75">{isJa ? '稼働率 SLA (JST)' : 'Uptime SLA (JST)'}</div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--washi)] border border-black/10">
                <div className="font-extrabold text-lg text-[var(--shu)] font-mono">CP932</div>
                <div className="opacity-75">{isJa ? 'Shift-JIS給与出力' : 'Native Shift-JIS CSV'}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/login" className="px-5 py-2.5 rounded-xl bg-[var(--ai)] text-white text-sm font-semibold shadow">
                {t('auth.tryManager')} →
              </Link>
              <Link to="/register" className="px-5 py-2.5 rounded-xl border border-black/15 text-sm font-semibold">
                {t('auth.register')}
              </Link>
            </div>
          </div>
          <div className="lg:col-span-6 min-h-[280px]">
            <img
              src="/images/japanese_izakaya_pos_twilight_1796879923652.jpg"
              alt="Japanese Store Operations"
              className="w-full h-full object-cover"
            />
          </div>
        </motion.section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              title: isJa ? '労働基準法エンジン (34・37条)' : 'Labor Standards Act Engine',
              desc: isJa
                ? '6時間超45分・8時間超60分の休憩チェックと22:00-05:00深夜割増を自動検証します。'
                : 'Pure config-driven rules verify Art. 34 breaks (45m/60m) and Art. 37 1.25x night/overtime premiums.',
            },
            {
              title: isJa ? '改ざん検知 SHA-256 監査ログ' : 'Tamper-Evident SHA-256 Audit',
              desc: isJa
                ? '打刻・シフト公開・給与確定をすべてハッシュ連鎖で記録し、労基署対応を支援します。'
                : 'Append-only hash-chained logs protect every clock punch, shift publish, and payroll confirmation.',
            },
            {
              title: isJa ? '日英バイリンガル標準対応' : 'Bilingual EN / JA First',
              desc: isJa
                ? '日本人スタッフも外国人留学生スタッフも、ワンクリックで母国語UIに切り替え可能です。'
                : 'Switch seamlessly between English and Japanese across shifts, kiosk terminals, and wage statements.',
            },
          ].map((pillar) => (
            <motion.div
              key={pillar.title}
              whileHover={{ y: -3 }}
              className="p-6 rounded-2xl bg-[var(--surface)] border border-black/10 shadow-sm space-y-2"
            >
              <div className="w-8 h-1 rounded-full bg-[var(--shu)]" />
              <h2 className="font-extrabold text-base">{pillar.title}</h2>
              <p className="text-xs opacity-75 leading-relaxed">{pillar.desc}</p>
            </motion.div>
          ))}
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-extrabold">
            {isJa ? '導入店舗・スタッフモデル' : 'Real Storefront & Staff Workflows'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { name: isJa ? '佐藤 健太郎' : 'Kentaro Sato', role: isJa ? '店長' : 'Store Manager', img: '/images/tokyo_store_manager_portrait_1796879915549.jpg' },
              { name: isJa ? '佐藤 健' : 'Kenji Sato', role: isJa ? 'バリスタ' : 'Barista', img: '/images/staff_kenji.jpg' },
              { name: isJa ? '高橋 メイ' : 'Mei Takahashi', role: isJa ? '103万円の壁対策' : '¥1.03M Wall Guard', img: '/images/staff_mei.jpg' },
              { name: isJa ? '林 アオイ' : 'Aoi Hayashi', role: isJa ? '留学生 (週28h)' : 'Intl Student (28h)', img: '/images/staff_aoi.jpg' },
            ].map((p) => (
              <motion.div key={p.name} whileHover={{ y: -4 }} className="rounded-2xl bg-[var(--surface)] border border-black/10 overflow-hidden shadow-sm">
                <img src={p.img} alt={p.name} loading="lazy" decoding="async" className="w-full h-52 object-cover object-top" />
                <div className="p-4">
                  <div className="text-xs font-bold text-[var(--ai)]">{p.role}</div>
                  <div className="font-bold text-sm mt-0.5">{p.name}</div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl overflow-hidden bg-[var(--surface)] border border-black/10 shadow-lg grid grid-cols-1 md:grid-cols-12 items-center">
          <div className="md:col-span-5 h-56 md:h-full">
            <img src="/images/tokyo_org_onboarding.jpg" alt="Tokyo Headquarters" loading="lazy" decoding="async" className="w-full h-full object-cover" />
          </div>
          <div className="md:col-span-7 p-6 sm:p-8 space-y-3">
            <div className="text-xs font-bold text-[var(--ai)]">Shibuya, Tokyo · Kintai Flow Inc.</div>
            <h3 className="text-xl font-extrabold">
              {isJa ? '30秒で貴社専用の勤怠ワークスペースを開設' : 'Launch your compliant Japanese workspace in 30 seconds'}
            </h3>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/register" className="px-5 py-2.5 rounded-xl bg-[var(--ai)] text-white text-xs font-bold shadow">
                {t('auth.getStarted')} →
              </Link>
              <Link to="/kiosk/sakura-shibuya" className="px-5 py-2.5 rounded-xl border border-black/15 text-xs font-bold">
                {t('nav.kiosk')}
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[var(--washi)] text-center space-y-3">
      <KintaiLogo size={46} showText={false} />
      <div className="text-5xl font-extrabold text-[var(--ai)]">404</div>
      <p className="text-sm opacity-80">Page not found / ページが見つかりません</p>
      <Link to="/" className="px-4 py-2 rounded-lg bg-[var(--ai)] text-white text-sm font-semibold">Home</Link>
    </div>
  );
}

export function ForbiddenPage() {
  return (
    <div className="p-8 text-center space-y-3">
      <div className="text-4xl font-extrabold text-[var(--kurenai)]">403</div>
      <p className="text-sm opacity-80">Permission denied / アクセス権限がありません</p>
    </div>
  );
}
