import { motion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAppSelector } from '../app/store';
import { formatYen } from '../lib/date';
import { apiFetch } from '../lib/http';

interface ManagerMetrics {
  onDutyNow: number;
  totalStaff: number;
  todayShifts: number;
  pendingRequests: number;
  estimatedLaborYen: number;
  totalBudgetYen: number;
  storesCount: number;
}

interface StaffDashboard {
  myShifts: { shifts: { id: string; startAt: string; endAt: string }[]; totalMinutes: number };
  leave: { balance: { remainingDays: number; obligationBadgeRed: boolean } };
  incomeWall: {
    projectedAnnualYen: number;
    activeTargetYen: number;
    percentUsed: number;
    remainingYen: number;
    safeWeeklyHours: number;
    gaugeColor: string;
  };
}

const CHART_SAMPLE_EN = [
  { day: 'Mon', yen: 48500 },
  { day: 'Tue', yen: 52100 },
  { day: 'Wed', yen: 46800 },
  { day: 'Thu', yen: 55400 },
  { day: 'Fri', yen: 68200 },
  { day: 'Sat', yen: 79400 },
  { day: 'Sun', yen: 72000 },
];

const CHART_SAMPLE_JA = [
  { day: '月', yen: 48500 },
  { day: '火', yen: 52100 },
  { day: '水', yen: 46800 },
  { day: '木', yen: 55400 },
  { day: '金', yen: 68200 },
  { day: '土', yen: 79400 },
  { day: '日', yen: 72000 },
];

function HeroPetals() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="kf-petal" style={{ left: '52%', animationDelay: '1s', animationDuration: '13s' }} />
      <span className="kf-petal" style={{ left: '70%', animationDelay: '5s', animationDuration: '15s' }} />
      <span className="kf-petal" style={{ left: '86%', animationDelay: '8s', animationDuration: '12s' }} />
    </div>
  );
}

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const user = useAppSelector((s) => s.auth.user);
  const [mgr, setMgr] = useState<ManagerMetrics | null>(null);
  const [staff, setStaff] = useState<StaffDashboard | null>(null);

  useEffect(() => {
    if (!user) return;
    if (user.role === 'STAFF') {
      apiFetch<{ data: StaffDashboard }>('/dashboard/staff')
        .then((r) => setStaff(r.data))
        .catch(() => {});
    } else if (user.role === 'OWNER') {
      apiFetch<{ data: ManagerMetrics }>('/dashboard/owner')
        .then((r) => setMgr(r.data))
        .catch(() => {});
    } else {
      apiFetch<{ data: ManagerMetrics }>('/dashboard/manager')
        .then((r) => setMgr(r.data))
        .catch(() => {});
    }
  }, [user]);

  const displayName = user
    ? isJa
      ? `${user.nameSei} ${user.nameMei}`
      : user.romaji || `${user.nameSei} ${user.nameMei}`
    : '';

  const roleTag =
    user?.role === 'OWNER'
      ? t('dashboard.ownerTag')
      : user?.role === 'MANAGER'
        ? t('dashboard.managerTag')
        : t('dashboard.staffTag');

  if (user?.role === 'STAFF') {
    const pct = Math.min(100, staff?.incomeWall.percentUsed ?? 0);
    return (
      <div className="space-y-6">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative rounded-[2rem] overflow-hidden p-6 sm:p-8 shadow-[var(--shadow-lg)] flex flex-wrap items-center justify-between gap-5 text-white"
        >
          <img
            src="/images/washi_hero_cafe.png"
            alt=""
            aria-hidden
            className="kf-kenburns absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B2636]/93 via-[#11506F]/80 to-[#165E83]/45" />
          <HeroPetals />

          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 backdrop-blur text-[11px] font-bold">
              <Sparkles className="w-3 h-3 text-[#F2A28F]" />
              {roleTag}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-2 tracking-tight">
              {t('dashboard.welcome', { name: displayName })}
            </h1>
          </div>
          <div className="relative z-10 flex flex-wrap gap-2">
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
              <Link
                to="/app/clock"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-br from-[#F0704F] to-[#D9482B] text-white text-xs font-bold shadow-[0_12px_24px_-10px_rgba(217,72,43,0.8)]"
              >
                <Clock className="w-4 h-4" />
                {t('clock.clockIn')}
              </Link>
            </motion.div>
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
              <Link
                to="/app/requests"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 backdrop-blur border border-white/25 text-white text-xs font-bold hover:bg-white/25 transition-colors"
              >
                <FileCheck2 className="w-4 h-4" />
                {t('dashboard.submitRequest')}
              </Link>
            </motion.div>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={{ y: -4 }}
            className="group kf-card kf-card-lift p-5 space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--sumi-soft)] font-semibold">
              <span>{t('dashboard.scheduledShifts')}</span>
              <span className="kf-icon-tile w-9 h-9 bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white">
                <Calendar className="w-4 h-4" />
              </span>
            </div>
            <div className="text-3xl font-extrabold font-mono tracking-tight">
              {staff?.myShifts.shifts.length ?? 0}
            </div>
            <div className="text-xs text-[var(--sumi-soft)] font-medium">
              {Math.round((staff?.myShifts.totalMinutes ?? 0) / 60)}{t('dashboard.hoursUnit')}
            </div>
            <Link to="/app/my-shifts" className="inline-flex items-center gap-1 pt-1 text-xs font-bold text-[var(--ai)] hover:underline">
              {t('nav.myShifts')}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 }}
            whileHover={{ y: -4 }}
            className="group kf-card kf-card-lift p-5 space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--sumi-soft)] font-semibold">
              <span>{t('compliance.incomeWall')}</span>
              <span className="kf-icon-tile w-9 h-9 bg-gradient-to-br from-[#F0704F] to-[#C23A1F] text-white">
                <Wallet className="w-4 h-4" />
              </span>
            </div>
            <div className="text-3xl font-extrabold font-mono tracking-tight">{pct}%</div>
            <div className="w-full h-2.5 rounded-full bg-[var(--washi-deep)] overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
                className="h-full rounded-full"
                style={{
                  backgroundColor: pct >= 90 ? 'var(--kurenai)' : pct >= 70 ? 'var(--yamabuki)' : 'var(--matcha)',
                }}
              />
            </div>
            <div className="text-xs text-[var(--sumi-soft)] font-medium leading-relaxed">
              {t('dashboard.safeWeekly')}: {staff?.incomeWall.safeWeeklyHours ?? 0}{t('dashboard.perWeek')} · {t('dashboard.remaining')}:{' '}
              {formatYen(staff?.incomeWall.remainingYen ?? 0)}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            whileHover={{ y: -4 }}
            className="group kf-card kf-card-lift p-5 space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--sumi-soft)] font-semibold">
              <span>{t('compliance.paidLeave')}</span>
              <span className="kf-icon-tile w-9 h-9 bg-gradient-to-br from-[#7EAC57] to-[#4A7230] text-white">
                <CheckCircle2 className="w-4 h-4" />
              </span>
            </div>
            <div className="text-3xl font-extrabold font-mono tracking-tight">
              {staff?.leave.balance.remainingDays ?? 0}{' '}
              <span className="text-base font-bold">{t('dashboard.daysRemaining')}</span>
            </div>
            {staff?.leave.balance.obligationBadgeRed && (
              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs bg-[var(--kurenai)] text-white font-semibold">
                {t('dashboard.obligationAlert')}
              </span>
            )}
          </motion.div>
        </div>
      </div>
    );
  }

  const isOwner = user?.role === 'OWNER';

  return (
    <div className="space-y-6">
      {/* Fancy Role-Aware Greeting Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative rounded-[2rem] overflow-hidden p-6 sm:p-8 shadow-[var(--shadow-lg)] flex flex-wrap items-center justify-between gap-5 text-white"
      >
        <img
          src={isOwner ? '/images/washi_team_meeting.png' : '/images/washi_hero_cafe.png'}
          alt=""
          aria-hidden
          className="kf-kenburns absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          className={`absolute inset-0 ${
            isOwner
              ? 'bg-gradient-to-r from-[#081C29]/95 via-[#0F4763]/84 to-[#165E83]/40'
              : 'bg-gradient-to-r from-[#0B2636]/93 via-[#11506F]/80 to-[#165E83]/42'
          }`}
        />
        <HeroPetals />

        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 backdrop-blur text-[11px] font-bold">
            <Sparkles className="w-3 h-3 text-[#F2A28F]" />
            {roleTag}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-2 tracking-tight">
            {t('dashboard.welcome', { name: displayName })}
          </h1>
          {isOwner && <p className="text-xs sm:text-sm text-white/80 mt-1.5 leading-relaxed">{t('dashboard.ownerOverview')}</p>}
        </div>
        <div className="relative z-10 flex flex-wrap gap-2">
          <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
            <Link
              to="/app/schedule"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[#165E83] text-xs font-bold shadow-[0_12px_24px_-12px_rgba(0,0,0,0.5)] hover:bg-[#f2f8fb] transition-colors"
            >
              <Calendar className="w-4 h-4" />
              {t('nav.schedule')}
            </Link>
          </motion.div>
          <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
            <Link
              to="/app/payroll"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-br from-[#F0704F] to-[#D9482B] text-white text-xs font-bold shadow-[0_12px_24px_-10px_rgba(217,72,43,0.8)]"
            >
              <Wallet className="w-4 h-4" />
              {t('nav.payroll')}
            </Link>
          </motion.div>
          {isOwner && (
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
              <Link
                to="/app/audit"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 backdrop-blur border border-white/25 text-white text-xs font-bold hover:bg-white/25 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                {t('nav.audit')}
              </Link>
            </motion.div>
          )}
        </div>
      </motion.div>

      {/* 4 Staggered Animated KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={{ y: -4 }}
          className="group kf-card kf-card-lift p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--sumi-soft)] font-semibold">
            <span>{isOwner ? t('dashboard.activeStores') : t('dashboard.onDuty')}</span>
            <span className="kf-icon-tile w-9 h-9 bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white shrink-0">
              {isOwner ? <Building2 className="w-4 h-4" /> : <Users className="w-4 h-4" />}
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono mt-1.5 tracking-tight">
            {isOwner ? mgr?.storesCount ?? 1 : mgr?.onDutyNow ?? 0}
          </div>
          <div className="flex -space-x-2 mt-3">
            <img src="/images/washi_staff_kenji.png" alt="Kenji" className="w-7 h-7 rounded-full object-cover object-top ring-2 ring-white shadow-sm" />
            <img src="/images/washi_staff_mei.png" alt="Mei" className="w-7 h-7 rounded-full object-cover object-top ring-2 ring-white shadow-sm" />
            <img src="/images/washi_staff_aoi.png" alt="Aoi" className="w-7 h-7 rounded-full object-cover object-top ring-2 ring-white shadow-sm" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          whileHover={{ y: -4 }}
          className="group kf-card kf-card-lift p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--sumi-soft)] font-semibold">
            <span>{isOwner ? t('dashboard.totalBudget') : t('dashboard.laborVsBudget')}</span>
            <span className="kf-icon-tile w-9 h-9 bg-gradient-to-br from-[#E7B33C] to-[#C08A10] text-white shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono mt-1.5 tracking-tight">
            {formatYen(isOwner ? mgr?.totalBudgetYen ?? 0 : mgr?.estimatedLaborYen ?? 0)}
          </div>
          <div className="text-[11px] text-[var(--sumi-soft)] font-medium mt-2 leading-snug">
            {isOwner
              ? `${t('dashboard.laborVsBudget')}: ${formatYen(mgr?.estimatedLaborYen ?? 0)}`
              : `${t('dashboard.budgetLabel')}: ${formatYen(mgr?.totalBudgetYen ?? 0)}`}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          whileHover={{ y: -4 }}
          className="group kf-card kf-card-lift p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--sumi-soft)] font-semibold">
            <span>{t('dashboard.pendingApprovals')}</span>
            <span className="kf-icon-tile w-9 h-9 bg-gradient-to-br from-[#F0704F] to-[#C23A1F] text-white shrink-0">
              <FileCheck2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-[var(--shu)] mt-1.5 tracking-tight">
            {mgr?.pendingRequests ?? 0}
          </div>
          <Link to="/app/requests" className="inline-flex items-center gap-1 text-xs font-bold text-[var(--ai)] hover:underline mt-2">
            {t('dashboard.reviewInbox')}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          whileHover={{ y: -4 }}
          className="group kf-card kf-card-lift p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--sumi-soft)] font-semibold">
            <span>{t('dashboard.activeStaffShifts')}</span>
            <span className="kf-icon-tile w-9 h-9 bg-gradient-to-br from-[#7EAC57] to-[#4A7230] text-white shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono mt-1.5 tracking-tight">
            {mgr?.totalStaff ?? 0} / {mgr?.todayShifts ?? 0}
          </div>
          {isOwner && (
            <div className="text-xs text-[var(--sumi-soft)] font-medium mt-2">
              {t('dashboard.onDuty')}: {mgr?.onDutyNow ?? 0}
            </div>
          )}
        </motion.div>
      </div>

      {/* Chart + Role Visual Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="lg:col-span-8 kf-card p-5 relative overflow-hidden"
        >
          <div aria-hidden className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-[var(--ai)]/10 blur-3xl kf-drift" />
          <div className="relative flex items-center gap-2.5 mb-4">
            <span className="kf-icon-tile w-8 h-8 bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white">
              <Wallet className="w-3.5 h-3.5" />
            </span>
            <h2 className="text-sm font-extrabold tracking-tight">{t('dashboard.weeklyCostChart')}</h2>
          </div>
          <div className="relative h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={isJa ? CHART_SAMPLE_JA : CHART_SAMPLE_EN} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="kfBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2A86AE" />
                    <stop offset="100%" stopColor="#165E83" />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="day" fontSize={12} tickLine={false} axisLine={false} tick={{ fill: '#5c6672' }} />
                <YAxis
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#5c6672' }}
                  tickFormatter={(v) => `¥${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(22,94,131,0.07)' }}
                  contentStyle={{
                    borderRadius: '0.9rem',
                    border: '1px solid rgba(31,38,48,0.12)',
                    boxShadow: '0 12px 30px -12px rgba(15,71,99,0.35)',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                  formatter={(v) => formatYen(Number(v))}
                />
                <Bar dataKey="yen" fill="url(#kfBarGrad)" radius={[8, 8, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          whileHover={{ y: -3 }}
          className="group lg:col-span-4 kf-card overflow-hidden flex flex-col"
        >
          <div className="relative h-44 overflow-hidden">
            <img
              src={isOwner ? '/images/washi_register_tokyo.png' : '/images/washi_manager.png'}
              alt={isOwner ? t('dashboard.ownerTag') : t('dashboard.managerTag')}
              className="w-full h-full object-cover object-center transition-transform duration-[1.1s] ease-out group-hover:scale-[1.07]"
            />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#0B2636]/70 via-transparent to-transparent" />
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-1 kf-hairline-tricolor" />
          </div>
          <div className="p-5 space-y-2.5 flex-1 flex flex-col">
            <div className="text-sm font-extrabold">{t('dashboard.readinessTitle')}</div>
            <p className="text-xs text-[var(--sumi-soft)] leading-relaxed flex-1">{t('dashboard.readinessDesc')}</p>
            <div>
              <Link
                to="/app/compliance"
                className="kf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold group"
              >
                {t('nav.compliance')}
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
