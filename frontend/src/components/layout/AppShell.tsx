import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Calendar,
  CheckSquare,
  Clock,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import { ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  logoutThunk,
  setActiveStoreId,
  setCommandPaletteOpen,
  setTheme,
  toggleSidebar,
  useAppDispatch,
  useAppSelector,
} from '../../app/store';
import { apiFetch, getApiBaseUrl, getAccessToken } from '../../lib/http';
import { KintaiLogo } from '../ui/KintaiLogo';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';

interface StoreOption {
  id: string;
  nameJa: string;
  nameEn: string;
  code: string;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAppSelector((s) => s.auth.user);
  const { theme, sidebarOpen, commandPaletteOpen, activeStoreId } = useAppSelector((s) => s.ui);
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [cmdQuery, setCmdQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    setScrolled(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        dispatch(setCommandPaletteOpen(!commandPaletteOpen));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandPaletteOpen, dispatch]);

  // Reset the filter when the palette closes so reopening starts fresh
  useEffect(() => {
    if (!commandPaletteOpen) setCmdQuery('');
  }, [commandPaletteOpen]);

  useEffect(() => {
    if (!user) {
      setStores([]);
      return;
    }
    let cancelled = false;
    apiFetch<{ data: StoreOption[] }>('/stores')
      .then((res) => {
        if (cancelled) return;
        setStores(res.data);
        const allowedIds = res.data.map((s) => s.id);
        if (!activeStoreId || !allowedIds.includes(activeStoreId)) {
          dispatch(setActiveStoreId(res.data[0]?.id ?? null));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, activeStoreId, dispatch]);

  useEffect(() => {
    if (!user) return;
    const refreshUnread = () => {
      apiFetch<{ data: { readAt: string | null }[] }>('/notifications?pageSize=20')
        .then((res) => {
          setUnreadCount(res.data.filter((n) => !n.readAt).length);
        })
        .catch(() => {});
    };
    refreshUnread();
    window.addEventListener('kf:notifications-changed', refreshUnread);

    let es: EventSource | null = null;
    const token = getAccessToken();
    if (token && typeof EventSource !== 'undefined') {
      es = new EventSource(`${getApiBaseUrl()}/notifications/stream?token=${encodeURIComponent(token)}`);
      es.addEventListener('notification', () => {
        setUnreadCount((c) => c + 1);
      });
    }
    return () => {
      window.removeEventListener('kf:notifications-changed', refreshUnread);
      es?.close();
    };
  }, [user]);

  const navItems = [
    { to: '/app/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/schedule', label: t('nav.schedule'), icon: Calendar, roles: ['OWNER', 'MANAGER'] },
    { to: '/app/my-shifts', label: t('nav.myShifts'), icon: Calendar, roles: ['STAFF'] },
    { to: '/app/clock', label: t('nav.clock'), icon: Clock, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/attendance', label: t('nav.attendance'), icon: CheckSquare, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/requests', label: t('nav.requests'), icon: FileText, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/employees', label: t('nav.employees'), icon: Users, roles: ['OWNER', 'MANAGER'] },
    { to: '/app/payroll', label: t('nav.payroll'), icon: Wallet, roles: ['OWNER', 'MANAGER'] },
    { to: '/app/compliance', label: t('nav.compliance'), icon: ShieldCheck, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/audit', label: t('nav.audit'), icon: FileText, roles: ['OWNER', 'MANAGER'] },
    { to: '/app/settings', label: t('nav.settings'), icon: Settings, roles: ['OWNER', 'MANAGER', 'STAFF'] },
  ].filter((item) => !user || item.roles.includes(user.role));

  const filteredCmd = navItems.filter((i) =>
    i.label.toLowerCase().includes(cmdQuery.toLowerCase()),
  );

  const jaLocale = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja');
  const fullName = [user?.nameSei, user?.nameMei].filter(Boolean).join(' ').trim();
  const displayName = user ? (jaLocale ? fullName : user.romaji?.trim() || fullName) : '';
  const initials = user ? `${user.nameSei.slice(0, 1)}${user.nameMei.slice(0, 1)}` : '';
  const roleLabel = user
    ? user.role === 'OWNER'
      ? t('dashboard.ownerTag')
      : user.role === 'MANAGER'
        ? t('dashboard.managerTag')
        : t('dashboard.staffTag')
    : '';

  return (
    <div className="min-h-screen flex flex-col kf-paper text-[var(--sumi)]">
      <div className="flex-1 flex min-w-0">
        {/* Desktop Sidebar */}
        <aside
          className={`kf-nav-glass hidden md:flex flex-col sticky top-0 h-screen border-r border-[var(--line)] transition-all duration-300 ${
            sidebarOpen ? 'w-64' : 'w-[78px]'
          }`}
        >
          <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--line)] shrink-0">
            <Link to="/" className="min-w-0">
              <KintaiLogo size={34} showText={sidebarOpen} />
            </Link>
            <button
              type="button"
              onClick={() => dispatch(toggleSidebar())}
              aria-label={t('common.toggleSidebar')}
              className="p-2 rounded-xl text-[var(--sumi-soft)] hover:bg-[var(--ai-tint)] hover:text-[var(--ai)] transition-colors cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label={t('common.mainNavigation')}>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors duration-200 ${
                      isActive
                        ? 'text-white'
                        : 'text-[var(--sumi)]/78 hover:bg-[var(--ai-tint)] hover:text-[var(--ai)]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span
                          aria-hidden
                          className="kf-nav-pill absolute inset-0 rounded-xl bg-gradient-to-r from-[#165E83] to-[#2A86AE] shadow-[0_10px_22px_-12px_rgba(22,94,131,0.8)]"
                        />
                      )}
                      {isActive && (
                        <span
                          aria-hidden
                          className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-[#F2A28F] z-10"
                        />
                      )}
                      <Icon
                        className={`relative z-10 w-4 h-4 shrink-0 transition-transform duration-200 ${
                          isActive ? 'text-white scale-110' : 'text-[var(--ai)]/80'
                        }`}
                      />
                      {sidebarOpen && <span className="relative z-10 truncate">{item.label}</span>}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {sidebarOpen && user && (
            <div className="mx-3 mb-2 p-3 rounded-2xl bg-gradient-to-br from-[var(--washi)] to-[var(--ai-tint)] border border-[var(--line)] flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#165E83] to-[#2A86AE] text-white text-xs font-extrabold flex items-center justify-center shrink-0 shadow-sm">
                {initials}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{displayName}</div>
                <div className="text-[10px] font-semibold text-[var(--ai)] truncate">{roleLabel}</div>
              </div>
            </div>
          )}

          <div className="p-3 border-t border-[var(--line)]">
            <button
              type="button"
              onClick={async () => {
                await dispatch(logoutThunk());
                dispatch(setActiveStoreId(null));
                navigate('/login');
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-[var(--kurenai)] hover:bg-[var(--kurenai-tint)] transition-colors cursor-pointer ${
                sidebarOpen ? '' : 'justify-center'
              }`}
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {sidebarOpen && <span>{t('nav.logout')}</span>}
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
          <header
            className={`kf-nav-glass relative sticky top-0 z-30 h-16 px-3 sm:px-6 flex items-center justify-between gap-3 border-b transition-all duration-300 ${
              scrolled
                ? 'kf-nav-glass-strong border-[var(--line)] shadow-[0_16px_40px_-24px_rgba(15,71,99,0.45)]'
                : 'border-[var(--line)]/70'
            }`}
          >
            <span
              aria-hidden
              className={`kf-hairline-tricolor pointer-events-none absolute bottom-[-1px] left-0 right-0 h-[2px] transition-opacity duration-500 ${
                scrolled ? 'opacity-90' : 'opacity-0'
              }`}
            />
            <div className="flex items-center gap-2 min-w-0">
              {stores.length > 0 && (
                <div className="flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)]/80 pl-2.5 pr-1 py-1.5 shadow-[var(--shadow-sm)]">
                  <MapPin className="w-3.5 h-3.5 text-[var(--shu)] shrink-0" />
                  <select
                    aria-label={t('common.storeSelector')}
                    value={activeStoreId || stores[0].id}
                    onChange={(e) => dispatch(setActiveStoreId(e.target.value))}
                    className="text-xs sm:text-sm px-1 py-0.5 bg-transparent font-semibold outline-none max-w-[150px] sm:max-w-none cursor-pointer"
                  >
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {i18n.language.startsWith('ja') ? s.nameJa : s.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <button
                type="button"
                onClick={() => dispatch(setCommandPaletteOpen(true))}
                className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface)]/80 text-xs font-medium text-[var(--sumi-soft)] hover:text-[var(--ai)] hover:border-[var(--ai)]/30 transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--washi)] border border-[var(--line)]">Ctrl+K</kbd>
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <LanguageSwitcher />

              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.92, rotate: -12 }}
                type="button"
                onClick={() => dispatch(setTheme(theme === 'dark' ? 'light' : 'dark'))}
                aria-label={t('common.toggleTheme')}
                className="grid place-items-center w-9 h-9 rounded-xl border border-[var(--line)] bg-[var(--surface)]/80 text-[var(--sumi-soft)] hover:text-[var(--ai)] hover:border-[var(--ai)]/30 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </motion.button>

              <Link
                to="/app/notifications"
                aria-label={t('nav.notifications')}
                className="relative grid place-items-center w-9 h-9 rounded-xl border border-[var(--line)] bg-[var(--surface)]/80 text-[var(--sumi-soft)] hover:text-[var(--ai)] hover:border-[var(--ai)]/30 hover:-translate-y-0.5 transition-all"
              >
                <Bell className="w-4 h-4" />
                <AnimatePresence>
                  {unreadCount > 0 && (
                    <motion.span
                      key={unreadCount}
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.4, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                      className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 grid place-items-center text-[10px] rounded-full bg-[var(--shu)] text-white font-bold shadow-sm"
                    >
                      {unreadCount}
                    </motion.span>
                  )}
                </AnimatePresence>
              </Link>

              {user && (
                <div className="hidden sm:flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border border-[var(--line)] bg-[var(--surface)]/80">
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#165E83] to-[#2A86AE] text-white text-[10px] font-extrabold flex items-center justify-center">
                    {initials}
                  </span>
                  <div className="leading-tight">
                    <div className="text-[11px] font-bold">{displayName}</div>
                    <div className="text-[10px] font-semibold text-[var(--ai)]">{roleLabel}</div>
                  </div>
                </div>
              )}
            </div>
          </header>

          <motion.main
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0 max-w-[1440px] w-full mx-auto"
          >
            {children}
          </motion.main>

          <footer className="px-6 py-4 border-t border-[var(--line)] text-[11px] text-[var(--sumi-soft)]/80 text-center">
            {t('app.legalNotice')}
          </footer>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav className="kf-nav-glass md:hidden fixed bottom-0 inset-x-0 h-16 border-t border-[var(--line)] flex items-center justify-around px-2 z-40 shadow-[0_-12px_32px_-18px_rgba(15,71,99,0.35)]">
        {[
          { to: '/app/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
          {
            to: user?.role === 'STAFF' ? '/app/my-shifts' : '/app/schedule',
            label: user?.role === 'STAFF' ? t('nav.myShifts') : t('nav.schedule'),
            icon: Calendar,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 text-[10px] font-semibold px-2 py-1 rounded-lg transition-colors ${
                  isActive ? 'text-[var(--ai)]' : 'text-[var(--sumi-soft)]'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
        <NavLink
          to="/app/clock"
          className="w-14 h-14 -mt-6 rounded-2xl bg-gradient-to-br from-[#F0704F] to-[#D9482B] text-white flex items-center justify-center shadow-[0_14px_28px_-10px_rgba(217,72,43,0.75)] ring-4 ring-[var(--washi)] transition-transform duration-200 hover:scale-105 active:scale-95"
          aria-label={t('nav.clock')}
        >
          <Clock className="w-6 h-6" />
        </NavLink>
        {[
          { to: '/app/requests', label: t('nav.requests'), icon: FileText },
          { to: '/app/settings', label: t('nav.settings'), icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 text-[10px] font-semibold px-2 py-1 rounded-lg transition-colors ${
                  isActive ? 'text-[var(--ai)]' : 'text-[var(--sumi-soft)]'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Command Palette (Ctrl/Cmd+K) */}
      <AnimatePresence>
        {commandPaletteOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-[#0F1B26]/45 backdrop-blur-sm z-50 flex items-start justify-center pt-20 sm:pt-24 p-4"
            onClick={() => dispatch(setCommandPaletteOpen(false))}
          >
            <motion.div
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="w-full max-w-lg rounded-2xl bg-[var(--surface)] border border-[var(--line)] shadow-[0_32px_80px_-24px_rgba(15,71,99,0.5)] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--line)] bg-[var(--surface-soft)]">
                <Search className="w-4 h-4 text-[var(--ai)] shrink-0" />
                <input
                  autoFocus
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  placeholder={t('common.search')}
                  className="w-full text-sm bg-transparent outline-none font-medium"
                />
              </div>
              <div className="max-h-80 overflow-y-auto p-2 space-y-1">
                {filteredCmd.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-[var(--sumi-soft)]">
                    {t('common.empty')}
                  </div>
                ) : (
                  filteredCmd.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.to}
                        type="button"
                        onClick={() => {
                          navigate(item.to);
                          dispatch(setCommandPaletteOpen(false));
                        }}
                        style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
                        className="kf-row-in w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-left text-[var(--sumi)] hover:bg-[var(--ai-tint)] hover:text-[var(--ai)] hover:translate-x-0.5 transition-all cursor-pointer"
                      >
                        <span className="w-7 h-7 rounded-lg bg-[var(--ai-tint)] text-[var(--ai)] grid place-items-center shrink-0">
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
