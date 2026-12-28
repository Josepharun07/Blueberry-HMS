import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Login } from './pages/Login';
import { AuthCallback } from './pages/AuthCallback';
import { Layout } from './components/layout/Layout';
import { useAuthStore } from './lib/store/authStore';
import { apiFetch } from './lib/api/http';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { PageSkeleton } from './components/common/PageSkeleton';

const Dashboard = lazy(() => import('./pages/Dashboard').then((module) => ({ default: module.Dashboard })));
const Bookings = lazy(() => import('./pages/Bookings').then((module) => ({ default: module.Bookings })));
const Rooms = lazy(() => import('./pages/Rooms').then((module) => ({ default: module.Rooms })));
const Guests = lazy(() => import('./pages/Guests').then((module) => ({ default: module.Guests })));
const Housekeeping = lazy(() => import('./pages/Housekeeping').then((module) => ({ default: module.Housekeeping })));
const ReservationDetail = lazy(() => import('./pages/ReservationDetail').then((module) => ({ default: module.ReservationDetail })));
const CalendarPage = lazy(() => import('./pages/CalendarPage').then((module) => ({ default: module.CalendarPage })));
const CheckInOut = lazy(() => import('./pages/CheckInOut').then((module) => ({ default: module.CheckInOut })));
const PaymentsPage = lazy(() => import('./pages/PaymentsPage').then((module) => ({ default: module.PaymentsPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((module) => ({ default: module.NotificationsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const PosPage = lazy(() => import('./pages/PosPage').then((module) => ({ default: module.PosPage })));
const KdsPage = lazy(() => import('./pages/KdsPage').then((module) => ({ default: module.KdsPage })));
const SpaPage = lazy(() => import('./pages/SpaPage').then((module) => ({ default: module.SpaPage })));
const ActivitiesPage = lazy(() => import('./pages/ActivitiesPage').then((module) => ({ default: module.ActivitiesPage })));
const NightAuditPage = lazy(() => import('./pages/NightAuditPage').then((module) => ({ default: module.NightAuditPage })));
const PurchasingPage = lazy(() => import('./pages/PurchasingPage').then((module) => ({ default: module.PurchasingPage })));
const SearchPage = lazy(() => import('./pages/SearchPage').then((module) => ({ default: module.SearchPage })));
const InsightsPage = lazy(() => import('./pages/InsightsPage').then((module) => ({ default: module.InsightsPage })));
const GuestSitePage = lazy(() => import('./pages/GuestSitePage').then((module) => ({ default: module.GuestSitePage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 15_000,
    },
  },
});

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const setSession = useAuthStore((s) => s.setSession);
  const [ready, setReady] = useState(isAuthenticated);

  useEffect(() => {
    if (isAuthenticated) {
      setReady(true);
      return;
    }
    let cancelled = false;
    apiFetch('/api/v1/auth/me')
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        if (!cancelled) setSession(data.user, data.csrfToken);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, setSession]);

  if (!ready) return <PageSkeleton variant="shell" label="Checking the staff session" />;
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Suspense fallback={<PageSkeleton variant="shell" label="Opening the page" />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route
                element={
                  <PrivateRoute>
                    <Layout />
                  </PrivateRoute>
                }
              >
                <Route path="/" element={<Dashboard />} />
                <Route path="/reservations" element={<Bookings />} />
                <Route path="/reservations/:id" element={<ReservationDetail />} />
                <Route path="/bookings" element={<Navigate to="/reservations" replace />} />
                <Route path="/rooms" element={<Rooms />} />
                <Route path="/guests" element={<Guests />} />
                <Route path="/housekeeping" element={<Housekeeping />} />
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/check-in" element={<CheckInOut />} />
                <Route path="/payments" element={<PaymentsPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/pos" element={<PosPage />} />
                <Route path="/kds" element={<KdsPage />} />
                <Route path="/spa" element={<SpaPage />} />
                <Route path="/activities" element={<ActivitiesPage />} />
                <Route path="/night-audit" element={<NightAuditPage />} />
                <Route path="/purchasing" element={<PurchasingPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/insights" element={<InsightsPage />} />
                <Route path="/guest-site" element={<GuestSitePage />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
