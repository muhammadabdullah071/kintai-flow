import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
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
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { demoLoginThunk, Role, useAppDispatch } from '../app/store';
import { PublicFooter } from '../components/layout/PublicFooter';
import { PublicHeader } from '../components/layout/PublicHeader';
import { Reveal } from '../components/ui/Reveal';
import { apiFetch, getApiBaseUrl } from '../lib/http';
import { formatYen } from '../lib/date';
import { evaluateShiftClient } from '../lib/laborRules';
import { storeImageFor } from '../lib/storeImages';

const SECOND_RING_RADIUS = 20;
const SECOND_RING_CIRCUMFERENCE = 2 * Math.PI * SECOND_RING_RADIUS;

interface DemoHighlights {
  score: number;
  ot36: { employeeNo: string; name: string; romaji: string; otMinutes: number; limitMinutes: number; percent: number } | null;
  incomeWall: {
    employeeNo: string;
    name: string;
    romaji: string;
    projectedAnnualYen: number;
    activeTargetYen: number;
    percentUsed: number;
    remainingYen: number;
    safeWeeklyHours: number;
  } | null;
}

const fadeUpVariant = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: 'easeOut' as const } },
};

export function LandingPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverWarming, setServerWarming] = useState(false);
  const [activeService, setActiveService] = useState('shifts');
  const [jstNow, setJstNow] = useState(() => DateTime.now().setZone('Asia/Tokyo'));

  const [startHm, setStartHm] = useState('17:00');
  const [endHm, setEndHm] = useState('23:30');
  const [breakMin, setBreakMin] = useState(45);
  const [wageYen, setWageYen] = useState(1200);
  const [isHoliday, setIsHoliday] = useState(false);
  const [highlights, setHighlights] = useState<DemoHighlights | null>(null);
  const [highlightsLoaded, setHighlightsLoaded] = useState(false);

  useEffect(() => {
    const target = (location.state as { scrollTo?: string } | null)?.scrollTo;
    if (!target) return;
    let frame = 0;
    const timer = window.setTimeout(() => {
      frame = window.requestAnimationFrame(() => {
        document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }, 120);
    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
    };
  }, [location.state]);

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

  useEffect(() => {
    let alive = true;
    apiFetch<{ data: DemoHighlights | null }>('/public/demo-highlights', { skipAuthRefresh: true })
      .then((r) => {
        if (!alive) return;
        setHighlights(r.data ?? null);
        setHighlightsLoaded(true);
      })
      .catch(() => {
        if (alive) {
          setHighlights(null);
          setHighlightsLoaded(true);
        }
      });
    return () => {
      alive = false;
    };
  }, []);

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

  const workflowSteps = [
    {
      icon: Users,
      title: t('landing.step1Title'),
      sub: t('landing.step1Sub'),
      tone: 'from-[#0F4763] via-[#165E83] to-[#2B93C4]',
      glow: '#2B93C4',
    },
    {
      icon: Clock,
      title: t('landing.step2Title'),
      sub: t('landing.step2Sub'),
      tone: 'from-[#B93A1E] via-[#D9482B] to-[#FF8A6E]',
      glow: '#D9482B',
    },
    {
      icon: FileSpreadsheet,
      title: t('landing.step3Title'),
      sub: t('landing.step3Sub'),
      tone: 'from-[#3F6326] via-[#5E8B3A] to-[#8FBF65]',
      glow: '#5E8B3A',
    },
  ];

  const heroHighlights = [
    { label: t('landing.heroStat1Label'), color: 'bg-[var(--ai)]/15 text-[var(--ai)]' },
    { label: t('landing.heroStat2Label'), color: 'bg-[var(--matcha)]/15 text-[var(--matcha)]' },
    { label: t('landing.heroStat3Label'), color: 'bg-[var(--shu)]/15 text-[var(--shu)]' },
  ];

  const inputCls =
    'w-full rounded-xl border border-[var(--line-strong)] bg-[var(--washi)]/80 px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-[var(--ai)] focus:ring-2 focus:ring-[var(--ai)]/20';

  return (
    <div className="min-h-screen bg-[var(--washi)] text-[var(--sumi)] flex flex-col relative overflow-x-clip">
      <PublicHeader />

      {/* 1. Hero */}
      <section className="relative isolate overflow-hidden bg-gradient-to-b from-[var(--hero-from)] via-[var(--hero-via)] to-[var(--washi)] text-[var(--sumi)] pt-28 pb-28 lg:pt-36 lg:pb-32 rounded-b-[2rem] sm:rounded-b-[3rem]">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(22,94,131,0.16),transparent_55%),radial-gradient(ellipse_at_85%_15%,rgba(217,72,43,0.1),transparent_45%)]" />
          <div className="kf-drift absolute -left-24 top-10 h-80 w-80 rounded-full bg-[#2B93C4]/15 blur-3xl" />
          <div className="kf-drift absolute right-[-6rem] top-32 h-96 w-96 rounded-full bg-[#F2A28F]/25 blur-3xl [animation-delay:-7s]" />
          <div className="kf-aurora absolute left-1/3 bottom-[-6rem] h-72 w-72 rounded-full bg-[#E0A100]/15 blur-3xl" />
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
            <motion.div variants={fadeUpVariant} className="inline-flex items-center gap-2 rounded-full border border-[var(--ai)]/20 bg-[var(--surface)]/75 px-4 py-1.5 text-[11px] font-bold text-[var(--ai)] shadow-sm backdrop-blur-md">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--shu)]" />
              <span>{t('landing.badge')}</span>
            </motion.div>

            <motion.h1
              variants={fadeUpVariant}
              lang={isJa ? 'ja' : 'en'}
              className={`font-black tracking-[-0.03em] leading-[1.12] [word-break:auto-phrase] ${
                isJa ? 'text-[2rem] sm:text-[2.6rem] lg:text-[3.1rem]' : 'text-4xl sm:text-5xl lg:text-[3.7rem]'
              }`}
            >
              <span className="kf-gradient-pan bg-gradient-to-br from-[var(--headline-from)] via-[var(--headline-via)] to-[var(--headline-to)] bg-clip-text text-transparent">
                {t('landing.headline')}
              </span>
            </motion.h1>

            <motion.p variants={fadeUpVariant} className="max-w-lg text-sm sm:text-base leading-relaxed text-[var(--sumi)]/70">
              {t('landing.subheadline')}
            </motion.p>

            <motion.div variants={fadeUpVariant} className="flex flex-wrap gap-3 pt-1">
              <motion.button
                whileHover={{ scale: 1.03, y: -2 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => handleDemo('MANAGER')}
                className="kf-shine px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#165E83] via-[#1E78A6] to-[#2B93C4] text-white font-extrabold text-sm shadow-[0_16px_40px_-12px_rgba(43,147,196,0.6)] ring-1 ring-white/20 cursor-pointer"
              >
                {t('auth.tryManager')} →
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.03, y: -2 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => handleDemo('STAFF')}
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#D9482B] via-[#E85A3C] to-[#FF7A5C] text-white font-extrabold text-sm shadow-[0_16px_40px_-12px_rgba(217,72,43,0.55)] ring-1 ring-white/20 cursor-pointer"
              >
                {t('auth.tryStaff')}
              </motion.button>
              <motion.div variants={fadeUpVariant}>
                <Link
                  to="/kiosk/sakura-shibuya"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-[var(--ai)]/20 bg-[var(--surface)]/80 backdrop-blur-md text-[var(--ai)] font-bold text-sm hover:bg-[var(--surface)] hover:border-[var(--ai)]/40 transition-colors shadow-sm"
                >
                  {t('nav.kiosk')}
                </Link>
              </motion.div>
            </motion.div>

            <motion.ul variants={fadeUpVariant} className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs font-semibold text-[var(--sumi)]/70">
              {heroHighlights.map((item) => (
                <li key={item.label} className="inline-flex items-center gap-1.5">
                  <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ${item.color}`}>
                    <Check className="h-2.5 w-2.5" strokeWidth={3.2} />
                  </span>
                  <span>{item.label}</span>
                </li>
              ))}
            </motion.ul>

            {serverWarming && (
              <div className="text-xs font-medium text-[var(--ai)]">{t('landing.wakingServer')}</div>
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12, ease: 'easeOut' }}
            className="relative mx-auto w-full max-w-xl lg:max-w-none lg:col-span-6"
          >
            <div className="kf-glow absolute -inset-5 rounded-[2.6rem] bg-gradient-to-br from-[#2B93C4]/25 via-[#D9482B]/15 to-transparent blur-2xl" />
            <div className="kf-animated-border relative rounded-[2rem] p-[1.5px] shadow-[0_40px_90px_-30px_rgba(22,94,131,0.45)]">
              <div className="rounded-[calc(2rem-1.5px)] bg-[var(--surface)] p-2">
                <div className="relative overflow-hidden rounded-[1.55rem]">
                  <img
                    src="/images/washi_hero_cafe.png"
                    alt={t('landing.heroImageAlt')}
                    className="kf-kenburns h-[340px] w-full object-cover object-[50%_36%] sm:h-[420px] lg:h-[460px]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B26]/80 via-[#0B1B26]/10 to-transparent" />

                  <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#0B1B26]/65 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm backdrop-blur">
                    <CalendarDays className="h-3.5 w-3.5 text-[#8FBF65]" />
                    {jstNow.setLocale(isJa ? 'ja' : 'en').toFormat('yyyy/MM/dd (ccc)')}
                  </span>

                  <span className="kf-float absolute right-4 top-4 rounded-full border border-white/20 bg-[#2E6F40]/90 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm backdrop-blur">
                    ✓ 36協定 · Art. 34
                  </span>

                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#0B1B26]/80 px-3 py-2.5 backdrop-blur-xl sm:gap-3 sm:px-4 sm:py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#165E83] to-[#4BA3C7] text-white shadow-lg sm:h-10 sm:w-10">
                        <Clock className="h-4 w-4" />
                        <svg aria-hidden viewBox="0 0 44 44" className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)] -rotate-90">
                          <circle cx="22" cy="22" r={SECOND_RING_RADIUS} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
                          <circle
                            cx="22"
                            cy="22"
                            r={SECOND_RING_RADIUS}
                            fill="none"
                            stroke="#8FBF65"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeDasharray={SECOND_RING_CIRCUMFERENCE}
                            strokeDashoffset={SECOND_RING_CIRCUMFERENCE * (1 - jstNow.second / 60)}
                          />
                        </svg>
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#B7E08F]">
                          <span className="kf-pulse-ring h-1.5 w-1.5 shrink-0 rounded-full bg-[#8FBF65]" />
                          <span className="truncate">{t('landing.liveBadge')}</span>
                        </div>
                        <div className="truncate text-[11px] font-medium text-white/70">
                          {t('landing.tokyo')} · {t('landing.jstLiveLabel')}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 rounded-xl bg-white/10 px-3 py-1.5 ring-1 ring-white/15">
                      <span className="hidden font-mono text-[10px] font-bold tracking-widest text-white/65 sm:inline">JST</span>
                      <span className="font-mono text-xl font-extrabold tabular-nums leading-none tracking-tight text-white sm:text-2xl">
                        {jstNow.toFormat('HH:mm:ss')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Workflow Ribbon */}
      <section className="-mt-14 relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6">
        <Reveal>
          <div className="relative overflow-hidden rounded-[1.75rem] border border-[var(--line)] bg-[var(--surface)]/95 shadow-[0_30px_70px_-30px_rgba(22,94,131,0.42)] backdrop-blur-xl">
            <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] kf-tricolor-bar" />
            <div className="grid grid-cols-1 divide-y divide-[var(--line)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {workflowSteps.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <div key={step.title} className="group relative flex items-center gap-4 px-5 py-5 sm:px-6 sm:py-6">
                    <span
                      aria-hidden
                      className="pointer-events-none absolute -bottom-10 -right-6 h-28 w-28 rounded-full opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-25"
                      style={{ background: step.glow }}
                    />
                    <span className="relative shrink-0">
                      <span
                        className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br ${step.tone} text-white shadow-[0_14px_28px_-14px_rgba(15,71,99,0.65)] ring-1 ring-white/25 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-105`}
                      >
                        <Icon className="h-5 w-5" strokeWidth={2.1} />
                      </span>
                      <span
                        className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-[var(--surface)] text-[10px] font-black leading-none shadow-sm ring-1 ring-[var(--line-strong)]"
                        style={{ color: step.glow }}
                      >
                        {idx + 1}
                      </span>
                    </span>
                    <div className="relative min-w-0">
                      <div className="text-sm font-extrabold leading-snug">{step.title}</div>
                      <div className="mt-1 text-xs leading-relaxed opacity-65">{step.sub}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>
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
          <div className="inline-flex flex-wrap justify-center gap-1.5 rounded-2xl border border-[var(--line)] bg-[var(--surface)]/80 p-1.5 shadow-sm backdrop-blur">
            {services.map((s) => (
              <motion.button
                whileTap={{ scale: 0.97 }}
                key={s.id}
                type="button"
                onClick={() => setActiveService(s.id)}
                className={`relative px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  activeService === s.id ? 'text-white' : 'text-[var(--sumi)]/65 hover:bg-[var(--line)]'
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
            className="grid grid-cols-1 overflow-hidden rounded-[2rem] border border-[var(--line)] bg-[var(--surface)] shadow-[0_36px_80px_-32px_rgba(22,94,131,0.32)] lg:grid-cols-12"
          >
            <div className="relative min-h-[260px] overflow-hidden bg-[var(--washi-deep)] lg:col-span-7 lg:min-h-[430px]">
              <img
                src={currentService.img}
                alt={currentService.title}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.2s] ease-out hover:scale-[1.05]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#0B1B26]/30 via-transparent to-transparent" />
              <span className="absolute left-5 top-5 rounded-full border border-[var(--line)] bg-[var(--surface)]/85 px-3.5 py-1.5 text-[11px] font-bold text-[var(--ai)] shadow-sm backdrop-blur">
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
        className="relative overflow-hidden border-y border-[var(--line)] bg-gradient-to-b from-[var(--band-from)] via-[var(--band-via)] to-[var(--band-to)] py-16 sm:py-20"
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
                className="group relative h-full min-h-[300px] overflow-hidden rounded-[2rem] border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-[0_30px_70px_-28px_rgba(22,94,131,0.4)]"
              >
                <div className="relative h-full min-h-[290px] overflow-hidden rounded-[1.6rem]">
                  <img
                    src={storeImageFor('sakura-daikanyama')}
                    alt={isJa ? 'カフェさくら 代官山店' : 'Cafe Sakura Daikanyama'}
                    loading="lazy"
                    decoding="async"
                    className="kf-kenburns absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1B26]/30 via-transparent to-transparent" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 kf-hairline-tricolor" />
                </div>
              </motion.div>
            </Reveal>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              <Reveal delay={0.06}>
                <motion.div
                  whileHover={{ y: -4 }}
                  className="group h-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[0_20px_50px_-30px_rgba(22,94,131,0.35)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-extrabold text-[var(--ai)]">
                      <Gauge className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
                      {t('landing.comp36Title')}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        highlights?.ot36 && highlights.ot36.percent >= 90
                          ? 'bg-[var(--kurenai-tint)] text-[var(--kurenai)]'
                          : 'bg-[var(--yamabuki)]/20 text-[var(--warn-text)]'
                      }`}
                    >
                      {highlights?.ot36
                        ? `${highlights.ot36.percent}% · ${t('landing.comp36Badge')}`
                        : highlightsLoaded
                          ? t('landing.compNoData')
                          : t('common.loading')}
                    </span>
                  </div>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="text-4xl font-black tracking-tight text-[var(--sumi)]">
                      {highlights?.ot36 ? highlights.ot36.percent : '—'}
                      <span className="text-xl font-extrabold text-[var(--sumi)]/35">%</span>
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-xs opacity-55">
                    {highlights?.ot36
                      ? `${(highlights.ot36.otMinutes / 60).toFixed(1)}h / ${(highlights.ot36.limitMinutes / 60).toFixed(1)}h`
                      : highlightsLoaded
                        ? '—'
                        : t('common.loading')}
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--line)]">
                    <motion.div
                      key={highlights?.ot36?.percent ?? 'empty'}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, highlights?.ot36?.percent ?? 0)}%` }}
                      transition={{ duration: 1.1, ease: 'easeOut' }}
                      className="h-full rounded-full bg-gradient-to-r from-[var(--yamabuki)] to-[var(--shu)]"
                    />
                  </div>
                  {highlights?.ot36 && (
                    <div className="mt-2.5 text-[11px] font-semibold text-[var(--sumi-soft)]">
                      {t('landing.compLiveNote', {
                        no: highlights.ot36.employeeNo,
                        name: isJa ? highlights.ot36.name : highlights.ot36.romaji || highlights.ot36.name,
                      })}
                    </div>
                  )}
                </motion.div>
              </Reveal>

              <Reveal delay={0.12}>
                <motion.div
                  whileHover={{ y: -4 }}
                  className="group h-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[0_20px_50px_-30px_rgba(22,94,131,0.35)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-extrabold text-[var(--ai)]">
                      <Wallet className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
                      {t('landing.compWallTitle')}
                    </span>
                    <span className="rounded-full bg-[var(--matcha)]/15 px-2.5 py-1 text-[11px] font-bold text-[var(--matcha)]">
                      {highlights?.incomeWall ? `${highlights.incomeWall.percentUsed}%` : '—'}
                    </span>
                  </div>
                  <div className="mt-4 text-4xl font-black tracking-tight text-[var(--sumi)]">
                    {highlights?.incomeWall ? formatYen(highlights.incomeWall.projectedAnnualYen) : '—'}
                  </div>
                  <div className="mt-1 text-xs opacity-55">
                    {highlights?.incomeWall
                      ? t('landing.compWallSubLive', {
                          projected: formatYen(highlights.incomeWall.projectedAnnualYen),
                          target: formatYen(highlights.incomeWall.activeTargetYen),
                          percent: highlights.incomeWall.percentUsed,
                        })
                      : highlightsLoaded
                        ? t('landing.compNoData')
                        : t('common.loading')}
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--line)]">
                    <motion.div
                      key={highlights?.incomeWall?.percentUsed ?? 'empty'}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, highlights?.incomeWall?.percentUsed ?? 0)}%` }}
                      transition={{ duration: 1.1, ease: 'easeOut', delay: 0.1 }}
                      className="h-full rounded-full bg-gradient-to-r from-[#8FBF65] to-[var(--matcha)]"
                    />
                  </div>
                  {highlights?.incomeWall && (
                    <div className="mt-2.5 text-[11px] font-semibold text-[var(--sumi-soft)]">
                      {t('landing.compLiveNote', {
                        no: highlights.incomeWall.employeeNo,
                        name: isJa ? highlights.incomeWall.name : highlights.incomeWall.romaji || highlights.incomeWall.name,
                      })}
                    </div>
                  )}
                </motion.div>
              </Reveal>

              <Reveal delay={0.18} className="sm:col-span-2">
                <motion.div
                  whileHover={{ y: -3 }}
                  className="kf-shine group relative overflow-hidden rounded-2xl border border-[var(--ai)]/15 bg-gradient-to-br from-[var(--ai-tint)] via-[var(--surface)] to-[var(--washi)] p-6 text-[var(--sumi)] shadow-[0_24px_60px_-30px_rgba(22,94,131,0.4)]"
                >
                  <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[var(--ai)]/10 blur-3xl kf-drift" />
                  <div className="relative flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-extrabold text-[var(--ai)]">
                      <Fingerprint className="h-4 w-4 transition-transform duration-500 group-hover:rotate-12" />
                      {t('landing.compAuditTitle')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--matcha)] px-2.5 py-1 text-[11px] font-bold text-white">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      {t('landing.shaVerified')}
                    </span>
                  </div>
                  <p className="relative mt-3 max-w-xl text-xs leading-relaxed text-[var(--sumi)]/65">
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
          className="relative overflow-hidden rounded-[2.2rem] border border-[var(--line)] bg-[var(--surface)] shadow-[0_40px_90px_-30px_rgba(22,94,131,0.35)]"
        >
          <div className="h-1.5 kf-hairline-tricolor" />
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="space-y-6 border-b border-[var(--line)] p-6 sm:p-9 lg:col-span-7 lg:border-b-0 lg:border-r">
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
                    className="rounded-xl border border-[var(--line)] bg-[var(--washi)]/70 px-3 py-2 font-bold hover:border-[var(--ai)]/40 hover:bg-[var(--surface)] hover:-translate-y-0.5 cursor-pointer transition-all"
                  >
                    {t('landing.presetNight')}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('09:00', '19:30', 60, 1300, false)}
                    className="rounded-xl border border-[var(--line)] bg-[var(--washi)]/70 px-3 py-2 font-bold hover:border-[var(--ai)]/40 hover:bg-[var(--surface)] hover:-translate-y-0.5 cursor-pointer transition-all"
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
                <label className="col-span-2 flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--washi)]/60 px-3.5 py-2.5 font-semibold sm:col-span-4">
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
                <div className="flex h-4 w-full overflow-hidden rounded-full bg-[var(--line)]">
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
                    className="h-full bg-[var(--sumi)]/25 transition-all duration-700 ease-out"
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
                    <span className="h-2 w-2 rounded-full bg-[var(--sumi)]/25" /> {t('landing.simLegendBreak', { min: breakMin })}
                  </span>
                </div>
              </div>
            </div>

            <div className="relative flex flex-col justify-between gap-6 overflow-hidden bg-gradient-to-br from-[var(--sim-from)] via-[var(--surface)] to-[var(--sim-to)] p-6 text-[var(--sumi)] sm:p-9 lg:col-span-5">
              <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[var(--ai)]/10 blur-3xl kf-drift" />
              <div className="pointer-events-none absolute -left-10 bottom-0 h-40 w-40 rounded-full bg-[var(--shu)]/10 blur-3xl kf-drift [animation-delay:-6s]" />

              <div className="relative">
                <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[var(--ai)]">
                  {t('landing.simTotal')}
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-[var(--ai)]/60">¥</span>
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
                  <span className="rounded-full border border-[var(--ai)]/15 bg-[var(--surface)]/80 px-2.5 py-1 text-[var(--sumi)]/75">
                    {t('landing.simGrossNet')}: {sim.grossMinutes}m / {sim.netMinutes}m
                  </span>
                  <span className="rounded-full border border-[var(--shu)]/25 bg-[var(--shu)]/10 px-2.5 py-1 text-[var(--shu)]">
                    {t('landing.simNightMin')}: {sim.nightMinutes}m
                  </span>
                </div>
              </div>

              <div className="relative rounded-2xl border border-[var(--ai)]/12 bg-[var(--surface)]/80 p-4 shadow-sm backdrop-blur">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-xs font-bold text-[var(--sumi)]/75">
                    <ShieldCheck className="h-4 w-4 text-[var(--ai)]" />
                    {t('landing.simBreakGuard')}
                  </span>
                  <motion.span
                    key={sim.breakViolation ? 'warn' : 'ok'}
                    initial={{ scale: 0.9, opacity: 0.5 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
                      sim.breakViolation
                        ? 'border-[var(--kurenai)]/25 bg-[var(--kurenai)]/10 text-[var(--kurenai)]'
                        : 'border-[var(--matcha)]/25 bg-[var(--matcha)]/10 text-[var(--matcha)]'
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
      <PublicFooter />
    </div>
  );
}
