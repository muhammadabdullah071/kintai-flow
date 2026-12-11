import { motion } from 'framer-motion';
import { DateTime } from 'luxon';
import { FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppSelector } from '../app/store';
import { KintaiLogo } from '../components/ui/KintaiLogo';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { apiFetch } from '../lib/http';
import {
  clearOfflineClockQueue,
  enqueueOfflineClock,
  getOfflineClockQueue,
  newIdempotencyKey,
} from '../lib/idempotency';

type ClockState = 'IDLE' | 'WORKING' | 'ON_BREAK' | 'DONE';

export function ClockPage() {
  const { t, i18n } = useTranslation();
  const activeStoreId = useAppSelector((s) => s.ui.activeStoreId);
  const [jstDt, setJstDt] = useState(() => DateTime.now().setZone('Asia/Tokyo'));
  const [state, setState] = useState<ClockState>('IDLE');
  const [clockInAt, setClockInAt] = useState<number | null>(null);
  const [pendingQueue, setPendingQueue] = useState(getOfflineClockQueue().length);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setJstDt(DateTime.now().setZone('Asia/Tokyo'));
    }, 1000);
    apiFetch<{ data: { state: ClockState; clockInAt?: string } }>('/attendance/state')
      .then((r) => {
        setState(r.data.state);
        if (r.data.clockInAt) {
          setClockInAt(Date.parse(r.data.clockInAt));
        }
      })
      .catch(() => {});
    return () => clearInterval(timer);
  }, []);

  const performAction = async (action: 'CLOCK_IN' | 'BREAK_START' | 'BREAK_END' | 'CLOCK_OUT') => {
    const key = newIdempotencyKey();
    const clientReportedAt = new Date().toISOString();
    try {
      const res = await apiFetch<{ data: { state: ClockState } }>('/attendance/clock', {
        method: 'POST',
        headers: { 'Idempotency-Key': key },
        body: JSON.stringify({
          action,
          clientReportedAt,
          storeId: activeStoreId ?? undefined,
        }),
      });
      setState(res.data.state);
      if (action === 'CLOCK_IN') setClockInAt(Date.now());
      if (action === 'CLOCK_OUT') setClockInAt(null);
      setStatusMsg(`${t('clock.synced')} (${action})`);
    } catch {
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
    for (const item of q) {
      await apiFetch('/attendance/clock', {
        method: 'POST',
        headers: { 'Idempotency-Key': item.idempotencyKey },
        body: JSON.stringify({
          action: item.action,
          clientReportedAt: item.clientReportedAt,
          storeId: item.storeId,
        }),
      });
    }
    clearOfflineClockQueue();
    setPendingQueue(0);
    setStatusMsg(t('clock.offlineSynced'));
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
              label: t('clock.done'),
              gradient: 'linear-gradient(135deg, #4B5563 0%, #1F2328 100%)',
              ringColor: 'rgba(31, 35, 40, 0.18)',
            };

  return (
    <div className="max-w-lg mx-auto py-2" style={{ perspective: '1200px' }}>
      <motion.div
        initial={{ opacity: 0, y: 18, rotateX: 4 }}
        animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="rounded-3xl overflow-hidden border border-black/10 bg-[var(--surface)] shadow-2xl text-center"
      >
        <div className="relative h-40 overflow-hidden">
          <img
            src="/images/cafe_sakura_shibuya_hero_1796879921381.jpg"
            alt="Cafe Sakura Shibuya"
            className="w-full h-full object-cover scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111827]/85 via-[#111827]/30 to-transparent" />
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-full bg-white/90 text-[#1F2328] text-[11px] font-bold shadow-sm backdrop-blur">
              {t('clock.storeBadge')}
            </span>
            <span className="px-3 py-1 rounded-full bg-[#165E83]/90 text-white text-[11px] font-semibold backdrop-blur">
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

        <div className="p-6 sm:p-8 space-y-5 bg-gradient-to-b from-[var(--surface)] to-[#F7F3EA]/55 dark:to-transparent">
          <div>
            <div className="text-5xl font-extrabold font-mono tabular-nums tracking-tight text-[var(--sumi)]">
              {jstNow}
            </div>
            <div className="mt-1 text-xs font-semibold opacity-65">Asia/Tokyo (JST)</div>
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
              disabled={state === 'DONE'}
              onClick={() => performAction(primaryAction.action)}
              style={{
                background: primaryAction.gradient,
                boxShadow: `0 18px 36px -10px ${primaryAction.ringColor}, inset 0 2px 6px rgba(255,255,255,0.32)`,
              }}
              className="relative w-40 h-40 rounded-full text-white font-extrabold text-lg tracking-wide border-4 border-white/80 disabled:opacity-50 cursor-pointer flex flex-col items-center justify-center gap-1"
            >
              <span>{primaryAction.label}</span>
            </motion.button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#165E83]/10 text-[#165E83] text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#2E6F40]" />
              {t('clock.breakRuleChip')}
            </span>
            {state === 'WORKING' && (
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => performAction('BREAK_START')}
                className="px-4 py-1.5 rounded-full border border-black/15 bg-white text-[#1F2328] text-xs font-bold shadow-sm hover:bg-black/5 cursor-pointer"
              >
                {t('clock.startBreak')}
              </motion.button>
            )}
          </div>

          {statusMsg && (
            <div className="text-xs font-semibold text-[var(--ai)] bg-[var(--ai)]/10 px-3 py-1.5 rounded-lg inline-block">
              {statusMsg}
            </div>
          )}

          {pendingQueue > 0 && (
            <div>
              <button
                type="button"
                onClick={flushOffline}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--yamabuki)] text-black text-xs font-bold shadow-sm cursor-pointer"
              >
                {t('clock.syncQueued', { count: pendingQueue })}
              </button>
            </div>
          )}

          <div className="pt-2 border-t border-black/10 flex items-center justify-between text-xs">
            <span className="opacity-65">Cafe Sakura Shibuya</span>
            <Link to="/kiosk/sakura-shibuya" className="font-semibold text-[var(--ai)] hover:underline">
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

export function KioskPage() {
  const { t, i18n } = useTranslation();
  const isJa = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const navigate = useNavigate();
  const { storeCode = 'sakura-shibuya' } = useParams();
  const [stores, setStores] = useState<KioskStoreInfo[]>([
    { id: '1', code: 'sakura-shibuya', nameEn: 'Cafe Sakura Shibuya', nameJa: 'カフェさくら渋谷', prefecture: 'Tokyo' },
    { id: '2', code: 'sakura-shinjuku', nameEn: 'Cafe Sakura Shinjuku', nameJa: 'カフェさくら新宿', prefecture: 'Tokyo' },
  ]);
  const [employeeNo, setEmployeeNo] = useState('EMP-003');
  const [pin, setPin] = useState('');
  const [feedback, setFeedback] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);
  const [history, setHistory] = useState<{ id: string; textEn: string; textJa: string; time: string }[]>([]);
  const [jstDt, setJstDt] = useState(() => DateTime.now().setZone('Asia/Tokyo'));
  const [addOpen, setAddOpen] = useState(false);
  const [newStore, setNewStore] = useState({ nameEn: '', nameJa: '', code: '', prefecture: 'Tokyo' });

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

  const currentStore = stores.find((s) => s.code === storeCode) ?? stores[0];
  const currentStoreTitle = isJa ? currentStore?.nameJa ?? t('kiosk.storeName') : currentStore?.nameEn ?? t('kiosk.storeName');

  const submitKiosk = async (action: 'CLOCK_IN' | 'CLOCK_OUT') => {
    if (pin.length < 4) {
      setFeedback({ msg: t('kiosk.enterPin4'), tone: 'err' });
      return;
    }
    try {
      const res = await apiFetch<{ greeting: string; greetingEn: string; greetingJa: string }>('/attendance/kiosk', {
        method: 'POST',
        body: JSON.stringify({
          storeCode,
          employeeNo,
          pin,
          action,
          locale: isJa ? 'ja' : 'en',
        }),
        skipAuthRefresh: true,
      });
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
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('already') || msg.includes('CONFLICT') || msg.includes('409')) {
        setFeedback({ msg: t('kiosk.alreadyIn'), tone: 'err' });
      } else if (msg.includes('notClockedIn') || msg.includes('No open')) {
        setFeedback({ msg: t('kiosk.notClockedIn'), tone: 'err' });
      } else {
        setFeedback({ msg: t('kiosk.invalidPin'), tone: 'err' });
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
      const res = await apiFetch<{ data: KioskStoreInfo }>('/kiosk/stores', {
        method: 'POST',
        body: JSON.stringify({
          nameEn: newStore.nameEn,
          nameJa: newStore.nameJa || newStore.nameEn,
          code: cleanCode,
          prefecture: newStore.prefecture,
        }),
        skipAuthRefresh: true,
      });
      setStores((prev) => (prev.some((s) => s.code === res.data.code) ? prev : [...prev, res.data]));
      setAddOpen(false);
      setNewStore({ nameEn: '', nameJa: '', code: '', prefecture: 'Tokyo' });
      navigate(`/kiosk/${res.data.code}`);
    } catch {
      setFeedback({ msg: 'Could not register cafe/store', tone: 'err' });
    }
  };

  const staffCards = [
    { no: 'EMP-003', name: isJa ? '佐藤 健' : 'Kenji Sato', role: isJa ? 'バリスタ' : 'Barista', img: '/images/staff_kenji.jpg' },
    { no: 'EMP-004', name: isJa ? '高橋 メイ' : 'Mei Takahashi', role: isJa ? 'レジ' : 'Cashier', img: '/images/staff_mei.jpg' },
    { no: 'EMP-005', name: isJa ? '鈴木 ハルキ' : 'Haruki Suzuki', role: isJa ? 'ジュニア' : 'Junior', img: '/images/staff_haruki.jpg' },
    { no: 'EMP-006', name: isJa ? '林 アオイ' : 'Aoi Hayashi', role: isJa ? 'ホール' : 'Hall', img: '/images/staff_aoi.jpg' },
  ];

  const jstNow = jstDt.toFormat('HH:mm:ss');
  const jstDate = jstDt.setLocale(isJa ? 'ja' : 'en').toFormat('yyyy/MM/dd (ccc)');

  return (
    <div className="min-h-screen relative bg-[#0B121B] text-white flex flex-col overflow-hidden">
      <img
        src="/images/tokyo_kiosk_terminal.jpg"
        alt="Store Terminal Backdrop"
        className="absolute inset-0 w-full h-full object-cover opacity-25 scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-br from-[#0B121B]/92 via-[#0F1E2E]/88 to-[#165E83]/60" />

      <header className="relative z-10 border-b border-white/10 bg-[#0E1722]/85 backdrop-blur-md px-4 sm:px-8 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link to="/"><KintaiLogo size={34} variant="light" /></Link>
          <span className="hidden md:inline-block px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#7CC4E0] text-xs font-bold">
            {currentStoreTitle} · {currentStore?.prefecture}
          </span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-[#D9482B] hover:bg-[#FF6347] text-white text-xs font-bold shadow cursor-pointer"
          >
            {t('kiosk.addStore')}
          </button>
          <LanguageSwitcher />
          <Link to="/app/dashboard" className="hidden sm:inline-block text-xs font-semibold text-[#7CC4E0] hover:text-white px-3 py-1.5 rounded-lg border border-white/15 hover:bg-white/10 transition-colors">
            {t('nav.dashboard')} →
          </Link>
          <Link to="/" className="text-xs font-semibold text-white/85 hover:text-white px-3 py-1.5 rounded-lg border border-white/15 hover:bg-white/10 transition-colors">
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
                  ? 'bg-white text-[#165E83] border-white shadow-md'
                  : 'bg-white/10 text-white/85 border-white/15 hover:bg-white/20'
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
          className="w-full rounded-[2rem] bg-[#141D28]/92 backdrop-blur-2xl border-2 border-white/15 shadow-[0_30px_80px_rgba(0,0,0,0.6)] overflow-hidden"
        >
          <div className="relative h-36 sm:h-40 overflow-hidden border-b border-white/10">
            <img
              src={storeCode.includes('shinjuku') ? '/images/japanese_izakaya_pos_twilight_1796879923652.jpg' : '/images/cafe_sakura_shibuya_hero_1796879921381.jpg'}
              alt={currentStoreTitle}
              className="w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0D2333]/95 via-[#165E83]/75 to-[#0E1722]/75" />
            <div className="absolute inset-0 p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
                  <span className="w-2 h-2 rounded-full bg-[#8FBF65]" />
                  {t('kiosk.badge')}
                </span>
                <h1 className="text-xl sm:text-2xl font-extrabold">{currentStoreTitle}</h1>
                <p className="text-xs text-white/80">{t('kiosk.subtitle')}</p>
              </div>
              <div className="px-4 py-2.5 rounded-2xl bg-black/35 backdrop-blur border border-white/20 text-right">
                <div className="text-[11px] text-white/75">{jstDate}</div>
                <div className="text-3xl font-extrabold font-mono tabular-nums tracking-tight">{jstNow}</div>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            {feedback && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`p-4 rounded-2xl border text-center font-bold text-sm ${
                  feedback.tone === 'ok'
                    ? 'bg-[#5E8B3A]/25 border-[#8FBF65] text-white'
                    : 'bg-[#C8102E]/25 border-[#FF5C75] text-white'
                }`}
              >
                {feedback.msg}
              </motion.div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {staffCards.map((st) => (
                <motion.button
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.97 }}
                  key={st.no}
                  type="button"
                  onClick={() => {
                    setEmployeeNo(st.no);
                    setFeedback(null);
                  }}
                  className={`p-3.5 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer ${
                    employeeNo === st.no
                      ? 'border-[#4BA3C7] bg-[#165E83]/35 shadow-lg ring-2 ring-[#4BA3C7]/45'
                      : 'border-white/10 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <img src={st.img} alt={st.name} className="w-16 h-16 rounded-full object-cover object-top ring-2 ring-white/25 shadow-md" />
                  <div className="text-center">
                    <div className="text-xs font-extrabold">{st.name}</div>
                    <div className="text-[11px] text-white/70">{st.role} · {st.no}</div>
                  </div>
                </motion.button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-stretch pt-5 border-t border-white/10">
              <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white/5 border border-white/10 p-4">
                <div className="flex items-center justify-between text-xs text-white/80">
                  <span>{t('kiosk.selected')}: <strong className="text-[#4BA3C7]">{employeeNo}</strong></span>
                  <code className="bg-white/10 px-2 py-0.5 rounded font-mono">{t('kiosk.demoPin')}</code>
                </div>
                <div
                  className={`py-4 text-center font-mono text-2xl tracking-[0.45em] rounded-2xl border shadow-inner transition-colors ${
                    pin.length >= 4
                      ? 'bg-[#2E6F40]/25 border-[#8FBF65] text-white'
                      : 'bg-black/45 border-white/15 text-white'
                  }`}
                >
                  {'•'.repeat(pin.length) || '----'}
                </div>
                <div className="text-[11px] font-bold text-center min-h-[16px] text-[#8FBF65]">
                  {pin.length >= 4 ? `✓ ${t('kiosk.pinReady')}` : ''}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => submitKiosk('CLOCK_IN')}
                    className="py-3.5 rounded-xl bg-gradient-to-r from-[#165E83] to-[#247BA0] text-white font-bold text-sm shadow-lg shadow-[#165E83]/35 cursor-pointer"
                  >
                    {t('clock.clockIn')}
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => submitKiosk('CLOCK_OUT')}
                    className="py-3.5 rounded-xl bg-gradient-to-r from-[#D9482B] to-[#FF6347] text-white font-bold text-sm shadow-lg shadow-[#D9482B]/35 cursor-pointer"
                  >
                    {t('clock.clockOut')}
                  </motion.button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 rounded-2xl bg-white/5 border border-white/10 p-4">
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
                    className="py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 font-mono text-lg font-bold cursor-pointer"
                  >
                    {k}
                  </motion.button>
                ))}
              </div>
            </div>

            {history.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-white/60">
                  {t('kiosk.recentPunches')}
                </div>
                {history.map((h) => (
                  <div key={h.id} className="text-xs text-white/85 flex items-center justify-between bg-white/5 px-3 py-1.5 rounded-lg">
                    <span>{isJa ? h.textJa : h.textEn}</span>
                    <span className="font-mono opacity-65">{h.time}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </main>

      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setAddOpen(false)}>
          <form
            onSubmit={handleRegisterStore}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[var(--surface)] text-[var(--sumi)] p-6 space-y-3 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <KintaiLogo size={30} />
              <span className="font-bold text-[var(--ai)]">{t('kiosk.addStore')}</span>
            </div>
            <input
              required
              placeholder={t('kiosk.storeNameEn')}
              value={newStore.nameEn}
              onChange={(e) => setNewStore({ ...newStore, nameEn: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-black/15"
            />
            <input
              placeholder={t('kiosk.storeNameJa')}
              value={newStore.nameJa}
              onChange={(e) => setNewStore({ ...newStore, nameJa: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-black/15"
            />
            <input
              placeholder={t('kiosk.storeCodeSlug')}
              value={newStore.code}
              onChange={(e) => setNewStore({ ...newStore, code: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-black/15 font-mono"
            />
            <select
              value={newStore.prefecture}
              onChange={(e) => setNewStore({ ...newStore, prefecture: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-black/15"
            >
              <option value="Tokyo">Tokyo</option>
              <option value="Osaka">Osaka</option>
              <option value="Fukuoka">Fukuoka</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 rounded-lg border border-black/15 cursor-pointer">
                {t('common.cancel')}
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[var(--ai)] text-white font-bold cursor-pointer">
                {t('kiosk.registerStoreBtn')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
