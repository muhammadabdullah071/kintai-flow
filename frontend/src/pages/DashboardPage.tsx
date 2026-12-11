import { motion } from 'framer-motion';
import { Building2, Calendar, CheckCircle2, Clock, FileCheck2, ShieldCheck, Users, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
          className="rounded-2xl bg-gradient-to-r from-[#165E83] to-[#247BA0] text-white p-6 shadow-lg flex flex-wrap items-center justify-between gap-4"
        >
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-bold">{roleTag}</span>
            <h1 className="text-2xl font-extrabold mt-1">{t('dashboard.welcome', { name: displayName })}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}>
              <Link to="/app/clock" className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D9482B] text-white text-xs font-bold shadow">
                <Clock className="w-4 h-4" />
                {t('clock.clockIn')}
              </Link>
            </motion.div>
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}>
              <Link to="/app/requests" className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-white text-xs font-bold">
                <FileCheck2 className="w-4 h-4" />
                {t('dashboard.submitRequest')}
              </Link>
            </motion.div>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -3 }} className="rounded-2xl bg-[var(--surface)] border border-black/10 p-5 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-xs opacity-70">
              <span>{t('dashboard.scheduledShifts')}</span>
              <Calendar className="w-4 h-4 text-[var(--ai)]" />
            </div>
            <div className="text-3xl font-extrabold font-mono">{staff?.myShifts.shifts.length ?? 0}</div>
            <div className="text-xs opacity-70">{Math.round((staff?.myShifts.totalMinutes ?? 0) / 60)}h</div>
            <Link to="/app/availability" className="inline-block pt-1 text-xs font-bold text-[var(--ai)] hover:underline">
              {t('dashboard.hopeShifts')} →
            </Link>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} whileHover={{ y: -3 }} className="rounded-2xl bg-[var(--surface)] border border-black/10 p-5 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-xs opacity-70">
              <span>{t('compliance.incomeWall')}</span>
              <Wallet className="w-4 h-4 text-[var(--shu)]" />
            </div>
            <div className="text-3xl font-extrabold font-mono">{pct}%</div>
            <div className="w-full h-2.5 rounded-full bg-black/10 overflow-hidden">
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
            <div className="text-xs opacity-75">
              {t('dashboard.safeWeekly')}: {staff?.incomeWall.safeWeeklyHours ?? 0}h/wk · {t('dashboard.remaining')}:{' '}
              {formatYen(staff?.incomeWall.remainingYen ?? 0)}
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} whileHover={{ y: -3 }} className="rounded-2xl bg-[var(--surface)] border border-black/10 p-5 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-xs opacity-70">
              <span>{t('compliance.paidLeave')}</span>
              <CheckCircle2 className="w-4 h-4 text-[var(--matcha)]" />
            </div>
            <div className="text-3xl font-extrabold font-mono">
              {staff?.leave.balance.remainingDays ?? 0} {t('dashboard.daysRemaining')}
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
        className={`rounded-2xl p-6 shadow-lg flex flex-wrap items-center justify-between gap-4 text-white ${
          isOwner
            ? 'bg-gradient-to-r from-[#0D2333] via-[#165E83] to-[#1E78A6]'
            : 'bg-gradient-to-r from-[#165E83] to-[#247BA0]'
        }`}
      >
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold">
            {roleTag}
          </span>
          <h1 className="text-2xl font-extrabold mt-1">{t('dashboard.welcome', { name: displayName })}</h1>
          {isOwner && <p className="text-xs text-white/80 mt-0.5">{t('dashboard.ownerOverview')}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
            <Link to="/app/schedule" className="inline-block px-4 py-2.5 rounded-xl bg-white text-[#165E83] text-xs font-bold shadow">
              {t('nav.schedule')}
            </Link>
          </motion.div>
          <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
            <Link to="/app/payroll" className="inline-block px-4 py-2.5 rounded-xl bg-[#D9482B] text-white text-xs font-bold shadow">
              {t('nav.payroll')}
            </Link>
          </motion.div>
          {isOwner && (
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
              <Link to="/app/audit" className="inline-block px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-white text-xs font-bold">
                {t('nav.audit')}
              </Link>
            </motion.div>
          )}
        </div>
      </motion.div>

      {/* 4 Staggered Animated KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -3 }} className="rounded-2xl bg-[var(--surface)] border border-black/10 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>{isOwner ? t('dashboard.activeStores') : t('dashboard.onDuty')}</span>
            {isOwner ? <Building2 className="w-4 h-4 text-[var(--ai)]" /> : <Users className="w-4 h-4 text-[var(--matcha)]" />}
          </div>
          <div className="text-2xl font-extrabold font-mono mt-1">
            {isOwner ? mgr?.storesCount ?? 1 : mgr?.onDutyNow ?? 0}
          </div>
          <div className="flex -space-x-2 mt-2">
            <img src="/images/staff_kenji.jpg" alt="Kenji" className="w-7 h-7 rounded-full object-cover object-top ring-2 ring-[var(--matcha)]" />
            <img src="/images/staff_mei.jpg" alt="Mei" className="w-7 h-7 rounded-full object-cover object-top ring-2 ring-[var(--matcha)]" />
            <img src="/images/staff_aoi.jpg" alt="Aoi" className="w-7 h-7 rounded-full object-cover object-top ring-2 ring-[var(--matcha)]" />
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} whileHover={{ y: -3 }} className="rounded-2xl bg-[var(--surface)] border border-black/10 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>{isOwner ? t('dashboard.totalBudget') : t('dashboard.laborVsBudget')}</span>
            <Wallet className="w-4 h-4 text-[var(--ai)]" />
          </div>
          <div className="text-2xl font-extrabold font-mono mt-1">
            {formatYen(isOwner ? mgr?.totalBudgetYen ?? 0 : mgr?.estimatedLaborYen ?? 0)}
          </div>
          <div className="text-xs opacity-70 mt-1">
            {isOwner
              ? `${t('dashboard.laborVsBudget')}: ${formatYen(mgr?.estimatedLaborYen ?? 0)}`
              : `${t('dashboard.budgetLabel')}: ${formatYen(mgr?.totalBudgetYen ?? 0)}`}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} whileHover={{ y: -3 }} className="rounded-2xl bg-[var(--surface)] border border-black/10 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>{t('dashboard.pendingApprovals')}</span>
            <FileCheck2 className="w-4 h-4 text-[var(--shu)]" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-[var(--shu)] mt-1">{mgr?.pendingRequests ?? 0}</div>
          <Link to="/app/requests" className="text-xs font-semibold text-[var(--ai)] hover:underline mt-1 inline-block">
            {t('dashboard.reviewInbox')} →
          </Link>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} whileHover={{ y: -3 }} className="rounded-2xl bg-[var(--surface)] border border-black/10 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>{t('dashboard.activeStaffShifts')}</span>
            <ShieldCheck className="w-4 h-4 text-[var(--ai)]" />
          </div>
          <div className="text-2xl font-extrabold font-mono mt-1">
            {mgr?.totalStaff ?? 0} / {mgr?.todayShifts ?? 0}
          </div>
          {isOwner && (
            <div className="text-xs opacity-70 mt-1">
              {t('dashboard.onDuty')}: {mgr?.onDutyNow ?? 0}
            </div>
          )}
        </motion.div>
      </div>

      {/* Chart + Role Visual Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="lg:col-span-8 rounded-2xl bg-[var(--surface)] border border-black/10 p-5 shadow-sm">
          <h2 className="text-sm font-bold mb-4">{t('dashboard.weeklyCostChart')}</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={isJa ? CHART_SAMPLE_JA : CHART_SAMPLE_EN}>
                <XAxis dataKey="day" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Bar dataKey="yen" fill="#165E83" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} whileHover={{ y: -2 }} className="lg:col-span-4 rounded-2xl bg-[var(--surface)] border border-black/10 overflow-hidden shadow-sm flex flex-col">
          <img
            src={isOwner ? '/images/tokyo_org_onboarding.jpg' : '/images/tokyo_store_manager_portrait_1796879915549.jpg'}
            alt={isOwner ? 'Organization Governance' : 'Store Manager'}
            className="w-full h-44 object-cover object-top"
          />
          <div className="p-4 space-y-2 flex-1">
            <div className="text-sm font-bold">{t('dashboard.readinessTitle')}</div>
            <p className="text-xs opacity-75">{t('dashboard.readinessDesc')}</p>
            <Link to="/app/compliance" className="inline-block px-3.5 py-1.5 rounded-lg bg-[var(--ai)] text-white text-xs font-semibold">
              {t('nav.compliance')} →
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
