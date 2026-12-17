import { motion } from 'framer-motion';
import { DateTime } from 'luxon';
import { MapPin } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { sessionSet, setActiveStoreId, useAppDispatch, useAppSelector } from '../app/store';
import { KintaiLogo } from '../components/ui/KintaiLogo';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { apiFetch, getApiError, setAccessToken } from '../lib/http';
import { staffPhotoFor } from '../lib/staffPhotos';
import { storeImageFor } from '../lib/storeImages';
import {
  enqueueOfflineClock,
  getOfflineClockQueue,
  newIdempotencyKey,
  saveOfflineClockQueue,
} from '../lib/idempotency';

type ClockState = 'IDLE' | 'WORKING' | 'ON_BREAK' | 'DONE';

export function ClockPage() {
  const { t, i18n } = useTranslation();
  const activeStoreId = useAppSelector((s) => s.ui.activeStoreId);
  const authUser = useAppSelector((s) => s.auth.user);
  const [storeCode, setStoreCode] = useState('sakura-shibuya');
  const [jstDt, setJstDt] = useState(() => DateTime.now().setZone('Asia/Tokyo'));
  const [state, setState] = useState<ClockState>('IDLE');
  const [clockInAt, setClockInAt] = useState<number | null>(null);
  const [pendingQueue, setPendingQueue] = useState(getOfflineClockQueue().length);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const syncState = useCallback(() => {
    apiFetch<{ data: { state: ClockState; openRecord?: { clockInAt?: string } | null } }>('/attendance/state')
      .then((r) => {
        setState(r.data.state);
        setClockInAt(r.data.openRecord?.clockInAt ? Date.parse(r.data.openRecord.clockInAt) : null);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setJstDt(DateTime.now().setZone('Asia/Tokyo'));
    }, 1000);
    syncState();
    return () => clearInterval(timer);
  }, [syncState]);

  useEffect(() => {
    let alive = true;
    apiFetch<{ data: { id: string; code: string }[] }>('/kiosk/stores', { skipAuthRefresh: true })
      .then((r) => {
        if (!alive) return;
        const list = r.data ?? [];
        const target =
          list.find((s) => s.id === activeStoreId) ??
          list.find((s) => (authUser?.storeIds ?? []).includes(s.id)) ??
          list[0];
        if (target) setStoreCode(target.code);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [activeStoreId, authUser?.storeIds]);

  const performAction = async (action: 'CLOCK_IN' | 'BREAK_START' | 'BREAK_END' | 'CLOCK_OUT') => {
    const key = newIdempotencyKey();
    const clientReportedAt = new Date().toISOString();
    try {
      const res = await apiFetch<{ data: { state: ClockState; record?: { clockInAt?: string } } }>('/attendance/clock', {
        method: 'POST',
        headers: { 'Idempotency-Key': key },
        body: JSON.stringify({
          action,
          clientReportedAt,
          storeId: activeStoreId ?? undefined,
        }),
      });
      setState(res.data.state);
      if (action === 'CLOCK_IN') setClockInAt(Date.parse(res.data.record?.clockInAt ?? '') || Date.now());
      if (action === 'CLOCK_OUT') setClockInAt(null);
      setStatusMsg(`${t('clock.synced')} (${action})`);
    } catch (err) {
      const apiErr = getApiError(err);
      if (apiErr) {
        setStatusMsg(t(apiErr.messageKey, { defaultValue: apiErr.message }));
        syncState();
        return;
      }
      const q = enqueueOfflineClock({
        idempotencyKey: key,
        action,
        clientReportedAt,
        storeId: activeStoreId ?? undefined,
      });
      setPendingQueue(q.length);
      setStatusMsg(t('clock.offlinePending'));
    }
  };

  const flushOffline = async () => {
    const q = getOfflineClockQueue();
    const remaining: typeof q = [];
    let rejectedMsg: string | null = null;
    for (let i = 0; i < q.length; i++) {
      const item = q[i];
      try {
        await apiFetch('/attendance/clock', {
          method: 'POST',
          headers: { 'Idempotency-Key': item.idempotencyKey },
          body: JSON.stringify({
            action: item.action,
            clientReportedAt: item.clientReportedAt,
            storeId: item.storeId,
          }),
        });
      } catch (err) {
        const apiErr = getApiError(err);
        if (apiErr) {
          // Server permanently rejected this punch; drop it instead of retrying forever
          rejectedMsg = t(apiErr.messageKey, { defaultValue: apiErr.message });
          continue;
        }
        remaining.push(...q.slice(i));
        break;
      }
    }
    saveOfflineClockQueue(remaining);
    setPendingQueue(remaining.length);
    setStatusMsg(rejectedMsg ?? t('clock.offlineSynced'));
    syncState();
  };

  const jstNow = jstDt.toFormat('HH:mm:ss');
  const jstDate = jstDt.setLocale(i18n.language === 'ja' ? 'ja' : 'en').toFormat('yyyy/MM/dd (ccc)');

  const elapsedSec = clockInAt && (state === 'WORKING' || state === 'ON_BREAK')
    ? Math.max(0, Math.floor((Date.now() - clockInAt) / 1000))
    : 0;
  const elapsedLabel = [
    String(Math.floor(elapsedSec / 3600)).padStart(2, '0'),
    String(Math.floor((elapsedSec % 3600) / 60)).padStart(2, '0'),
    String(elapsedSec % 60).padStart(2, '0'),
  ].join(':');

  const stateLabel =
    state === 'IDLE'
      ? t('clock.idle')
      : state === 'WORKING'
        ? t('clock.working')
        : state === 'ON_BREAK'
          ? t('clock.onBreak')
          : t('clock.done');

  const primaryAction =
    state === 'IDLE'
      ? {
          action: 'CLOCK_IN' as const,
          label: t('clock.clockIn'),
          gradient: 'linear-gradient(135deg, #165E83 0%, #244F75 45%, #D9482B 100%)',
          ringColor: 'rgba(217, 72, 43, 0.28)',
        }
      : state === 'WORKING'
        ? {
            action: 'CLOCK_OUT' as const,
            label: t('clock.clockOut'),
            gradient: 'linear-gradient(135deg, #D9482B 0%, #B8331B 100%)',
            ringColor: 'rgba(217, 72, 43, 0.34)',
          }
        : state === 'ON_BREAK'
          ? {
              action: 'BREAK_END' as const,
              label: t('clock.endBreak'),
              gradient: 'linear-gradient(135deg, #2E6F40 0%, #165E83 100%)',
              ringColor: 'rgba(46, 111, 64, 0.3)',
            }
          : {
              action: 'CLOCK_IN' as const,
              label: t('clock.clockIn'),
              gradient: 'linear-gradient(135deg, #165E83 0%, #244F75 45%, #D9482B 100%)',
              ringColor: 'rgba(217, 72, 43, 0.28)',
            };

  return (
    <div className="max-w-lg mx-auto py-2" style={{ perspective: '1200px' }}>
      <h1 className="sr-only">{t('nav.clock')}</h1>
      <motion.div
        initial={{ opacity: 0, y: 18, rotateX: 4 }}
        animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="rounded-[2rem] overflow-hidden border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-lg)] text-center"
      >
        <div className="relative h-44 overflow-hidden">
          <img
            src={storeImageFor(storeCode)}
            alt={t('kiosk.storeName')}
            className="w-full h-full object-cover scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A2231]/92 via-[#0F4763]/40 to-transparent" />
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <span className="kf-petal" style={{ left: '18%', animationDelay: '1s', animationDuration: '12s' }} />
            <span className="kf-petal" style={{ left: '72%', animationDelay: '5s', animationDuration: '14s' }} />
          </div>
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-full bg-[var(--surface)]/90 text-[var(--sumi)] text-[11px] font-bold shadow-sm backdrop-blur">
              {t('clock.storeBadge')}
            </span>
            <span className="px-3 py-1 rounded-full bg-[var(--ai)]/90 text-white text-[11px] font-semibold backdrop-blur">
              {t('clock.idempotentBadge')}
            </span>
          </div>
          <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
            <div className="text-left">
              <div className="text-[11px] uppercase tracking-wider text-white/80">{jstDate}</div>
              <div className="text-sm font-bold">{stateLabel}</div>
            </div>
            {(state === 'WORKING' || state === 'ON_BREAK') && (
              <div className="px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur border border-white/20 text-right">
                <div className="text-[10px] text-white/75">{t('clock.elapsedDuty')}</div>
                <div className="text-xs font-mono font-bold tabular-nums">{elapsedLabel}</div>
              </div>
            )}
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-5 bg-gradient-to-b from-[var(--surface)] to-[var(--washi)]/60">
          <div>
            <div className="text-5xl font-extrabold font-mono tabular-nums tracking-tight text-[var(--sumi)]">
              {jstNow}
            </div>
            <div className="mt-1 text-xs font-semibold text-[var(--sumi-soft)]">Asia/Tokyo (JST)</div>
          </div>

          <div className="relative flex justify-center items-center py-4">
            <motion.div
              animate={{ scale: [1, 1.12, 1], opacity: [0.65, 0.2, 0.65] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
              style={{ borderColor: primaryAction.ringColor }}
              className="absolute w-52 h-52 rounded-full border-2 pointer-events-none"
            />
            <motion.div
              animate={{ scale: [1, 1.06, 1], opacity: [0.85, 0.45, 0.85] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
              style={{ borderColor: primaryAction.ringColor }}
              className="absolute w-44 h-44 rounded-full border pointer-events-none"
            />
            <motion.button
              whileHover={{ scale: 1.04, y: -2 }}
              whileTap={{ scale: 0.94, y: 2 }}
              type="button"
              onClick={() => performAction(primaryAction.action)}
              style={{
                background: primaryAction.gradient,
                boxShadow: `0 18px 36px -10px ${primaryAction.ringColor}, inset 0 2px 6px rgba(255,255,255,0.32)`,
              }}
              className="relative w-40 h-40 rounded-full text-white font-extrabold text-lg tracking-wide border-4 border-white/90 disabled:opacity-50 cursor-pointer flex flex-col items-center justify-center gap-1"
            >
              <span>{primaryAction.label}</span>
            </motion.button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--ai-tint)] text-[var(--ai)] text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-[var(--matcha)]" />
              {t('clock.breakRuleChip')}
            </span>
            {state === 'WORKING' && (
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => performAction('BREAK_START')}
                className="kf-btn-soft px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer"
              >
                {t('clock.startBreak')}
              </motion.button>
            )}
          </div>

          {statusMsg && (
            <div className="text-xs font-semibold text-[var(--ai)] bg-[var(--ai-tint)] border border-[var(--ai)]/15 px-3 py-1.5 rounded-xl inline-block">
              {statusMsg}
            </div>
          )}

          {pendingQueue > 0 && (
            <div>
              <button
                type="button"
                onClick={flushOffline}
                className="px-3.5 py-1.5 rounded-xl bg-[var(--yamabuki)] text-black text-xs font-bold shadow-sm cursor-pointer"
              >
                {t('clock.syncQueued', { count: pendingQueue })}
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between text-xs">
            <span className="text-[var(--sumi-soft)] font-medium">{t('kiosk.storeName')}</span>
            <Link to="/kiosk/sakura-shibuya" className="font-bold text-[var(--ai)] hover:underline">
              {t('clock.openKiosk')} →
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

interface KioskStoreInfo {
  id: string;
  code: string;
  nameEn: string;
  nameJa: string;
  prefecture: string;
}

interface KioskStaffInfo {
  employeeNo: string;
  nameSei: string;
  nameMei: string;
  kanaSei: string;
  kanaMei: string;
  romaji: string;
  employmentType: string;
  demoPin?: string;
}

export function KioskPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { storeCode = 'sakura-shibuya' } = useParams();
  const [stores, setStores] = useState<KioskStoreInfo[]>([]);
  const [employeeNo, setEmployeeNo] = useState('');
  const [staff, setStaff] = useState<KioskStaffInfo[]>([]);
  const [staffStoreCode, setStaffStoreCode] = useState('');
  const [staffLoading, setStaffLoading] = useState(true);
  const [pin, setPin] = useState('');
  const [feedback, setFeedback] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);
  const [history, setHistory] = useState<{ id: string; textEn: string; textJa: string; time: string }[]>([]);
  const [jstDt, setJstDt] = useState(() => DateTime.now().setZone('Asia/Tokyo'));
  const [addOpen, setAddOpen] = useState(false);
  const [newStore, setNewStore] = useState({ nameEn: '', nameJa: '', code: '', prefecture: 'Tokyo' });
  const [registerError, setRegisterError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setJstDt(DateTime.now().setZone('Asia/Tokyo'));
    }, 1000);
    apiFetch<{ data: KioskStoreInfo[] }>('/kiosk/stores', { skipAuthRefresh: true })
      .then((r) => {
        if (r.data && r.data.length > 0) setStores(r.data);
      })
      .catch(() => {});
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStaffLoading(true);
    setStaff([]);
    setEmployeeNo('');
    setPin('');
    setFeedback(null);
    apiFetch<{ data: KioskStaffInfo[] }>(`/kiosk/stores/${encodeURIComponent(storeCode)}/staff`, {
      skipAuthRefresh: true,
    })
      .then((r) => {
        if (cancelled) return;
        const list = r.data ?? [];
        setStaff(list);
        setStaffStoreCode(storeCode);
        setEmployeeNo((current) =>
          list.length > 0 && !list.some((s) => s.employeeNo === current) ? list[0].employeeNo : current,
        );
      })
      .catch((err) => {
        void err;
        if (!cancelled) {
          setStaff([]);
          setStaffStoreCode(storeCode);
        }
      })
      .finally(() => {
        if (!cancelled) setStaffLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storeCode]);

  const currentStore = stores.find((s) => s.code === storeCode) ?? stores[0];
  const currentStoreTitle = isJa ? currentStore?.nameJa ?? t('kiosk.storeName') : currentStore?.nameEn ?? t('kiosk.storeName');
  const staffMatchesStore = staffStoreCode === storeCode;
  const visibleStaff = staffMatchesStore ? staff : [];
  const showStaffLoading = staffLoading || !staffMatchesStore;
  const activeEmployeeNo = visibleStaff.some((s) => s.employeeNo === employeeNo)
    ? employeeNo
    : visibleStaff[0]?.employeeNo ?? '';
  const selectedStaff = visibleStaff.find((s) => s.employeeNo === activeEmployeeNo);

  const submitKiosk = async (action: 'CLOCK_IN' | 'CLOCK_OUT') => {
    if (pin.length < 4) {
      setFeedback({ msg: t('kiosk.enterPin4'), tone: 'err' });
      return;
    }
    try {
      const res = await apiFetch<{
        greeting: string;
        greetingEn: string;
        greetingJa: string;
        storeId?: string;
        accessToken?: string;
        user?: import('../app/store').AuthUser;
      }>('/attendance/kiosk', {
        method: 'POST',
        body: JSON.stringify({
          storeCode,
          employeeNo: activeEmployeeNo,
          pin,
          action,
          locale: isJa ? 'ja' : 'en',
        }),
        skipAuthRefresh: true,
      });
      if (action === 'CLOCK_IN' && res.accessToken && res.user) {
        setAccessToken(res.accessToken);
        dispatch(sessionSet(res.user));
        dispatch(setActiveStoreId(res.storeId ?? res.user.storeIds[0] ?? null));
        setPin('');
        navigate('/app/dashboard');
        return;
      }
      setFeedback({ msg: isJa ? res.greetingJa : res.greetingEn, tone: 'ok' });
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          textEn: res.greetingEn,
          textJa: res.greetingJa,
          time: DateTime.now().setZone('Asia/Tokyo').toFormat('HH:mm:ss'),
        },
        ...prev.slice(0, 3),
      ]);
      setPin('');
    } catch (err) {
      const apiErr = getApiError(err);
      if (!apiErr) {
        setFeedback({ msg: t('errors.network'), tone: 'err' });
      } else if (apiErr.messageKey === 'errors.invalidPin') {
        setFeedback({ msg: t('kiosk.invalidPin'), tone: 'err' });
      } else if (apiErr.code === 'INVALID_TRANSITION') {
        setFeedback({ msg: t(action === 'CLOCK_IN' ? 'kiosk.alreadyIn' : 'kiosk.notClockedIn'), tone: 'err' });
      } else if (apiErr.messageKey === 'errors.employeeInactive') {
        setFeedback({ msg: t('kiosk.inactiveEmployee'), tone: 'err' });
      } else if (apiErr.messageKey === 'errors.employeeNotFound') {
        setFeedback({ msg: t('kiosk.employeeNotFound'), tone: 'err' });
      } else if (apiErr.messageKey === 'errors.storeNotFound') {
        setFeedback({ msg: t('kiosk.storeNotFound'), tone: 'err' });
      } else {
        setFeedback({ msg: t(apiErr.messageKey, { defaultValue: apiErr.message }), tone: 'err' });
      }
    }
  };

  const handleRegisterStore = async (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = (newStore.code || newStore.nameEn)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `cafe-${Date.now().toString().slice(-4)}`;
    try {
      setRegisterError(null);
      const res = await apiFetch<{ data: KioskStoreInfo }>('/kiosk/stores', {
        method: 'POST',
        body: JSON.stringify({
          nameEn: newStore.nameEn.trim(),
          nameJa: (newStore.nameJa || newStore.nameEn).trim(),
          code: cleanCode,
          prefecture: newStore.prefecture,
        }),
        skipAuthRefresh: true,
      });
      setStores((prev) => (prev.some((s) => s.code === res.data.code) ? prev : [...prev, res.data]));
      setAddOpen(false);
      setNewStore({ nameEn: '', nameJa: '', code: '', prefecture: 'Tokyo' });
      navigate(`/kiosk/${res.data.code}`);
    } catch (err) {
      const apiErr = getApiError(err);
      const msg = apiErr
        ? t(apiErr.messageKey, { defaultValue: apiErr.message || t('kiosk.registerFailed') })
        : t('kiosk.registerFailed');
      setRegisterError(msg);
      setFeedback({ msg, tone: 'err' });
    }
  };

  const jstNow = jstDt.toFormat('HH:mm:ss');
  const jstDate = jstDt.setLocale(isJa ? 'ja' : 'en').toFormat('yyyy/MM/dd (ccc)');

  return (
    <div className="min-h-screen relative kf-paper text-[var(--sumi)] flex flex-col overflow-hidden">
      <img
        src="/images/washi_service_kiosk.png"
        alt=""
        aria-hidden
        className="absolute inset-0 w-full h-full object-cover opacity-[0.08]"
      />
      <div aria-hidden className="pointer-events-none absolute -top-28 -right-24 h-80 w-80 rounded-full bg-[var(--ai)]/10 blur-3xl kf-aurora" />
      <div aria-hidden className="pointer-events-none absolute bottom-[-6rem] -left-24 h-96 w-96 rounded-full bg-[var(--sakura)]/30 blur-3xl kf-aurora" />

      <header className="relative z-10 kf-glass border-x-0 border-t-0 border-b border-b-[var(--line)] px-4 sm:px-8 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link to="/"><KintaiLogo size={34} /></Link>
          <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--line)] text-[var(--ai)] text-xs font-bold shadow-[var(--shadow-sm)]">
            <MapPin className="w-3 h-3 text-[var(--shu)]" />
            {currentStoreTitle}
            {currentStore?.prefecture ? ` · ${t(`prefectures.${currentStore.prefecture.toLowerCase()}`, { defaultValue: currentStore.prefecture })}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setRegisterError(null);
              setAddOpen(true);
            }}
            className="kf-btn-accent px-3 py-1.5 rounded-xl text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            {t('kiosk.addStore')}
          </button>
          <ThemeToggle />
          <LanguageSwitcher />
          <Link
            to="/app/dashboard"
            className="kf-btn-soft hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap"
          >
            {t('nav.dashboard')} →
          </Link>
          <Link
            to="/"
            className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-[var(--sumi-soft)] border border-[var(--line)] bg-[var(--surface)]/70 hover:text-[var(--ai)] hover:border-[var(--ai)]/30 transition-colors whitespace-nowrap"
          >
            ← {t('kiosk.backHome')}
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 flex flex-col justify-center gap-4" style={{ perspective: '1200px' }}>
        {/* Multi-Cafe / Store Switcher Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {stores.map((st) => (
            <button
              key={st.code}
              type="button"
              onClick={() => {
                setFeedback(null);
                navigate(`/kiosk/${st.code}`);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                st.code === storeCode
                  ? 'bg-gradient-to-r from-[#165E83] to-[#2A86AE] text-white border-transparent shadow-[0_10px_20px_-10px_rgba(22,94,131,0.8)]'
                  : 'bg-[var(--surface)] text-[var(--sumi-soft)] border-[var(--line)] hover:text-[var(--ai)] hover:border-[var(--ai)]/30'
              }`}
            >
              {isJa ? st.nameJa : st.nameEn}
            </button>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16, rotateX: 3 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full rounded-[2rem] bg-[var(--surface)] border border-[var(--line)] shadow-[var(--shadow-lg)] overflow-hidden"
        >
          <div className="relative h-40 sm:h-48 overflow-hidden">
            <img
              src={storeImageFor(storeCode, currentStoreTitle)}
              alt={currentStoreTitle}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0A2231]/94 via-[#0F4763]/72 to-[#165E83]/25" />
            <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
              <span className="kf-petal" style={{ left: '40%', animationDelay: '1s', animationDuration: '12s' }} />
              <span className="kf-petal" style={{ left: '58%', animationDelay: '5s', animationDuration: '14s' }} />
              <span className="kf-petal" style={{ left: '74%', animationDelay: '8s', animationDuration: '11s' }} />
            </div>
            <div className="absolute inset-0 p-6 flex flex-wrap items-center justify-between gap-4 text-white">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 backdrop-blur text-[11px] font-bold">
                  <span className="w-2 h-2 rounded-full bg-[#9BE29B] kf-pulse-ring" />
                  {t('kiosk.badge')}
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight kf-serif [word-break:auto-phrase]">
                  {currentStoreTitle}
                </h1>
                <p className="text-xs text-white/80">{t('kiosk.subtitle')}</p>
              </div>
              <div className="px-4 py-2.5 rounded-2xl bg-white/12 backdrop-blur-md border border-white/25 text-right">
                <div className="text-[11px] text-white/75">{jstDate}</div>
                <div className="text-3xl font-extrabold font-mono tabular-nums tracking-tight">{jstNow}</div>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6 bg-gradient-to-b from-[var(--surface)] to-[var(--surface-soft)]">
            {feedback && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`p-4 rounded-2xl border text-center font-bold text-sm ${
                  feedback.tone === 'ok'
                    ? 'bg-[var(--matcha-tint)] border-[var(--matcha)]/35 text-[var(--success-text)]'
                    : 'bg-[var(--kurenai-tint)] border-[var(--kurenai)]/25 text-[var(--kurenai)]'
                }`}
              >
                {feedback.msg}
              </motion.div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {showStaffLoading ? (
                <div className="col-span-full p-6 rounded-2xl bg-[var(--washi)] border border-[var(--line)] text-center text-xs text-[var(--sumi-soft)]">
                  {t('common.loading')}
                </div>
              ) : visibleStaff.length === 0 ? (
                <div className="col-span-full p-6 rounded-2xl bg-[var(--washi)] border border-[var(--line)] text-center text-xs text-[var(--sumi-soft)]">
                  {t('kiosk.noStaff')}
                </div>
              ) : (
                visibleStaff.map((st) => {
                  const name = isJa
                    ? `${st.nameSei} ${st.nameMei}`
                    : st.romaji || `${st.nameSei} ${st.nameMei}`;
                  const role = t(`kiosk.employmentTypes.${st.employmentType}`, {
                    defaultValue: st.employmentType,
                  });
                  const photo = staffPhotoFor(st.employeeNo);
                  const initials = isJa
                    ? st.nameSei.slice(0, 1)
                    : `${st.nameSei.slice(0, 1)}${st.nameMei.slice(0, 1)}`;
                  const selected = activeEmployeeNo === st.employeeNo;
                  return (
                    <motion.button
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.97 }}
                      key={st.employeeNo}
                      type="button"
                      onClick={() => {
                        setEmployeeNo(st.employeeNo);
                        setFeedback(null);
                      }}
                      className={`p-3.5 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer ${
                        selected
                          ? 'border-[var(--ai)] bg-[var(--ai-tint)]/70 shadow-[var(--shadow-md)] ring-2 ring-[var(--ai)]/20'
                          : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--ai)]/30 hover:bg-[var(--ai-tint)]/40'
                      }`}
                    >
                      {photo ? (
                        <img
                          src={photo}
                          alt={name}
                          className={`w-16 h-16 rounded-full object-cover object-top ring-2 shadow-md ${
                            selected ? 'ring-[var(--ai)]' : 'ring-white'
                          }`}
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full flex items-center justify-center text-sm font-extrabold bg-gradient-to-br from-[#2A86AE] to-[#0F4763] text-white ring-2 ring-white shadow-md">
                          {initials}
                        </div>
                      )}
                      <div className="text-center">
                        <div className="text-xs font-extrabold">{name}</div>
                        <div className="text-[11px] text-[var(--sumi-soft)] font-medium">{role} · {st.employeeNo}</div>
                      </div>
                    </motion.button>
                  );
                })
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-stretch pt-6 border-t border-[var(--line)]">
              <div className="flex flex-col justify-between gap-3 rounded-2xl bg-[var(--washi)]/70 border border-[var(--line)] p-4">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--sumi-soft)] font-medium">
                  <span>
                    {t('kiosk.selected')}: <strong className="text-[var(--ai)]">{activeEmployeeNo}</strong>
                  </span>
                  <code className="bg-[var(--surface)] border border-[var(--line)] px-2 py-0.5 rounded-md font-mono text-[var(--sumi)]">
                    {selectedStaff?.demoPin ? t('kiosk.demoPin', { pin: selectedStaff.demoPin }) : t('kiosk.demoPin', { pin: '----' })}
                  </code>
                </div>
                <div
                  className={`py-4 text-center font-mono text-2xl tracking-[0.45em] rounded-2xl border shadow-inner transition-colors ${
                    pin.length >= 4
                      ? 'bg-[var(--matcha-tint)] border-[var(--matcha)]/45 text-[var(--matcha)]'
                      : 'bg-[var(--surface)] border-[var(--line-strong)] text-[var(--sumi)]'
                  }`}
                >
                  {'•'.repeat(pin.length) || '----'}
                </div>
                <div className="text-[11px] font-bold text-center min-h-[16px] text-[var(--matcha)]">
                  {pin.length >= 4 ? `✓ ${t('kiosk.pinReady')}` : ''}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <motion.button
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => submitKiosk('CLOCK_IN')}
                    className="kf-btn-primary py-3.5 rounded-xl font-bold text-sm cursor-pointer"
                  >
                    {t('clock.clockIn')}
                  </motion.button>
                  <motion.button
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => submitKiosk('CLOCK_OUT')}
                    className="kf-btn-accent py-3.5 rounded-xl font-bold text-sm cursor-pointer"
                  >
                    {t('clock.clockOut')}
                  </motion.button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 rounded-2xl bg-[var(--washi)]/70 border border-[var(--line)] p-4">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((k) => (
                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    key={k}
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      if (k === 'C') setPin('');
                      else if (k === '⌫') setPin((p) => p.slice(0, -1));
                      else if (pin.length < 6) setPin((p) => p + k);
                    }}
                    className={`py-3.5 rounded-xl bg-[var(--surface)] hover:bg-[var(--ai-tint)] border border-[var(--line-strong)] hover:border-[var(--ai)]/40 font-mono text-lg font-bold shadow-[var(--shadow-sm)] transition-colors cursor-pointer ${
                      k === 'C' ? 'text-[var(--shu)]' : 'text-[var(--sumi)]'
                    }`}
                  >
                    {k}
                  </motion.button>
                ))}
              </div>
            </div>

            {history.length > 0 && (
              <div className="pt-4 border-t border-[var(--line)] space-y-1.5">
                <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--sumi-soft)]">
                  {t('kiosk.recentPunches')}
                </div>
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="text-xs text-[var(--sumi)] flex items-center justify-between bg-[var(--washi)]/70 border border-[var(--line)] px-3 py-2 rounded-xl"
                  >
                    <span>{isJa ? h.textJa : h.textEn}</span>
                    <span className="font-mono text-[var(--sumi-soft)]">{h.time}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </main>

      {addOpen && (
        <div
          className="kf-fade-in fixed inset-0 z-50 bg-[#0F1B26]/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            setRegisterError(null);
            setAddOpen(false);
          }}
        >
          <form
            onSubmit={handleRegisterStore}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[var(--surface)] text-[var(--sumi)] border border-[var(--line)] p-6 space-y-3 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
              <KintaiLogo size={30} />
              <span className="font-bold text-[var(--ai)]">{t('kiosk.addStore')}</span>
            </div>
            {registerError && (
              <div className="p-3 rounded-xl border border-[var(--kurenai)]/25 bg-[var(--kurenai-tint)] text-[var(--kurenai)] font-bold text-xs">
                {registerError}
              </div>
            )}
            <input
              required
              minLength={2}
              placeholder={t('kiosk.storeNameEn')}
              value={newStore.nameEn}
              onChange={(e) => setNewStore({ ...newStore, nameEn: e.target.value })}
              className="kf-input px-3 py-2.5 text-sm"
            />
            <input
              placeholder={t('kiosk.storeNameJa')}
              value={newStore.nameJa}
              onChange={(e) => setNewStore({ ...newStore, nameJa: e.target.value })}
              className="kf-input px-3 py-2.5 text-sm"
            />
            <input
              placeholder={t('kiosk.storeCodeSlug')}
              value={newStore.code}
              onChange={(e) => setNewStore({ ...newStore, code: e.target.value })}
              className="kf-input px-3 py-2.5 text-sm font-mono"
            />
            <select
              value={newStore.prefecture}
              onChange={(e) => setNewStore({ ...newStore, prefecture: e.target.value })}
              className="kf-input px-3 py-2.5 text-sm cursor-pointer"
            >
              <option value="Tokyo">{t('prefectures.tokyo')}</option>
              <option value="Osaka">{t('prefectures.osaka')}</option>
              <option value="Fukuoka">{t('prefectures.fukuoka')}</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRegisterError(null);
                  setAddOpen(false);
                }}
                className="kf-btn-soft px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button type="submit" className="kf-btn-primary px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">
                {t('kiosk.registerStoreBtn')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
