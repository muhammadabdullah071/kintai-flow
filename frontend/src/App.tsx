import { Component, ErrorInfo, lazy, ReactNode, Suspense, useEffect, useState } from 'react';
import { Provider } from 'react-redux';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import i18n from './app/i18n';
import {
  fetchProfileThunk,
  Role,
  store,
  useAppDispatch,
  useAppSelector,
} from './app/store';
import { AppShell } from './components/layout/AppShell';
import { ForbiddenPage, GoogleCallbackPage, LoginPage, NotFoundPage, RegisterPage } from './pages/AuthPages';
import { LandingPage } from './pages/LandingPage';
import { refreshAccessToken } from './lib/http';

const LazyAbout = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.AboutPage })));
const LazyDashboard = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const LazySchedule = lazy(() => import('./pages/SchedulePage').then((m) => ({ default: m.SchedulePage })));
const LazyClock = lazy(() => import('./pages/ClockAndKioskPages').then((m) => ({ default: m.ClockPage })));
const LazyKiosk = lazy(() => import('./pages/ClockAndKioskPages').then((m) => ({ default: m.KioskPage })));
const LazyAttendance = lazy(() =>
  import('./pages/AttendanceAndRequestsPages').then((m) => ({ default: m.AttendancePage })),
);
const LazyRequests = lazy(() =>
  import('./pages/AttendanceAndRequestsPages').then((m) => ({ default: m.RequestsPage })),
);
const LazyEmployees = lazy(() =>
  import('./pages/CoreOperationsPages').then((m) => ({ default: m.EmployeesPage })),
);
const LazyPayroll = lazy(() =>
  import('./pages/CoreOperationsPages').then((m) => ({ default: m.PayrollPage })),
);
const LazyCompliance = lazy(() =>
  import('./pages/CoreOperationsPages').then((m) => ({ default: m.CompliancePage })),
);
const LazyAudit = lazy(() =>
  import('./pages/CoreOperationsPages').then((m) => ({ default: m.AuditPage })),
);
const LazyMyShifts = lazy(() =>
  import('./pages/CoreOperationsPages').then((m) => ({ default: m.MyShiftsPage })),
);
const LazyNotifications = lazy(() =>
  import('./pages/CoreOperationsPages').then((m) => ({ default: m.NotificationsPage })),
);
const LazySettings = lazy(() =>
  import('./pages/CoreOperationsPages').then((m) => ({ default: m.SettingsPage })),
);

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Error boundary catches render errors without blank screens
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 text-center">
          <p className="text-sm font-semibold">{i18n.t('common.errorGeneric')}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-3 px-4 py-2 rounded-lg bg-[var(--ai)] text-white text-xs"
          >
            {i18n.t('common.retry')}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function PrivateRoute({ children }: { children: ReactNode }) {
  const user = useAppSelector((s) => s.auth.user);
  const location = useLocation();
  if (!user) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  return <AppShell>{children}</AppShell>;
}

function RoleRoute({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const user = useAppSelector((s) => s.auth.user);
  if (!user || !roles.includes(user.role)) {
    return <ForbiddenPage />;
  }
  return <>{children}</>;
}

function RouteFallback() {
  return <div className="p-8 text-sm opacity-60 animate-pulse">{i18n.t('common.loading')}</div>;
}

function ScrollToTop() {
  const location = useLocation();
  useEffect(() => {
    if ((location.state as { scrollTo?: string } | null)?.scrollTo) return;
    window.scrollTo(0, 0);
  }, [location.key, location.state]);
  return null;
}

if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual';
}

function AuthBootstrap({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const location = useLocation();
  const [ready, setReady] = useState(false);
  const needsAuth = location.pathname.startsWith('/app');

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!user) {
        const token = await refreshAccessToken();
        if (token && alive) {
          try {
            await dispatch(fetchProfileThunk()).unwrap();
          } catch {
            // No valid session; login page will be shown.
          }
        }
      }
      if (alive) setReady(true);
    })();
    return () => {
      alive = false;
    };
    // Runs once on app load to restore the session from the refresh cookie.
  }, []);

  if (!ready && needsAuth) return <RouteFallback />;
  return <>{children}</>;
}

function ThemeController({ children }: { children: ReactNode }) {
  const theme = useAppSelector((s) => s.ui.theme);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const isDark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
    };
    apply();
    if (theme === 'system') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
  }, [theme]);

  return <>{children}</>;
}

export function App() {
  return (
    <Provider store={store}>
      <ThemeController>
      <ErrorBoundary>
        <BrowserRouter>
          <ScrollToTop />
          <AuthBootstrap>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/auth/google/callback" element={<GoogleCallbackPage />} />
              <Route path="/demo" element={<LoginPage />} />
              <Route path="/about" element={<LazyAbout />} />
              <Route path="/kiosk/:storeCode" element={<LazyKiosk />} />

              <Route path="/app/dashboard" element={<PrivateRoute><LazyDashboard /></PrivateRoute>} />
              <Route
                path="/app/schedule"
                element={
                  <PrivateRoute>
                    <RoleRoute roles={['OWNER', 'MANAGER']}>
                      <LazySchedule />
                    </RoleRoute>
                  </PrivateRoute>
                }
              />
              <Route path="/app/my-shifts" element={<PrivateRoute><LazyMyShifts /></PrivateRoute>} />
              <Route path="/app/clock" element={<PrivateRoute><LazyClock /></PrivateRoute>} />
              <Route path="/app/attendance" element={<PrivateRoute><LazyAttendance /></PrivateRoute>} />
              <Route path="/app/requests" element={<PrivateRoute><LazyRequests /></PrivateRoute>} />
              <Route
                path="/app/employees"
                element={
                  <PrivateRoute>
                    <RoleRoute roles={['OWNER', 'MANAGER']}>
                      <LazyEmployees />
                    </RoleRoute>
                  </PrivateRoute>
                }
              />
              <Route
                path="/app/payroll"
                element={
                  <PrivateRoute>
                    <RoleRoute roles={['OWNER', 'MANAGER']}>
                      <LazyPayroll />
                    </RoleRoute>
                  </PrivateRoute>
                }
              />
              <Route path="/app/compliance" element={<PrivateRoute><LazyCompliance /></PrivateRoute>} />
              <Route
                path="/app/audit"
                element={
                  <PrivateRoute>
                    <RoleRoute roles={['OWNER', 'MANAGER']}>
                      <LazyAudit />
                    </RoleRoute>
                  </PrivateRoute>
                }
              />
              <Route path="/app/notifications" element={<PrivateRoute><LazyNotifications /></PrivateRoute>} />
              <Route path="/app/settings" element={<PrivateRoute><LazySettings /></PrivateRoute>} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
          </AuthBootstrap>
        </BrowserRouter>
      </ErrorBoundary>
      </ThemeController>
    </Provider>
  );
}
