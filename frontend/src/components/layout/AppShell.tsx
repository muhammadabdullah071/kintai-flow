import { motion } from 'framer-motion';
import {
  Bell,
  Calendar,
  CheckSquare,
  Clock,
  FileText,
  LayoutDashboard,
  LogOut,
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

  useEffect(() => {
    const root = document.documentElement;
    const isDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', isDark);
  }, [theme]);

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

  useEffect(() => {
    if (!user) return;
    apiFetch<{ data: StoreOption[] }>('/stores')
      .then((res) => {
        setStores(res.data);
        if (!activeStoreId && res.data[0]) {
          dispatch(setActiveStoreId(res.data[0].id));
        }
      })
      .catch(() => {});

    apiFetch<{ data: { readAt: string | null }[] }>('/notifications?pageSize=20')
      .then((res) => {
        setUnreadCount(res.data.filter((n) => !n.readAt).length);
      })
      .catch(() => {});

    // SSE real-time notifications
    const token = getAccessToken();
    if (!token || typeof EventSource === 'undefined') return;
    const es = new EventSource(`${getApiBaseUrl()}/notifications/stream?token=${encodeURIComponent(token)}`);
    es.addEventListener('notification', () => {
      setUnreadCount((c) => c + 1);
    });
    return () => es.close();
  }, [user, activeStoreId, dispatch]);

  const navItems = [
    { to: '/app/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/schedule', label: t('nav.schedule'), icon: Calendar, roles: ['OWNER', 'MANAGER'] },
    { to: '/app/my-shifts', label: t('nav.myShifts'), icon: Calendar, roles: ['STAFF'] },
    { to: '/app/clock', label: t('nav.clock'), icon: Clock, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/attendance', label: t('nav.attendance'), icon: CheckSquare, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/requests', label: t('nav.requests'), icon: FileText, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/employees', label: t('nav.employees'), icon: Users, roles: ['OWNER', 'MANAGER'] },
    { to: '/app/payroll', label: t('nav.payroll'), icon: Wallet, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/compliance', label: t('nav.compliance'), icon: ShieldCheck, roles: ['OWNER', 'MANAGER', 'STAFF'] },
    { to: '/app/audit', label: t('nav.audit'), icon: FileText, roles: ['OWNER', 'MANAGER'] },
    { to: '/app/settings', label: t('nav.settings'), icon: Settings, roles: ['OWNER', 'MANAGER', 'STAFF'] },
  ].filter((item) => !user || item.roles.includes(user.role));

  const filteredCmd = navItems.filter((i) =>
    i.label.toLowerCase().includes(cmdQuery.toLowerCase()),
  );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--washi)] text-[var(--sumi)]">
      {/* Demo Environment Banner */}
      <div className="bg-[var(--ai)] text-white text-xs py-1.5 px-4 text-center font-medium">
        {t('app.demoBanner')}
      </div>

      <div className="flex-1 flex min-w-0">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden md:flex flex-col border-r border-black/10 dark:border-white/10 bg-[var(--surface)] transition-all ${
            sidebarOpen ? 'w-60' : 'w-16'
          }`}
        >
          <div className="p-4 flex items-center justify-between border-b border-black/10 dark:border-white/10">
            <Link to="/" className="min-w-0">
              <KintaiLogo size={32} showText={sidebarOpen} />
            </Link>
            <button
              type="button"
              onClick={() => dispatch(toggleSidebar())}
              aria-label="Toggle sidebar"
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[var(--ai)] text-white'
                        : 'hover:bg-black/5 dark:hover:bg-white/5'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {sidebarOpen && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </nav>

          <div className="p-3 border-t border-black/10 dark:border-white/10">
            <button
              type="button"
              onClick={async () => {
                await dispatch(logoutThunk());
                navigate('/login');
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-[var(--kurenai)] hover:bg-black/5 dark:hover:bg-white/5"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {sidebarOpen && <span>{t('nav.logout')}</span>}
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
          <header className="h-14 border-b border-black/10 dark:border-white/10 bg-[var(--surface)] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              {stores.length > 0 && (
                <select
                  aria-label="Store selector"
                  value={activeStoreId || stores[0].id}
                  onChange={(e) => dispatch(setActiveStoreId(e.target.value))}
                  className="text-xs sm:text-sm px-2.5 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent font-medium"
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {i18n.language.startsWith('ja') ? s.nameJa : s.nameEn}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => dispatch(setCommandPaletteOpen(true))}
                className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 text-xs opacity-75 hover:opacity-100"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Ctrl+K</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <LanguageSwitcher />

              <button
                type="button"
                onClick={() => dispatch(setTheme(theme === 'dark' ? 'light' : 'dark'))}
                aria-label="Toggle theme"
                className="p-2 rounded-lg border border-black/10 dark:border-white/10"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <Link
                to="/app/notifications"
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-black/10 dark:border-white/10"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 text-[10px] rounded-full bg-[var(--shu)] text-white font-bold">
                    {unreadCount}
                  </span>
                )}
              </Link>

              {user && (
                <div className="hidden sm:flex items-center gap-2 pl-2 text-xs">
                  <span className="font-semibold">
                    {(i18n.resolvedLanguage || i18n.language || 'en').startsWith('ja')
                      ? `${user.nameSei} ${user.nameMei}`
                      : user.romaji || `${user.nameSei} ${user.nameMei}`}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--ai)]/10 text-[var(--ai)] font-bold">
                    {user.role === 'OWNER'
                      ? t('dashboard.ownerTag')
                      : user.role === 'MANAGER'
                        ? t('dashboard.managerTag')
                        : t('dashboard.staffTag')}
                  </span>
                </div>
              )}
            </div>
          </header>

          <motion.main
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="flex-1 p-4 sm:p-6 min-w-0 max-w-7xl w-full mx-auto"
          >
            {children}
          </motion.main>

          <footer className="px-6 py-3 border-t border-black/10 dark:border-white/10 text-xs opacity-70 text-center">
            {t('app.legalNotice')}
          </footer>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 h-16 bg-[var(--surface)] border-t border-black/10 dark:border-white/10 flex items-center justify-around px-2 z-40">
        <NavLink to="/app/dashboard" className="flex flex-col items-center text-[11px] gap-0.5">
          <LayoutDashboard className="w-5 h-5" />
          <span>{t('nav.dashboard')}</span>
        </NavLink>
        <NavLink to={user?.role === 'STAFF' ? '/app/my-shifts' : '/app/schedule'} className="flex flex-col items-center text-[11px] gap-0.5">
          <Calendar className="w-5 h-5" />
          <span>{t('nav.schedule')}</span>
        </NavLink>
        <NavLink
          to="/app/clock"
          className="w-12 h-12 -mt-5 rounded-full bg-[var(--shu)] text-white flex items-center justify-center shadow-lg"
          aria-label={t('nav.clock')}
        >
          <Clock className="w-6 h-6" />
        </NavLink>
        <NavLink to="/app/requests" className="flex flex-col items-center text-[11px] gap-0.5">
          <FileText className="w-5 h-5" />
          <span>{t('nav.requests')}</span>
        </NavLink>
        <NavLink to="/app/settings" className="flex flex-col items-center text-[11px] gap-0.5">
          <Settings className="w-5 h-5" />
          <span>{t('nav.settings')}</span>
        </NavLink>
      </nav>

      {/* Command Palette (Ctrl/Cmd+K) */}
      {commandPaletteOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-start justify-center pt-20 p-4"
          onClick={() => dispatch(setCommandPaletteOpen(false))}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-black/15 dark:border-white/15 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              value={cmdQuery}
              onChange={(e) => setCmdQuery(e.target.value)}
              placeholder={t('common.search')}
              className="w-full px-4 py-3 text-sm bg-transparent border-b border-black/10 dark:border-white/10 outline-none"
            />
            <div className="max-h-72 overflow-y-auto p-2 space-y-1">
              {filteredCmd.map((item) => (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => {
                    navigate(item.to);
                    dispatch(setCommandPaletteOpen(false));
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-[var(--ai)] hover:text-white transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
