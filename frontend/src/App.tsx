import { Component, ErrorInfo, lazy, ReactNode, Suspense } from 'react';
import { Provider } from 'react-redux';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import './app/i18n';
import { Role, store, useAppSelector } from './app/store';
import { AppShell } from './components/layout/AppShell';
import { ForbiddenPage, LoginPage, NotFoundPage, RegisterPage } from './pages/AuthPages';
import { LandingPage } from './pages/LandingPage';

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
          <p className="text-sm font-semibold">Something went wrong.</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-3 px-4 py-2 rounded-lg bg-[var(--ai)] text-white text-xs"
          >
            Retry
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
  return <div className="p-8 text-sm opacity-60 animate-pulse">Loading...</div>;
}

export function App() {
  return (
    <Provider store={store}>
      <ErrorBoundary>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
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
              <Route path="/app/payroll" element={<PrivateRoute><LazyPayroll /></PrivateRoute>} />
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
        </BrowserRouter>
      </ErrorBoundary>
    </Provider>
  );
}
