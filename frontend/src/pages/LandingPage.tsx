import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Fingerprint,
  Gauge,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { demoLoginThunk, Role, useAppDispatch } from '../app/store';
import { KintaiLogo } from '../components/ui/KintaiLogo';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { Reveal } from '../components/ui/Reveal';
import { getApiBaseUrl } from '../lib/http';
import { evaluateShiftClient } from '../lib/laborRules';

const fadeUpVariant = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: 'easeOut' as const } },
};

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
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
      desc: t('landing.service1Desc'),
      img: '/images/washi_service_shifts.png',
      points: [t('landing.service1P1'), t('landing.service1P2'), t('landing.service1P3')],
    },
    {
      id: 'clock',
      tab: t('landing.service2Tab'),
      title: t('landing.service2Title'),
      desc: t('landing.service2Desc'),
      img: '/images/washi_service_kiosk.png',
      points: [t('landing.service2P1'), t('landing.service2P2'), t('landing.service2P3')],
    },
    {
      id: 'payroll',
      tab: t('landing.service3Tab'),
      title: t('landing.service3Title'),
      desc: t('landing.service3Desc'),
      img: '/images/washi_service_payroll.png',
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

  const trustItems = [
    { icon: ShieldCheck, title: t('landing.trust1Title'), sub: t('landing.trust1Sub') },
    { icon: Clock, title: t('landing.trust2Title'), sub: t('landing.trust2Sub') },
    { icon: FileSpreadsheet, title: t('landing.trust3Title'), sub: t('landing.trust3Sub') },
    { icon: Users, title: t('landing.trust4Title'), sub: t('landing.trust4Sub') },
  ];

  const inputCls =
    'w-full rounded-xl border border-black/10 bg-[var(--washi)]/80 px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/20';

  return (
    <div className="min-h-screen bg-[var(--washi)] text-[var(--sumi)] flex flex-col relative overflow-x-clip">
      {/* Floating Frosted-Glass Header */}
      <header className={`fixed inset-x-0 z-50 px-3 sm:px-6 pointer-events-none transition-all duration-500 ease-out ${scrolled ? 'top-2' : 'top-3'}`}>
        <div
          className={`pointer-events-auto max-w-7xl mx-auto px-4 sm:px-6 rounded-2xl border ring-1 ring-black/5 flex items-center justify-between gap-3 transition-all duration-500 ease-out ${
            scrolled
              ? 'h-14 bg-white/50 backdrop-blur-2xl backdrop-saturate-200 border-white/40 shadow-[0_24px_60px_-12px_rgba(7,19,30,0.42)]'
              : 'h-16 bg-white/75 backdrop-blur-xl border-white/60 shadow-[0_14px_44px_-18px_rgba(7,19,30,0.3)]'
          }`}
        >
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

      {/* 1. Hero */}
      <section className="relative isolate overflow-hidden bg-[#07131E] text-white pt-28 pb-28 lg:pt-36 lg:pb-32 rounded-b-[2rem] sm:rounded-b-[3rem]">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(22,94,131,0.5),transparent_55%),radial-gradient(ellipse_at_85%_15%,rgba(217,72,43,0.22),transparent_45%)]" />
          <div className="kf-drift absolute -left-24 top-10 h-80 w-80 rounded-full bg-[#165E83]/40 blur-3xl" />
          <div className="kf-drift absolute right-[-6rem] top-32 h-96 w-96 rounded-full bg-[#D9482B]/20 blur-3xl [animation-delay:-7s]" />
          <div className="kf-aurora absolute left-1/3 bottom-[-6rem] h-72 w-72 rounded-full bg-[#E0A100]/10 blur-3xl" />
          <span className="kf-petal" style={{ left: '8%', animationDelay: '1s', animationDuration: '13s' }} />
          <span className="kf-petal" style={{ left: '38%', animationDelay: '5s', animationDuration: '15s' }} />
          <span className="kf-petal" style={{ left: '58%', animationDelay: '3s', animationDuration: '12s' }} />
          <span className="kf-petal" style={{ left: '88%', animationDelay: '7s', animationDuration: '14s' }} />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <motion.div
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: 0.05 } } }}
            className="lg:col-span-6 space-y-6"
          >
            <motion.div variants={fadeUpVariant} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-[11px] font-bold text-[#9AD7EE] backdrop-blur-md">
              <ShieldCheck className="h-3.5 w-3.5 text-[#F2A28F]" />
              <span>{t('landing.badge')}</span>
            </motion.div>

            <motion.h1
              variants={fadeUpVariant}
              lang={isJa ? 'ja' : 'en'}
              className={`font-black tracking-[-0.03em] leading-[1.12] [word-break:auto-phrase] ${
                isJa ? 'text-[2rem] sm:text-[2.6rem] lg:text-[3.1rem]' : 'text-4xl sm:text-5xl lg:text-[3.7rem]'
              }`}
            >
              <span className="kf-gradient-pan bg-gradient-to-br from-white via-white to-[#9AD7EE] bg-clip-text text-transparent">
                {t('landing.headline')}
              </span>
            </motion.h1>

            <motion.p variants={fadeUpVariant} className="max-w-lg text-sm sm:text-base leading-relaxed text-white/70">
              {t('landing.subheadline')}
            </motion.p>

            <motion.div variants={fadeUpVariant} className="flex flex-wrap gap-3 pt-1">
              <motion.button
                whileHover={{ scale: 1.03, y: -2 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => handleDemo('MANAGER')}
                className="kf-shine px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#165E83] via-[#1E78A6] to-[#2B93C4] text-white font-extrabold text-sm shadow-[0_16px_40px_-12px_rgba(43,147,196,0.7)] ring-1 ring-white/20 cursor-pointer"
              >
                {t('auth.tryManager')} →
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.03, y: -2 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => handleDemo('STAFF')}
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#D9482B] via-[#E85A3C] to-[#FF7A5C] text-white font-extrabold text-sm shadow-[0_16px_40px_-12px_rgba(217,72,43,0.7)] ring-1 ring-white/20 cursor-pointer"
              >
                {t('auth.tryStaff')}
              </motion.button>
              <motion.div variants={fadeUpVariant}>
                <Link
                  to="/kiosk/sakura-shibuya"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-white/20 bg-white/[0.06] backdrop-blur-md text-white font-bold text-sm hover:bg-white/15 hover:border-white/35 transition-colors"
                >
                  {t('nav.kiosk')}
                </Link>
              </motion.div>
            </motion.div>

            <motion.div variants={fadeUpVariant} className="flex items-center gap-2 text-[11px] font-medium text-white/50">
              <span className="kf-pulse-ring h-1.5 w-1.5 rounded-full bg-[#8FBF65]" />
              <span>{t('landing.heroDemoNote')}</span>
            </motion.div>
            {serverWarming && (
              <div className="text-xs font-medium text-[#9AD7EE]">{t('landing.wakingServer')}</div>
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12, ease: 'easeOut' }}
            className="relative mx-auto w-full max-w-xl lg:max-w-none lg:col-span-6"
          >
            <div className="kf-glow absolute -inset-5 rounded-[2.6rem] bg-gradient-to-br from-[#2B93C4]/40 via-[#D9482B]/20 to-transparent blur-2xl" />
            <div className="kf-animated-border relative rounded-[2rem] p-[1.5px] shadow-[0_40px_100px_-24px_rgba(0,0,0,0.7)]">
              <div className="rounded-[calc(2rem-1.5px)] bg-[#07131E] p-2">
                <div className="relative overflow-hidden rounded-[1.55rem]">
                  <img
                    src="/images/washi_hero_cafe.png"
                    alt="Cafe Sakura Shibuya"
                    className="kf-kenburns h-[340px] w-full object-cover sm:h-[420px] lg:h-[460px]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#07131E]/85 via-transparent to-transparent" />

                  <span className="kf-float absolute right-4 top-4 rounded-full border border-white/20 bg-[#2E6F40]/90 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm backdrop-blur">
                    ✓ 36協定 · Art. 34
                  </span>

                  <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#07131E]/70 px-4 py-3 backdrop-blur-xl">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#165E83] to-[#4BA3C7] text-white shadow-lg">
                        <Clock className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#B7E08F]">
                          <span className="kf-pulse-ring h-1.5 w-1.5 rounded-full bg-[#8FBF65]" />
                          {t('landing.liveBadge')}
                        </div>
                        <div className="text-[11px] font-medium text-white/60">
                          {jstNow.setLocale(isJa ? 'ja' : 'en').toFormat('yyyy/MM/dd (ccc)')} · {t('landing.tokyo')}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight text-white">
                      {jstNow.toFormat('HH:mm:ss')}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Trust Strip */}
      <section className="-mt-14 relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {trustItems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.title} delay={idx * 0.07} className="h-full">
                <motion.div
                  whileHover={{ y: -4 }}
                  className="group relative h-full overflow-hidden rounded-2xl border border-white/80 bg-white/95 p-5 shadow-[0_20px_50px_-24px_rgba(22,94,131,0.3)] backdrop-blur-xl transition-shadow duration-300 hover:shadow-[0_26px_60px_-22px_rgba(22,94,131,0.42)]"
                >
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] kf-hairline-tricolor opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ai-tint)] text-[var(--ai)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                      <Icon className="h-[18px] w-[18px]" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold">{item.title}</div>
                      <div className="mt-1 text-xs leading-relaxed opacity-60">{item.sub}</div>
                    </div>
                  </div>
                </motion.div>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* 3. Features */}
      <section id="services" className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-16 pb-16 sm:pt-20 sm:pb-20 space-y-8 w-full">
        <Reveal className="mx-auto max-w-xl space-y-2.5 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--shu)]/20 bg-[var(--shu)]/[0.06] px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[var(--shu)]">
            <Sparkles className="h-3.5 w-3.5" />
            {t('landing.servicesEyebrow')}
          </span>
          <h2 className="text-2xl sm:text-[2rem] font-black tracking-tight">{t('landing.servicesTitle')}</h2>
          <p className="text-sm leading-relaxed opacity-60">{t('landing.servicesSubtitle')}</p>
        </Reveal>

        <Reveal delay={0.05} className="flex justify-center">
          <div className="inline-flex flex-wrap justify-center gap-1.5 rounded-2xl border border-black/10 bg-white/80 p-1.5 shadow-sm backdrop-blur">
            {services.map((s) => (
              <motion.button
                whileTap={{ scale: 0.97 }}
                key={s.id}
                type="button"
                onClick={() => setActiveService(s.id)}
                className={`relative px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  activeService === s.id ? 'text-white' : 'text-[var(--sumi)]/65 hover:bg-black/5'
                }`}
              >
                {activeService === s.id && (
                  <motion.span
                    layoutId="kf-service-tab"
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#165E83] to-[#1E78A6] shadow-md shadow-[#165E83]/25"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  />
                )}
                <span className="relative z-10">{s.tab}</span>
              </motion.button>
            ))}
          </div>
        </Reveal>

        <AnimatePresence mode="wait">
          <motion.div
            key={currentService.id}
            initial={{ opacity: 0, y: 14, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="grid grid-cols-1 overflow-hidden rounded-[2rem] border border-white/70 bg-white shadow-[0_36px_80px_-32px_rgba(22,94,131,0.32)] lg:grid-cols-12"
          >
            <div className="relative min-h-[260px] overflow-hidden bg-[#07131E] lg:col-span-7 lg:min-h-[430px]">
              <img
                src={currentService.img}
                alt={currentService.title}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.2s] ease-out hover:scale-[1.05]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#07131E]/50 via-transparent to-transparent" />
              <span className="absolute left-5 top-5 rounded-full border border-white/20 bg-black/40 px-3.5 py-1.5 text-[11px] font-bold text-white backdrop-blur">
                {currentService.tab}
              </span>
            </div>

            <div className="relative flex flex-col justify-center space-y-5 p-7 sm:p-10 lg:col-span-5">
              <div className="absolute inset-x-0 top-0 h-1 kf-hairline-tricolor lg:hidden" />
              <h3 className="text-xl sm:text-2xl font-black leading-snug tracking-tight">
                {currentService.title}
              </h3>
              <p className="text-sm leading-relaxed opacity-65">{currentService.desc}</p>
              <ul className="space-y-2.5 text-sm">
                {currentService.points.map((pt, i) => (
                  <motion.li
                    key={pt}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.35, delay: 0.12 + i * 0.07 }}
                    className="flex items-start gap-2.5"
                  >
                    <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[var(--matcha)]/15 text-[var(--matcha)]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </span>
                    <span className="opacity-85">{pt}</span>
                  </motion.li>
                ))}
              </ul>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => handleDemo('MANAGER')}
                  className="group inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#165E83] to-[#1E78A6] text-white text-xs font-extrabold shadow-md shadow-[#165E83]/25 cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[#165E83]/30"
                >
                  {t('auth.tryManager')} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </button>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </section>

      {/* 4. Compliance */}
      <section
        id="compliance-features"
        className="relative overflow-hidden border-y border-black/[0.06] bg-gradient-to-b from-white/90 via-[#FBF9F4]/90 to-white/70 py-16 sm:py-20"
      >
        <div className="pointer-events-none absolute -left-32 top-10 h-72 w-72 rounded-full bg-[#165E83]/10 blur-3xl kf-drift" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-[#D9482B]/10 blur-3xl kf-drift [animation-delay:-8s]" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 space-y-9">
          <Reveal className="mx-auto max-w-xl space-y-2.5 text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--ai)]/20 bg-[var(--ai)]/[0.06] px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[var(--ai)]">
              <Gauge className="h-3.5 w-3.5" />
              {t('landing.compEyebrow')}
            </span>
            <h2 className="text-2xl sm:text-[2rem] font-black tracking-tight">{t('landing.compTitle')}</h2>
            <p className="text-sm leading-relaxed opacity-60">{t('landing.compDesc')}</p>
          </Reveal>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Reveal className="lg:col-span-5">
              <motion.div
                whileHover={{ y: -4 }}
                className="group relative flex h-full flex-col overflow-hidden rounded-[2rem] border border-black/10 bg-[#07131E] shadow-[0_30px_70px_-25px_rgba(22,94,131,0.45)]"
              >
                <div className="relative h-60 overflow-hidden sm:h-72">
                  <img
                    src="/images/washi_izakaya_twilight.png"
                    alt={t('landing.cities')}
                    loading="lazy"
                    decoding="async"
                    className="kf-kenburns h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#07131E] via-[#07131E]/20 to-transparent" />
                </div>
                <div className="relative -mt-12 p-5 sm:p-6">
                  <div className="rounded-2xl border border-white/12 bg-white/[0.07] p-4 backdrop-blur-xl transition-colors duration-300 group-hover:border-white/25 group-hover:bg-white/[0.1]">
                    <div className="flex items-center gap-3">
                      <img
                        src="/images/washi_manager.png"
                        alt={t('landing.compQuoteBy')}
                        loading="lazy"
                        decoding="async"
                        className="h-12 w-12 shrink-0 rounded-full object-cover object-top ring-2 ring-[#4BA3C7] transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="text-xs text-white">
                        <div className="font-bold leading-relaxed">{t('landing.compQuote')}</div>
                        <div className="mt-1 text-white/55">{t('landing.compQuoteBy')}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </Reveal>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              <Reveal delay={0.06}>
                <motion.div
                  whileHover={{ y: -4 }}
                  className="group h-full rounded-2xl border border-black/[0.07] bg-white p-6 shadow-[0_20px_50px_-30px_rgba(22,94,131,0.35)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-extrabold text-[var(--ai)]">
                      <Gauge className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
                      {t('landing.comp36Title')}
                    </span>
                    <span className="rounded-full bg-[var(--yamabuki)]/20 px-2.5 py-1 text-[11px] font-bold text-[#8A5A00]">
                      {t('landing.comp36Warn')}
                    </span>
                  </div>
                  <div className="mt-4 text-4xl font-black tracking-tight text-[var(--sumi)]">
                    92<span className="text-xl font-extrabold text-black/35">%</span>
                  </div>
                  <div className="mt-1 font-mono text-xs opacity-55">41.5h / 45.0h</div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/[0.06]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: '92%' }}
                      transition={{ duration: 1.1, ease: 'easeOut' }}
                      className="h-full rounded-full bg-gradient-to-r from-[var(--yamabuki)] to-[var(--shu)]"
                    />
                  </div>
                </motion.div>
              </Reveal>

              <Reveal delay={0.12}>
                <motion.div
                  whileHover={{ y: -4 }}
                  className="group h-full rounded-2xl border border-black/[0.07] bg-white p-6 shadow-[0_20px_50px_-30px_rgba(22,94,131,0.35)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-extrabold text-[var(--ai)]">
                      <Wallet className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
                      {t('landing.compWallTitle')}
                    </span>
                    <span className="rounded-full bg-[var(--matcha)]/15 px-2.5 py-1 text-[11px] font-bold text-[var(--matcha)]">
                      85%
                    </span>
                  </div>
                  <div className="mt-4 text-4xl font-black tracking-tight text-[var(--sumi)]">¥875,500</div>
                  <div className="mt-1 text-xs opacity-55">{t('landing.compWallSub')}</div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/[0.06]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: '85%' }}
                      transition={{ duration: 1.1, ease: 'easeOut', delay: 0.1 }}
                      className="h-full rounded-full bg-gradient-to-r from-[#8FBF65] to-[var(--matcha)]"
                    />
                  </div>
                </motion.div>
              </Reveal>

              <Reveal delay={0.18} className="sm:col-span-2">
                <motion.div
                  whileHover={{ y: -3 }}
                  className="kf-shine group relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#0B1926] via-[#0F2638] to-[#12354B] p-6 text-white shadow-[0_24px_60px_-25px_rgba(7,19,30,0.65)]"
                >
                  <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#4BA3C7]/20 blur-3xl kf-drift" />
                  <div className="relative flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-extrabold text-[#9AD7EE]">
                      <Fingerprint className="h-4 w-4 transition-transform duration-500 group-hover:rotate-12" />
                      {t('landing.compAuditTitle')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--matcha)] px-2.5 py-1 text-[11px] font-bold text-white">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      {t('landing.shaVerified')}
                    </span>
                  </div>
                  <p className="relative mt-3 max-w-xl text-xs leading-relaxed text-white/65">
                    {t('landing.compAuditDesc')}
                  </p>
                </motion.div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Wage Simulator */}
      <section id="live-simulator" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <Reveal>
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
          className="relative overflow-hidden rounded-[2.2rem] border border-white/70 bg-white shadow-[0_40px_90px_-30px_rgba(22,94,131,0.35)]"
        >
          <div className="h-1.5 kf-hairline-tricolor" />
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="space-y-6 border-b border-black/[0.07] p-6 sm:p-9 lg:col-span-7 lg:border-b-0 lg:border-r">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[var(--shu)]">
                    <TrendingUp className="h-3.5 w-3.5" />
                    {t('landing.simEyebrow')}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight">{t('landing.simTitle')}</h2>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => applyPreset('17:00', '23:30', 45, 1200, false)}
                    className="rounded-xl border border-black/10 bg-[var(--washi)]/70 px-3 py-2 font-bold hover:border-[var(--ai)]/40 hover:bg-white hover:-translate-y-0.5 cursor-pointer transition-all"
                  >
                    {t('landing.presetNight')}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('09:00', '19:30', 60, 1300, false)}
                    className="rounded-xl border border-black/10 bg-[var(--washi)]/70 px-3 py-2 font-bold hover:border-[var(--ai)]/40 hover:bg-white hover:-translate-y-0.5 cursor-pointer transition-all"
                  >
                    {t('landing.presetOT')}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('10:00', '16:30', 0, 1280, false)}
                    className="rounded-xl border border-[var(--kurenai)]/25 bg-[var(--kurenai)]/[0.04] px-3 py-2 font-bold text-[var(--kurenai)] hover:bg-[var(--kurenai)]/10 hover:-translate-y-0.5 cursor-pointer transition-all"
                  >
                    {t('landing.presetBreakErr')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <label className="space-y-1.5">
                  <span className="font-bold opacity-70">{t('landing.simStart')}</span>
                  <input type="time" value={startHm} onChange={(e) => setStartHm(e.target.value)} className={inputCls} />
                </label>
                <label className="space-y-1.5">
                  <span className="font-bold opacity-70">{t('landing.simEnd')}</span>
                  <input type="time" value={endHm} onChange={(e) => setEndHm(e.target.value)} className={inputCls} />
                </label>
                <label className="space-y-1.5">
                  <span className="font-bold opacity-70">{t('landing.simBreak')}</span>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={breakMin}
                    onChange={(e) => setBreakMin(Number(e.target.value))}
                    className={inputCls}
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="font-bold opacity-70">{t('landing.simWage')}</span>
                  <input
                    type="number"
                    min={900}
                    step={10}
                    value={wageYen}
                    onChange={(e) => setWageYen(Number(e.target.value))}
                    className={inputCls}
                  />
                </label>
                <label className="col-span-2 flex cursor-pointer items-center gap-2.5 rounded-xl border border-black/[0.07] bg-[var(--washi)]/60 px-3.5 py-2.5 font-semibold sm:col-span-4">
                  <input
                    type="checkbox"
                    checked={isHoliday}
                    onChange={(e) => setIsHoliday(e.target.checked)}
                    className="h-4 w-4 accent-[var(--ai)]"
                  />
                  <span>{t('landing.simHoliday')}</span>
                </label>
              </div>

              <div className="space-y-2.5">
                <div className="flex h-4 w-full overflow-hidden rounded-full bg-black/[0.06]">
                  <div
                    className="h-full bg-[var(--ai)] transition-all duration-700 ease-out"
                    style={{ width: `${Math.round((regularMin / totalTimeline) * 100)}%` }}
                  />
                  <div
                    className="h-full bg-[var(--shu)] transition-all duration-700 ease-out"
                    style={{ width: `${Math.round((sim.nightMinutes / totalTimeline) * 100)}%` }}
                  />
                  <div
                    className="h-full bg-[var(--yamabuki)] transition-all duration-700 ease-out"
                    style={{ width: `${Math.round((sim.overtimeMinutes / totalTimeline) * 100)}%` }}
                  />
                  <div
                    className="h-full bg-black/25 transition-all duration-700 ease-out"
                    style={{ width: `${Math.round((breakMin / totalTimeline) * 100)}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] opacity-70">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--ai)]" /> {t('landing.simLegendBase', { min: regularMin })}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--shu)]" /> {t('landing.simLegendNight', { min: sim.nightMinutes })}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--yamabuki)]" /> {t('landing.simLegendOT', { min: sim.overtimeMinutes })}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-black/25" /> {t('landing.simLegendBreak', { min: breakMin })}
                  </span>
                </div>
              </div>
            </div>

            <div className="relative flex flex-col justify-between gap-6 overflow-hidden bg-[#07131E] p-6 text-white sm:p-9 lg:col-span-5">
              <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#165E83]/45 blur-3xl kf-drift" />
              <div className="pointer-events-none absolute -left-10 bottom-0 h-40 w-40 rounded-full bg-[#D9482B]/25 blur-3xl kf-drift [animation-delay:-6s]" />

              <div className="relative">
                <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#9AD7EE]">
                  {t('landing.simTotal')}
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-white/55">¥</span>
                  <motion.span
                    key={sim.totalYen}
                    initial={{ opacity: 0.35, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                    className="inline-block font-mono text-4xl sm:text-5xl font-black tabular-nums tracking-tight"
                  >
                    {sim.totalYen.toLocaleString('en-US')}
                  </motion.span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold">
                  <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-white/75">
                    {t('landing.simGrossNet')}: {sim.grossMinutes}m / {sim.netMinutes}m
                  </span>
                  <span className="rounded-full border border-[#FF7A5C]/30 bg-[#FF7A5C]/10 px-2.5 py-1 text-[#FFB4A2]">
                    {t('landing.simNightMin')}: {sim.nightMinutes}m
                  </span>
                </div>
              </div>

              <div className="relative rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-xs font-bold text-white/70">
                    <ShieldCheck className="h-4 w-4 text-[#9AD7EE]" />
                    {t('landing.simBreakGuard')}
                  </span>
                  <motion.span
                    key={sim.breakViolation ? 'warn' : 'ok'}
                    initial={{ scale: 0.9, opacity: 0.5 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
                      sim.breakViolation
                        ? 'border-[#FF5C75]/30 bg-[#C8102E]/25 text-[#FF9AAB]'
                        : 'border-[#8FBF65]/30 bg-[#5E8B3A]/25 text-[#B7E08F]'
                    }`}
                  >
                    {sim.breakViolation
                      ? t('landing.simBreakWarn', { req: sim.requiredBreakMinutes })
                      : t('landing.simBreakOk')}
                  </motion.span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
        </Reveal>
      </section>

      {/* 6. Footer */}
      <footer className="relative mt-auto overflow-hidden bg-[#07131E] text-white">
        <div className="h-1 kf-hairline-tricolor" />
        <div className="kf-drift pointer-events-none absolute -left-20 top-0 h-64 w-64 rounded-full bg-[#165E83]/25 blur-3xl" />
        <div className="kf-drift pointer-events-none absolute -right-16 bottom-0 h-64 w-64 rounded-full bg-[#D9482B]/15 blur-3xl [animation-delay:-9s]" />

        <Reveal className="relative mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-12 sm:px-6 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <KintaiLogo size={34} variant="light" />
            <p className="max-w-xs text-xs leading-relaxed text-white/55">{t('landing.footerDesc')}</p>
          </div>

          <div className="flex flex-wrap content-start gap-x-6 gap-y-2.5 text-xs font-semibold text-white/65 md:col-span-4">
            <button type="button" onClick={() => scrollToSection('services')} className="hover:text-white transition-colors cursor-pointer">
              {t('nav.services')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('compliance-features')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              {t('nav.compliance')}
            </button>
            <button type="button" onClick={() => scrollToSection('live-simulator')} className="hover:text-white transition-colors cursor-pointer">
              {t('nav.calculator')}
            </button>
            <Link to="/about" className="hover:text-white transition-colors">
              {t('nav.about')}
            </Link>
            <Link to="/kiosk/sakura-shibuya" className="hover:text-white transition-colors">
              {t('nav.kiosk')}
            </Link>
          </div>

          <div className="flex flex-wrap content-start gap-x-6 gap-y-2.5 text-xs font-semibold text-white/65 md:col-span-3 md:justify-end">
            <Link to="/login" className="hover:text-white transition-colors">
              {t('auth.signIn')}
            </Link>
            <Link to="/register" className="hover:text-white transition-colors">
              {t('auth.register')}
            </Link>
          </div>
        </Reveal>

        <div className="relative mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-4 text-[11px] text-white/45 sm:px-6">
          <span>© 2026 {t('app.title')}. {t('app.legalNotice')}</span>
          <LanguageSwitcher />
        </div>
      </footer>
    </div>
  );
}
