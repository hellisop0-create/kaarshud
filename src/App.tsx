import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { MarketplaceProvider } from './context/MarketplaceContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { CardSkeleton } from './components/common/Feedback';
import { LocaleProvider } from './context/LocaleContext';

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const AuthPage = lazy(() =>
  import('./pages/auth/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const ApplyProPage = lazy(() =>
  import('./pages/auth/ApplyProPage').then((m) => ({ default: m.ApplyProPage }))
);
const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage }))
);
const JobViewPage = lazy(() =>
  import('./pages/JobViewPage').then((m) => ({ default: m.JobViewPage }))
);
const ProfessionalPublicProfilePage = lazy(() =>
  import('./pages/ProfessionalPublicProfilePage').then((m) => ({
    default: m.ProfessionalPublicProfilePage,
  }))
);
const CustomerDashboardPage = lazy(() =>
  import('./pages/customer/CustomerDashboardPage').then((m) => ({
    default: m.CustomerDashboardPage,
  }))
);
const PostJobPage = lazy(() =>
  import('./pages/customer/PostJobPage').then((m) => ({ default: m.PostJobPage }))
);
const ProfessionalDashboardPage = lazy(() =>
  import('./pages/professional/ProfessionalDashboardPage').then((m) => ({
    default: m.ProfessionalDashboardPage,
  }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  }))
);
const ChatsPage = lazy(() =>
  import('./pages/ChatsPage').then((m) => ({ default: m.ChatsPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const InfoPage = lazy(() => import('./pages/InfoPage').then((m) => ({ default: m.InfoPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

function RouteFallback() {
  return (
    <div className="max-w-[1100px] mx-auto px-4 py-12">
      <CardSkeleton rows={5} />
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);

  return null;
}

// Give every clickable control immediate feedback, including small synchronous
// actions that otherwise look like the click did not register.
function GlobalClickFeedback() {
  const { pathname } = useLocation();

  useEffect(() => {
    document.querySelectorAll<HTMLElement>('[data-persist-loading="true"]').forEach((control) => {
      control.removeAttribute('data-persist-loading');
      control.removeAttribute('aria-busy');
    });
  }, [pathname]);

  useEffect(() => {
    const timers = new WeakMap<HTMLElement, number>();
    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const control = target?.closest<HTMLElement>('button, a[role="button"], [data-loading-button="true"]');
      if (!control || control.hasAttribute('disabled') || control.getAttribute('aria-busy') === 'true') return;
      // Dropdown triggers/options are controls for choosing a value, not action
      // buttons. They must open/select immediately without the global loader.
      if (control.closest('.bc-dropdown') || control.getAttribute('role') === 'option') return;

      control.setAttribute('aria-busy', 'true');
      const isNavigation = control.matches('a[href]');
      if (isNavigation) {
        control.setAttribute('data-persist-loading', 'true');
        return;
      }
      const previousTimer = timers.get(control);
      if (previousTimer) window.clearTimeout(previousTimer);
      const timer = window.setTimeout(() => {
        // Long-running actions manage their own aria-busy state; only clear the
        // short global acknowledgement if the control was not updated by React.
        if (!control.hasAttribute('data-persist-loading')) control.removeAttribute('aria-busy');
        timers.delete(control);
      }, 900);
      timers.set(control, timer);
    };

    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, []);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <LocaleProvider>
       <ThemeProvider>
        <AuthProvider>
          <MarketplaceProvider>
            <BrowserRouter>
              <ScrollToTop />
              <GlobalClickFeedback />
              <AppShell>
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/signup" element={<RegisterPage />} />
                    <Route path="/apply-pro" element={<ApplyProPage />} />
                    <Route path="/auth" element={<AuthPage />} />
                    <Route path="/explore" element={<ExplorePage />} />
                    <Route path="/jobs/:jobId" element={<ProtectedRoute><JobViewPage /></ProtectedRoute>} />
                    <Route
                      path="/professionals/:profId"
                      element={<ProfessionalPublicProfilePage />}
                    />

                    <Route
                      path="/customer"
                      element={
                        <ProtectedRoute allowedRoles={['customer', 'admin']}>
                          <CustomerDashboardPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/customer/post-job"
                      element={
                        <ProtectedRoute allowedRoles={['customer', 'admin']}>
                          <PostJobPage />
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/professional"
                      element={
                        <ProtectedRoute allowedRoles={['professional', 'admin']}>
                          <ProfessionalDashboardPage defaultSection="overview" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/professional/jobs"
                      element={
                        <ProtectedRoute allowedRoles={['professional', 'admin']}>
                          <ProfessionalDashboardPage defaultSection="jobs" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/professional/bookings"
                      element={
                        <ProtectedRoute allowedRoles={['professional', 'admin']}>
                          <ProfessionalDashboardPage defaultSection="bookings" />
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/admin"
                      element={
                        <ProtectedRoute allowedRoles={['admin']}>
                          <AdminDashboardPage />
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/chats"
                      element={
                        <ProtectedRoute>
                          <ChatsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/profile"
                      element={
                        <ProtectedRoute>
                          <ProfilePage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/settings"
                      element={
                        <ProtectedRoute>
                          <SettingsPage />
                        </ProtectedRoute>
                      }
                    />

                    <Route path="/terms" element={<InfoPage type="terms" />} />
                    <Route path="/privacy" element={<InfoPage type="privacy" />} />
                    <Route path="/refunds" element={<InfoPage type="refunds" />} />
                    <Route path="/support" element={<InfoPage type="support" />} />
                    <Route path="/report" element={<InfoPage type="report" />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </AppShell>
            </BrowserRouter>
          </MarketplaceProvider>
        </AuthProvider>
       </ThemeProvider>
      </LocaleProvider>
    </ErrorBoundary>
  );
}
