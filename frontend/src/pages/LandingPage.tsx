import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, FileSpreadsheet, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { demoLoginThunk, Role, useAppDispatch } from '../app/store';
import { KintaiLogo } from '../components/ui/KintaiLogo';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { getApiBaseUrl } from '../lib/http';
import { evaluateShiftClient } from '../lib/laborRules';

export function LandingPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [serverWarming, setServerWarming] = useState(false);
  const [activeService, setActiveService] = useState('shifts');
  const [jstNow, setJstNow] = useState(() => DateTime.now().setZone('Asia/Tokyo'));

  const [startHm, setStartHm] = useState('17:00');
  const [endHm, setEndHm] = useState('23:30');
  const [breakMin, setBreakMin] = useState(45);
  const [wageYen, setWageYen] = useState(1200);
  const [isHoliday, setIsHoliday] = useState(false);

  useEffect(() => {
    const jstInterval = setInterval(() => {
      setJstNow(DateTime.now().setZone('Asia/Tokyo'));
    }, 1000);
    const slowTimer = setTimeout(() => setServerWarming(true), 1500);
    fetch(`${getApiBaseUrl()}/ping`)
      .then(() => clearTimeout(slowTimer))
      .catch(() => clearTimeout(slowTimer));
    return () => {
      clearInterval(jstInterval);
      clearTimeout(slowTimer);
    };
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDemo = async (role: Role) => {
    await dispatch(demoLoginThunk(role)).unwrap();
    navigate('/app/dashboard');
  };

  const services = [
    {
      id: 'shifts',
      tab: t('landing.service1Tab'),
      title: t('landing.service1Title'),
      img: '/images/kintai_flow_hero_1796879924987.jpg',
      points: [t('landing.service1P1'), t('landing.service1P2'), t('landing.service1P3')],
    },
    {
      id: 'clock',
      tab: t('landing.service2Tab'),
      title: t('landing.service2Title'),
      img: '/images/kintai_flow_3d_showcase_1796879911581.jpg',
      points: [t('landing.service2P1'), t('landing.service2P2'), t('landing.service2P3')],
    },
    {
      id: 'payroll',
      tab: t('landing.service3Tab'),
      title: t('landing.service3Title'),
      img: '/images/kintai_flow_ui_showcase_1796879918961.jpg',
      points: [t('landing.service3P1'), t('landing.service3P2'), t('landing.service3P3')],
    },
  ];

  const currentService = services.find((s) => s.id === activeService) ?? services[0];

  const sim = evaluateShiftClient({
    startHm,
    endHm,
    breakMinutes: breakMin,
    hourlyYen: wageYen,
    isLegalHoliday: isHoliday,
  });

  const applyPreset = (s: string, e: string, b: number, w: number, h: boolean) => {
    setStartHm(s);
    setEndHm(e);
    setBreakMin(b);
    setWageYen(w);
    setIsHoliday(h);
  };

  const regularMin = Math.max(0, sim.netMinutes - sim.overtimeMinutes - sim.nightMinutes);
  const totalTimeline = Math.max(1, sim.grossMinutes);

  const secDeg = jstNow.second * 6;
  const minDeg = jstNow.minute * 6 + jstNow.second * 0.1;
  const hourDeg = (jstNow.hour % 12) * 30 + jstNow.minute * 0.5;

  return (
    <div
      className="min-h-screen bg-[var(--washi)] text-[var(--sumi)] flex flex-col relative overflow-x-clip"
      style={{
        backgroundImage:
          'radial-gradient(circle at 85% 6%, rgba(22,94,131,0.10), transparent 36%), radial-gradient(circle at 12% 24%, rgba(217,72,43,0.08), transparent 32%)',
      }}
    >
      {/* Always-Visible Floating Frosted-Glass Header with Backdrop Blur */}
      <header className="fixed top-3 inset-x-0 z-50 px-3 sm:px-6 pointer-events-none">
        <div className="pointer-events-auto max-w-7xl mx-auto h-16 px-4 sm:px-6 rounded-2xl bg-white/75 backdrop-blur-xl border border-white/70 shadow-[0_14px_40px_rgba(22,94,131,0.12)] ring-1 ring-black/5 flex items-center justify-between gap-3">
          <Link to="/" aria-label="Kintai Flow Home" className="shrink-0">
            <KintaiLogo size={34} />
          </Link>

          <nav className="hidden lg:flex items-center gap-1 text-xs font-bold whitespace-nowrap">
            {[
              { label: t('nav.services'), onClick: () => scrollToSection('services') },
              { label: t('nav.compliance'), onClick: () => scrollToSection('compliance-features') },
              { label: t('nav.calculator'), onClick: () => scrollToSection('live-simulator') },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="px-3.5 py-2 rounded-xl hover:bg-[var(--ai)]/10 hover:text-[var(--ai)] transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
            <Link to="/about" className="px-3.5 py-2 rounded-xl hover:bg-[var(--ai)]/10 hover:text-[var(--ai)] transition-colors">
              {t('nav.about')}
            </Link>
            <Link to="/kiosk/sakura-shibuya" className="px-3.5 py-2 rounded-xl hover:bg-[var(--ai)]/10 hover:text-[var(--ai)] transition-colors">
              {t('nav.kiosk')}
            </Link>
          </nav>

          <div className="flex items-center gap-2 text-xs shrink-0 whitespace-nowrap">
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

      {/* 1. Fancy 3D Hero Stage (padded for fixed header) */}
      <section className="relative pt-24 pb-12 lg:pt-28 lg:pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-5"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 backdrop-blur border border-[var(--ai)]/20 text-[var(--ai)] text-xs font-bold shadow-xs">
              <ShieldCheck className="w-4 h-4 text-[var(--shu)]" />
              <span>{t('landing.badge')}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
              {t('landing.headline')}
            </h1>

            <p className="text-sm sm:text-base opacity-75 max-w-lg">
              {t('landing.subheadline')}
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <motion.button
                whileHover={{ scale: 1.03, y: -2 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => handleDemo('MANAGER')}
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#165E83] to-[#1E78A6] text-white font-bold text-sm shadow-lg shadow-[#165E83]/25 cursor-pointer"
              >
                {t('auth.tryManager')} →
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.03, y: -2 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => handleDemo('STAFF')}
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#D9482B] to-[#F05D3F] text-white font-bold text-sm shadow-lg shadow-[#D9482B]/25 cursor-pointer"
              >
                {t('auth.tryStaff')}
              </motion.button>
              <Link
                to="/kiosk/sakura-shibuya"
                className="px-5 py-3.5 rounded-2xl bg-white/90 backdrop-blur border border-black/10 font-bold text-sm hover:bg-white shadow-xs transition-all"
              >
                {t('nav.kiosk')}
              </Link>
            </div>

            {serverWarming && (
              <div className="text-xs font-medium text-[var(--ai)]">{t('landing.wakingServer')}</div>
            )}

            {/* Sleek 3D Frosted-Glass JST Clock Card */}
            <motion.div
              whileHover={{ y: -2 }}
              className="inline-flex items-center gap-4 px-5 py-4 rounded-2xl bg-gradient-to-r from-white/95 to-[#F7F3EA]/90 backdrop-blur-xl border border-white/80 shadow-[0_16px_38px_rgba(22,94,131,0.14)] ring-1 ring-[#165E83]/10"
            >
              <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-white via-[#F7F3EA] to-[#DCEBF2] border-2 border-[var(--ai)]/45 shadow-inner flex items-center justify-center shrink-0">
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                  <span
                    key={deg}
                    className={`absolute rounded-full ${deg % 90 === 0 ? 'w-0.5 h-2 bg-[var(--ai)]' : 'w-[1px] h-1 bg-[var(--ai)]/45'}`}
                    style={{ transform: `rotate(${deg}deg) translateY(-24px)` }}
                  />
                ))}
                <div
                  className="absolute w-1 h-4 bg-[var(--sumi)] rounded-full origin-bottom"
                  style={{ bottom: '50%', transform: `rotate(${hourDeg}deg)` }}
                />
                <div
                  className="absolute w-0.5 h-5.5 bg-[var(--ai)] rounded-full origin-bottom"
                  style={{ bottom: '50%', transform: `rotate(${minDeg}deg)` }}
                />
                <div
                  className="absolute w-[1.5px] h-6 bg-[var(--shu)] rounded-full origin-bottom"
                  style={{ bottom: '50%', transform: `rotate(${secDeg}deg)` }}
                />
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--shu)] ring-2 ring-white z-10" />
              </div>
              <div className="text-left">
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--matcha)]/12 text-[10px] font-extrabold uppercase tracking-wider text-[var(--matcha)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--matcha)] animate-pulse" />
                  JST LIVE
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums tracking-tight text-[var(--sumi)] mt-0.5">
                  {jstNow.toFormat('HH:mm:ss')}
                </div>
                <div className="text-[11px] font-medium opacity-70">
                  {jstNow.setLocale(isJa ? 'ja' : 'en').toFormat('yyyy/MM/dd (ccc)')} · Tokyo
                </div>
              </div>
            </motion.div>
          </motion.div>

          {/* Right 3D Perspective Visual Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-6"
            style={{ perspective: '1200px' }}
          >
            <motion.div
              whileHover={{ rotateY: -2, rotateX: 1.5 }}
              transition={{ type: 'spring', stiffness: 180, damping: 20 }}
              className="relative rounded-[2rem] overflow-hidden bg-white border border-white/70 shadow-[0_24px_60px_rgba(22,94,131,0.18)]"
            >
              <img
                src="/images/cafe_sakura_shibuya_hero_1796879921381.jpg"
                alt="Cafe Sakura Shibuya"
                className="w-full h-[360px] sm:h-[430px] object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D2333]/85 via-transparent to-[#165E83]/15" />

              <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
                <span className="px-3.5 py-1.5 rounded-full bg-white/90 backdrop-blur text-[#165E83] text-xs font-extrabold shadow-sm">
                  Cafe Sakura Shibuya · Tokyo
                </span>
                <span className="px-3 py-1.5 rounded-full bg-[#2E6F40]/90 backdrop-blur text-white text-xs font-bold shadow-sm">
                  ✓ 36協定 · Art. 34
                </span>
              </div>

              <div className="absolute bottom-4 left-4 right-4 rounded-2xl bg-white/92 backdrop-blur-md border border-white/60 p-4 shadow-xl flex flex-wrap items-center justify-between gap-3 text-[#1F2328]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#165E83] to-[#1E78A6] text-white flex items-center justify-center font-extrabold text-sm shadow">
                    3D
                  </div>
                  <div>
                    <div className="text-xs font-extrabold">{t('landing.heroCardTitle')}</div>
                    <div className="text-[11px] opacity-70">{t('landing.heroCardSub')}</div>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-[var(--shu)] text-white text-xs font-extrabold">
                  Shift-JIS CP932
                </span>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* 2. Sleek Trust Strip */}
      <section className="bg-white/80 backdrop-blur border-y border-black/10 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs sm:text-sm">
          {[
            { icon: ShieldCheck, title: t('landing.trust1Title'), sub: t('landing.trust1Sub') },
            { icon: Clock, title: t('landing.trust2Title'), sub: t('landing.trust2Sub') },
            { icon: FileSpreadsheet, title: t('landing.trust3Title'), sub: t('landing.trust3Sub') },
            { icon: Users, title: t('landing.trust4Title'), sub: t('landing.trust4Sub') },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <motion.div key={item.title} whileHover={{ y: -2 }} className="flex items-center gap-3 p-2 rounded-xl">
                <div className="w-10 h-10 rounded-xl bg-[var(--ai)]/10 text-[var(--ai)] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold">{item.title}</div>
                  <div className="text-xs opacity-70">{item.sub}</div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 3. Visual-First 3-Tab 3D Showcase */}
      <section id="services" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-7 w-full">
        <div className="text-center max-w-xl mx-auto space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[var(--shu)]">
            <Sparkles className="w-3.5 h-3.5" />
            {t('landing.servicesEyebrow')}
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold">{t('landing.servicesTitle')}</h2>
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {services.map((s) => (
            <motion.button
              whileTap={{ scale: 0.96 }}
              key={s.id}
              type="button"
              onClick={() => setActiveService(s.id)}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeService === s.id
                  ? 'bg-gradient-to-r from-[#165E83] to-[#1E78A6] text-white shadow-md'
                  : 'bg-white border border-black/10 hover:border-[var(--ai)]/40'
              }`}
            >
              {s.tab}
            </motion.button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={currentService.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="rounded-[2rem] bg-white border border-black/10 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12"
          >
            <div className="lg:col-span-7 bg-[#0E1722] relative min-h-[280px]">
              <img
                src={currentService.img}
                alt={currentService.title}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover max-h-[420px]"
              />
            </div>
            <div className="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-center space-y-5">
              <h3 className="text-xl sm:text-2xl font-extrabold">{currentService.title}</h3>
              <ul className="space-y-3 text-sm">
                {currentService.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[var(--matcha)] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleDemo('MANAGER')}
                  className="px-5 py-2.5 rounded-xl bg-[var(--ai)] text-white text-xs font-bold shadow cursor-pointer"
                >
                  {t('auth.tryManager')} →
                </button>
                <Link
                  to="/register"
                  className="px-5 py-2.5 rounded-xl border border-black/15 text-xs font-bold hover:bg-black/5"
                >
                  {t('auth.getStarted')}
                </Link>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </section>

      {/* 4. Real Storefronts & Compliance Visual Section */}
      <section id="compliance-features" className="bg-white/85 backdrop-blur border-y border-black/10 py-16">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
        >
          <div className="lg:col-span-5 space-y-4">
            <span className="text-xs font-bold uppercase tracking-widest text-[var(--shu)]">
              {t('landing.compEyebrow')}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold">{t('landing.compTitle')}</h2>

            <div className="rounded-3xl overflow-hidden border border-black/10 bg-[var(--washi)] shadow-lg">
              <img
                src="/images/japanese_izakaya_pos_twilight_1796879923652.jpg"
                alt="Osaka and Fukuoka Store Operations"
                loading="lazy"
                decoding="async"
                className="w-full h-48 object-cover"
              />
              <div className="p-4 flex items-center gap-3.5">
                <img
                  src="/images/tokyo_store_manager_portrait_1796879915549.jpg"
                  alt="Store Manager Sato"
                  loading="lazy"
                  decoding="async"
                  className="w-12 h-12 rounded-full object-cover object-top ring-2 ring-[var(--ai)] shrink-0"
                />
                <div className="text-xs">
                  <div className="font-bold">{t('landing.compQuote')}</div>
                  <div className="opacity-70 mt-0.5">{t('landing.compQuoteBy')}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <motion.div whileHover={{ y: -3 }} className="p-6 rounded-2xl border border-black/10 bg-[var(--washi)]/70 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ai)]">{t('landing.comp36Title')}</span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--yamabuki)]/20 text-[var(--sumi)] text-[11px] font-bold">
                  {t('landing.comp36Warn')}
                </span>
              </div>
              <div className="text-2xl font-extrabold font-mono">41.5h / 45.0h</div>
              <div className="w-full h-2.5 rounded-full bg-black/10 overflow-hidden">
                <div className="h-full bg-[var(--yamabuki)] rounded-full" style={{ width: '92%' }} />
              </div>
            </motion.div>

            <motion.div whileHover={{ y: -3 }} className="p-6 rounded-2xl border border-black/10 bg-[var(--washi)]/70 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ai)]">{t('landing.compWallTitle')}</span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--matcha)]/20 text-[var(--matcha)] text-[11px] font-bold">
                  85%
                </span>
              </div>
              <div className="text-2xl font-extrabold font-mono">¥875,500</div>
              <div className="text-xs opacity-70">{t('landing.compWallSub')}</div>
            </motion.div>

            <motion.div whileHover={{ y: -3 }} className="p-6 rounded-2xl border border-black/10 bg-[var(--washi)]/70 space-y-2 sm:col-span-2 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--ai)]">{t('landing.compAuditTitle')}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--matcha)] text-white text-[11px] font-bold">
                  SHA-256 Verified
                </span>
              </div>
              <p className="text-xs opacity-75">{t('landing.compAuditDesc')}</p>
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* 5. Live Labor-Law & Wage Simulator */}
      <section id="live-simulator" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 w-full">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="rounded-[2rem] bg-white border border-black/10 shadow-2xl overflow-hidden"
        >
          <div className="h-1.5 bg-gradient-to-r from-[#165E83] via-[#4BA3C7] to-[#D9482B]" />
          <div className="p-6 sm:p-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[var(--shu)]">
                {t('landing.simEyebrow')}
              </span>
              <h2 className="text-2xl font-extrabold mt-1">{t('landing.simTitle')}</h2>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <button type="button" onClick={() => applyPreset('17:00', '23:30', 45, 1200, false)} className="px-3 py-1.5 rounded-lg border border-black/15 font-semibold hover:bg-black/5 cursor-pointer">
                {t('landing.presetNight')}
              </button>
              <button type="button" onClick={() => applyPreset('09:00', '19:30', 60, 1300, false)} className="px-3 py-1.5 rounded-lg border border-black/15 font-semibold hover:bg-black/5 cursor-pointer">
                {t('landing.presetOT')}
              </button>
              <button type="button" onClick={() => applyPreset('10:00', '16:30', 0, 1280, false)} className="px-3 py-1.5 rounded-lg border border-[var(--kurenai)]/30 text-[var(--kurenai)] font-semibold hover:bg-[var(--kurenai)]/5 cursor-pointer">
                {t('landing.presetBreakErr')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold opacity-75">{t('landing.simStart')}</span>
              <input type="time" value={startHm} onChange={(e) => setStartHm(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-black/15 bg-transparent font-mono" />
            </label>
            <label className="space-y-1">
              <span className="font-semibold opacity-75">{t('landing.simEnd')}</span>
              <input type="time" value={endHm} onChange={(e) => setEndHm(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-black/15 bg-transparent font-mono" />
            </label>
            <label className="space-y-1">
              <span className="font-semibold opacity-75">{t('landing.simBreak')}</span>
              <input type="number" min={0} max={180} value={breakMin} onChange={(e) => setBreakMin(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-black/15 bg-transparent font-mono" />
            </label>
            <label className="space-y-1">
              <span className="font-semibold opacity-75">{t('landing.simWage')}</span>
              <input type="number" min={900} step={10} value={wageYen} onChange={(e) => setWageYen(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-black/15 bg-transparent font-mono" />
            </label>
            <label className="flex items-center gap-2 pt-5 cursor-pointer">
              <input type="checkbox" checked={isHoliday} onChange={(e) => setIsHoliday(e.target.checked)} />
              <span className="font-semibold">{t('landing.simHoliday')}</span>
            </label>
          </div>

          <div className="space-y-2">
            <div className="h-4 w-full rounded-full bg-black/10 overflow-hidden flex">
              <div className="h-full bg-[var(--ai)]" style={{ width: `${Math.round((regularMin / totalTimeline) * 100)}%` }} />
              <div className="h-full bg-[var(--shu)]" style={{ width: `${Math.round((sim.nightMinutes / totalTimeline) * 100)}%` }} />
              <div className="h-full bg-[var(--yamabuki)]" style={{ width: `${Math.round((sim.overtimeMinutes / totalTimeline) * 100)}%` }} />
              <div className="h-full bg-black/25" style={{ width: `${Math.round((breakMin / totalTimeline) * 100)}%` }} />
            </div>
            <div className="flex flex-wrap gap-4 text-[11px] opacity-75">
              <span>■ Base ({regularMin}m)</span>
              <span>■ Night 22:00+ 1.25x ({sim.nightMinutes}m)</span>
              <span>■ Overtime &gt;8h ({sim.overtimeMinutes}m)</span>
              <span>■ Break ({breakMin}m)</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-black/10">
            <div>
              <div className="text-xs opacity-65">{t('landing.simGrossNet')}</div>
              <div className="text-lg font-extrabold font-mono">{sim.grossMinutes}m / {sim.netMinutes}m</div>
            </div>
            <div>
              <div className="text-xs opacity-65">{t('landing.simNightMin')}</div>
              <div className="text-lg font-extrabold font-mono text-[var(--shu)]">{sim.nightMinutes}m</div>
            </div>
            <div>
              <div className="text-xs opacity-65">{t('landing.simBreakGuard')}</div>
              <div className={`text-sm font-bold ${sim.breakViolation ? 'text-[var(--kurenai)]' : 'text-[var(--matcha)]'}`}>
                {sim.breakViolation
                  ? t('landing.simBreakWarn', { req: sim.requiredBreakMinutes })
                  : t('landing.simBreakOk')}
              </div>
            </div>
            <div>
              <div className="text-xs opacity-65">{t('landing.simTotal')}</div>
              <div className="text-2xl font-extrabold font-mono text-[var(--ai)]">
                ¥{sim.totalYen.toLocaleString('en-US')}
              </div>
            </div>
          </div>
          </div>
        </motion.div>
      </section>

      {/* 6. Fancy Japanese Enterprise Footer */}
      <footer className="bg-gradient-to-b from-white to-[#F2ECE0] border-t border-black/10 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
          <div className="space-y-3">
            <KintaiLogo size={34} />
            <p className="opacity-75 leading-relaxed">{t('landing.footerDesc')}</p>
          </div>
          <div className="space-y-2.5">
            <div className="font-extrabold text-sm text-[var(--ai)]">{t('nav.services')}</div>
            <ul className="space-y-2 opacity-80">
              <li><Link to="/login" className="hover:text-[var(--ai)] font-medium">{t('nav.schedule')}</Link></li>
              <li><Link to="/kiosk/sakura-shibuya" className="hover:text-[var(--ai)] font-medium">{t('nav.kiosk')}</Link></li>
              <li><Link to="/login" className="hover:text-[var(--ai)] font-medium">{t('nav.payroll')}</Link></li>
            </ul>
          </div>
          <div className="space-y-2.5">
            <div className="font-extrabold text-sm text-[var(--ai)]">{t('nav.compliance')}</div>
            <ul className="space-y-2 opacity-80">
              <li>{t('landing.trust1Title')}</li>
              <li>{t('landing.trust2Title')}</li>
              <li>{t('landing.trust3Title')}</li>
            </ul>
          </div>
          <div className="space-y-2.5">
            <div className="font-extrabold text-sm text-[var(--ai)]">{t('nav.about')}</div>
            <ul className="space-y-2 opacity-80">
              <li><Link to="/about" className="hover:text-[var(--ai)] font-medium">{t('nav.about')}</Link></li>
              <li><Link to="/register" className="hover:text-[var(--ai)] font-medium">{t('auth.register')}</Link></li>
              <li><Link to="/login" className="hover:text-[var(--ai)] font-medium">{t('auth.signIn')}</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-black/10 py-4 px-4 sm:px-6 text-[11px] opacity-75 flex flex-wrap items-center justify-between max-w-7xl mx-auto gap-2">
          <span>© 2026 {t('app.title')}. {t('app.legalNotice')}</span>
          <LanguageSwitcher />
        </div>
      </footer>
    </div>
  );
}
