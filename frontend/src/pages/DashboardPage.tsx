import { motion } from 'framer-motion';
import { DateTime } from 'luxon';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck2,
  MapPin,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAppSelector } from '../app/store';
import { formatYen } from '../lib/date';
import { apiFetch } from '../lib/http';
import { staffPhotoFor } from '../lib/staffPhotos';
import { storeImageFor } from '../lib/storeImages';

interface OnDutyStaff {
  id: string;
  employeeNo: string;
  nameSei: string;
  nameMei: string;
  romaji: string;
  storeId: string;
  storeNameEn: string;
  storeNameJa: string;
  clockInAt: string;
}

interface PersonBrief {
  id: string;
  employeeNo: string;
  nameSei: string;
  nameMei: string;
  romaji: string;
  email: string;
  employmentType: string;
  status: string;
}

interface StaffBrief extends PersonBrief {
  onDuty: boolean;
}

interface StoreMetric {
  id: string;
  code: string;
  nameEn: string;
  nameJa: string;
  prefecture: string;
  address: string;
  monthlyLaborBudgetYen: number;
  staffCount: number;
  onDutyCount: number;
  todayShiftCount: number;
  laborYen30d: number;
  manager: PersonBrief | null;
  staff: StaffBrief[];
}

interface ManagerMetrics {
  onDutyNow: number;
  onDutyStaff: OnDutyStaff[];
  totalStaff: number;
  totalManagers: number;
  managers: (PersonBrief & { storeIds: string[]; storeNames: string[] })[];
  currentManager: PersonBrief | null;
  todayShifts: number;
  pendingRequests: number;
  estimatedLaborYen: number;
  totalBudgetYen: number;
  storesCount: number;
  stores: StoreMetric[];
  weeklyCost: { date: string; yen: number }[];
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
  const [staffStoreCode, setStaffStoreCode] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!user || user.role !== 'STAFF') return;
    let alive = true;
    apiFetch<{ data: { id: string; code: string }[] }>('/kiosk/stores', { skipAuthRefresh: true })
      .then((r) => {
        if (!alive) return;
        const list = r.data ?? [];
        const target = list.find((s) => user.storeIds.includes(s.id)) ?? list[0];
        if (target) setStaffStoreCode(target.code);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user]);

  const chartData = useMemo(
    () =>
      (mgr?.weeklyCost ?? []).map((point) => ({
        day: DateTime.fromISO(point.date, { zone: 'Asia/Tokyo' })
          .setLocale(isJa ? 'ja' : 'en')
          .toFormat('ccc'),
        date: point.date,
        yen: point.yen,
      })),
    [mgr, isJa],
  );
  const onDutyStaff = mgr?.onDutyStaff ?? [];
  const stores = mgr?.stores ?? [];
  const hasWeeklyCost = chartData.some((point) => point.yen > 0);

  const loadMetrics = useCallback(async () => {
    if (!user) return;
    if (user.role === 'STAFF') {
      try {
        const r = await apiFetch<{ data: StaffDashboard }>('/dashboard/staff');
        setStaff(r.data);
      } catch {
        // keep last snapshot
      }
    } else {
      const endpoint = user.role === 'OWNER' ? '/dashboard/owner' : '/dashboard/manager';
      try {
        const r = await apiFetch<{ data: ManagerMetrics }>(endpoint);
        setMgr(r.data);
      } catch {
        // keep last snapshot
      }
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void loadMetrics();
    if (user.role === 'STAFF') return;
    const timer = setInterval(() => {
      void loadMetrics();
    }, 15000);
    return () => clearInterval(timer);
  }, [user, loadMetrics]);

  const fullName = [user?.nameSei, user?.nameMei].filter(Boolean).join(' ').trim();
  const displayName = user ? (isJa ? fullName : user.romaji?.trim() || fullName) : '';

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
            src={storeImageFor(staffStoreCode)}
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
          src={isOwner ? '/images/washi_team_meeting.png' : storeImageFor(stores[0]?.code, stores[0]?.nameEn)}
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
          {!isOwner && stores.length > 0 && (
            <p className="text-xs sm:text-sm text-white/85 mt-1.5 leading-relaxed">
              {t('dashboard.managerAssigned', {
                store: stores.map((s) => (isJa ? s.nameJa : s.nameEn)).join(' / '),
              })}
              {mgr?.currentManager ? ` · ${mgr.currentManager.employeeNo} · ${mgr.currentManager.email}` : ''}
            </p>
          )}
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
            {isOwner ? mgr?.storesCount ?? 0 : mgr?.onDutyNow ?? 0}
          </div>
          <div className="flex -space-x-2 mt-3 min-h-7">
            {isOwner ? (
              stores.length === 0 ? (
                <span className="text-[11px] font-semibold text-[var(--sumi-soft)]">—</span>
              ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {stores.map((store) => (
                <span
                  key={store.id}
                  title={`${store.manager ? store.manager.romaji : ''} ${store.code} · ${store.address}`}
                  className="kf-fade-in inline-flex items-center gap-1 rounded-full border border-[var(--ai)]/15 bg-[var(--ai-tint)]/70 px-2 py-0.5 text-[10px] font-bold text-[var(--ai)]"
                >
                  <Store className="w-3 h-3" />
                  {isJa ? store.nameJa : store.nameEn}
                </span>
              ))}
              {stores.length > 0 && mgr && (
                <span className="kf-fade-in inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--washi)]/70 px-2 py-0.5 text-[10px] font-bold text-[var(--sumi-soft)]">
                  {t('dashboard.totalManagers')}: {mgr.totalManagers}
                </span>
              )}
            </div>
              )
            ) : onDutyStaff.length === 0 ? (
              <span className="text-[11px] font-semibold text-[var(--sumi-soft)]">{t('dashboard.noOneOnDuty')}</span>
            ) : (
              onDutyStaff.map((member, idx) => {
                const label = isJa
                  ? `${member.nameSei} ${member.nameMei}`
                  : member.romaji || `${member.nameSei} ${member.nameMei}`;
                const initials = isJa
                  ? member.nameSei.slice(0, 1)
                  : `${member.nameSei.slice(0, 1)}${member.nameMei.slice(0, 1)}`;
                const tones = [
                  'from-[#2A86AE] to-[#165E83]',
                  'from-[#F0704F] to-[#C23A1F]',
                  'from-[#7EAC57] to-[#4A7230]',
                  'from-[#E7B33C] to-[#C08A10]',
                ];
                const storeLabel = isJa ? member.storeNameJa : member.storeNameEn;
                return (
                  <span
                    key={member.id}
                    title={`${member.employeeNo} · ${label} · ${storeLabel}`}
                    className={`kf-fade-in w-7 h-7 rounded-full grid place-items-center text-[10px] font-extrabold text-white ring-2 ring-white shadow-sm bg-gradient-to-br ${tones[idx % tones.length]} transition-transform duration-200 hover:-translate-y-0.5 hover:scale-110`}
                    style={{ animationDelay: `${idx * 90}ms` }}
                  >
                    {initials}
                  </span>
                );
              })
            )}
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
            {mgr === null ? (
              <div aria-hidden className="h-full rounded-2xl kf-skeleton" />
            ) : !hasWeeklyCost ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-center rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--washi)]/50 kf-fade-in">
                <span className="kf-icon-tile w-10 h-10 bg-[var(--ai-tint)] text-[var(--ai)]">
                  <Wallet className="w-4 h-4" />
                </span>
                <p className="text-xs font-semibold text-[var(--sumi-soft)] max-w-[280px] leading-relaxed">
                  {t('dashboard.noWeeklyData')}
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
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
                    formatter={(v) => [formatYen(Number(v)), t('dashboard.weeklyCostChart')]}
                  />
                  <Bar
                    dataKey="yen"
                    fill="url(#kfBarGrad)"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={42}
                    animationDuration={900}
                    animationEasing="ease-out"
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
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
              src={isOwner ? storeImageFor('sakura-shinjuku') : storeImageFor(stores[0]?.code, stores[0]?.nameEn)}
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

      {/* Real Stores Overview */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="space-y-3"
      >
        <div className="flex items-center gap-2.5">
          <span className="kf-icon-tile w-8 h-8 bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white">
            <Store className="w-3.5 h-3.5" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold tracking-tight">{t('dashboard.storesTitle')}</h2>
            <p className="text-[11px] text-[var(--sumi-soft)] font-medium">{t('dashboard.storesSub')}</p>
          </div>
        </div>
        {mgr === null ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} aria-hidden className="h-44 rounded-2xl kf-skeleton" />
            ))}
          </div>
        ) : stores.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--washi)]/50 p-6 text-center text-xs font-semibold text-[var(--sumi-soft)]">
            {t('dashboard.noStores')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {stores.map((store, idx) => {
              const budget = Math.max(0, store.monthlyLaborBudgetYen);
              const pct = budget > 0 ? Math.min(100, Math.round((store.laborYen30d / budget) * 100)) : 0;
              const barTone = pct >= 95 ? 'from-[var(--shu)] to-[var(--kurenai)]' : pct >= 75 ? 'from-[var(--yamabuki)] to-[var(--shu)]' : 'from-[#8FBF65] to-[var(--matcha)]';
              return (
                <motion.div
                  key={store.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.32 + idx * 0.06 }}
                  whileHover={{ y: -4 }}
                  className="group kf-card p-5 space-y-3 relative overflow-hidden"
                >
                  <span className="pointer-events-none absolute inset-x-0 top-0 h-[3px] kf-hairline-tricolor opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                  <div className="-mx-5 -mt-5 relative h-24 overflow-hidden">
                    <img
                      src={storeImageFor(store.code, `${store.nameEn} ${store.nameJa}`)}
                      alt={isJa ? store.nameJa : store.nameEn}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                    />
                    <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[var(--surface)]/85 px-2 py-0.5 text-[10px] font-bold text-[var(--ai)] backdrop-blur">
                      <Store className="w-3 h-3" />
                      {isJa ? store.nameJa : store.nameEn}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold leading-snug">{isJa ? store.nameJa : store.nameEn}</div>
                      <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--sumi-soft)]">
                        <MapPin className="w-3 h-3 text-[var(--shu)] shrink-0" />
                        <span className="truncate">{store.prefecture} · {store.address}</span>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-[var(--ai)] rounded-full border border-[var(--ai)]/15 bg-[var(--ai-tint)]/70 px-2 py-0.5 shrink-0">
                      {store.code}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--washi)]/60 px-2 py-2">
                      <div className="font-mono text-lg font-extrabold leading-none">{store.staffCount}</div>
                      <div className="mt-1 text-[10px] font-semibold text-[var(--sumi-soft)] leading-tight">{t('dashboard.storeStaff')}</div>
                    </div>
                    <div className={`rounded-xl border px-2 py-2 ${store.onDutyCount > 0 ? 'border-[var(--matcha)]/30 bg-[var(--matcha)]/10' : 'border-[var(--line)] bg-[var(--washi)]/60'}`}>
                      <div className={`font-mono text-lg font-extrabold leading-none inline-flex items-center gap-1 ${store.onDutyCount > 0 ? 'text-[var(--matcha)]' : ''}`}>
                        {store.onDutyCount > 0 && <span className="kf-pulse-ring h-1.5 w-1.5 rounded-full bg-[var(--matcha)]" />}
                        {store.onDutyCount}
                      </div>
                      <div className="mt-1 text-[10px] font-semibold text-[var(--sumi-soft)] leading-tight">{t('dashboard.storeOnDuty')}</div>
                    </div>
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--washi)]/60 px-2 py-2">
                      <div className="font-mono text-lg font-extrabold leading-none">{store.todayShiftCount}</div>
                      <div className="mt-1 text-[10px] font-semibold text-[var(--sumi-soft)] leading-tight">{t('dashboard.storeTodayShifts')}</div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-[var(--sumi-soft)]">{t('dashboard.storeLabor30d')}</span>
                      <span className="font-mono">{formatYen(store.laborYen30d)} / {formatYen(budget)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--washi-deep)]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.8, ease: 'easeOut', delay: 0.1 + idx * 0.05 }}
                        className={`h-full rounded-full bg-gradient-to-r ${barTone}`}
                      />
                    </div>
                    <div className="text-[10px] font-semibold text-[var(--sumi-soft)]">
                      {t('dashboard.storeBudget')}: {pct}%
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-3 border-t border-[var(--line)]">
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[var(--sumi-soft)]">
                      {t('dashboard.storeManager')}
                    </div>
                    {store.manager ? (
                      <div className="rounded-xl border border-[var(--ai)]/15 bg-[var(--ai-tint)]/60 px-3 py-2">
                        <div className="text-xs font-extrabold truncate">
                          {isJa ? `${store.manager.nameSei} ${store.manager.nameMei}` : store.manager.romaji || `${store.manager.nameSei} ${store.manager.nameMei}`}
                        </div>
                        <div className="text-[10px] font-mono font-semibold text-[var(--sumi-soft)] truncate">
                          {store.manager.employeeNo} · {store.manager.email}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] font-semibold text-[var(--sumi-soft)]">—</div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[var(--sumi-soft)]">
                        {t('dashboard.storeStaffRoster')}
                      </div>
                      <span className="font-mono text-[10px] font-bold text-[var(--sumi-soft)]">{store.staff.length}</span>
                    </div>
                    {store.staff.length === 0 ? (
                      <div className="text-[11px] font-semibold text-[var(--sumi-soft)]">—</div>
                    ) : (
                      <ul className="space-y-1">
                        {store.staff.map((member) => (
                          <li
                            key={member.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--washi)]/60 px-2.5 py-1.5"
                          >
                            <img
                              src={staffPhotoFor(member.employeeNo)}
                              alt=""
                              loading="lazy"
                              className="h-7 w-7 shrink-0 rounded-full object-cover object-top ring-1 ring-[var(--line)]"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-bold truncate">
                                {isJa ? `${member.nameSei} ${member.nameMei}` : member.romaji || `${member.nameSei} ${member.nameMei}`}
                              </div>
                              <div className="text-[10px] font-mono font-semibold text-[var(--sumi-soft)] truncate">
                                {member.employeeNo} · {member.email}
                              </div>
                            </div>
                            {member.onDuty && (
                              <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[var(--matcha)]/15 px-1.5 py-0.5 text-[9px] font-extrabold text-[var(--matcha)]">
                                <span className="kf-pulse-ring h-1.5 w-1.5 rounded-full bg-[var(--matcha)]" />
                                {t('dashboard.storeOnDuty')}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
}
