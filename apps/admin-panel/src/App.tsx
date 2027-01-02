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
import { RequireRole } from './components/common/RequireRole';
import { canManage, canManageStaff, canUseDesk, canUseKitchen, canUseRestaurant, canUseRooms } from './lib/roles';
import { OfflineBanner } from './components/common/OfflineBanner';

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
const PosOrderPage = lazy(() => import('./pages/PosOrderPage').then((module) => ({ default: module.PosOrderPage })));
const KdsPage = lazy(() => import('./pages/KdsPage').then((module) => ({ default: module.KdsPage })));
const NightAuditPage = lazy(() => import('./pages/NightAuditPage').then((module) => ({ default: module.NightAuditPage })));
const PurchasingPage = lazy(() => import('./pages/PurchasingPage').then((module) => ({ default: module.PurchasingPage })));
const SearchPage = lazy(() => import('./pages/SearchPage').then((module) => ({ default: module.SearchPage })));
const InsightsPage = lazy(() => import('./pages/InsightsPage').then((module) => ({ default: module.InsightsPage })));
const NotFoundPage = lazy(() => import('./pages/ErrorPages').then((module) => ({ default: module.NotFoundPage })));
const GuestSitePage = lazy(() => import('./pages/GuestSitePage').then((module) => ({ default: module.GuestSitePage })));
const Staff = lazy(() => import('./pages/Staff').then((module) => ({ default: module.Staff })));
const StaffInvite = lazy(() => import('./pages/StaffInvite').then((module) => ({ default: module.StaffInvite })));
const SignagePage = lazy(() => import('./pages/SignagePage').then((module) => ({ default: module.SignagePage })));
const DisplayPlayerPage = lazy(() => import('./pages/DisplayPlayerPage').then((module) => ({ default: module.DisplayPlayerPage })));
const MailPage = lazy(() => import('./pages/MailPage').then((module) => ({ default: module.MailPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 15_000,
    },
  },
});

function RequireRestaurant({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = useAuthStore((s) => s.user);
  if (!canUseRestaurant(user?.role, user?.canEditDiningTables)) return <RequireRole allow={() => false}>{children}</RequireRole>;
  return <>{children}</>;
}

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
      <OfflineBanner />
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Suspense fallback={<PageSkeleton variant="shell" label="Opening the page" />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/display/:slug" element={<DisplayPlayerPage />} />
              <Route
                element={
                  <PrivateRoute>
                    <Layout />
                  </PrivateRoute>
                }
              >
                <Route path="/" element={<Dashboard />} />
                <Route path="/reservations" element={<RequireRole allow={canUseDesk}><Bookings /></RequireRole>} />
                <Route path="/reservations/:id" element={<RequireRole allow={canUseDesk}><ReservationDetail /></RequireRole>} />
                <Route path="/bookings" element={<Navigate to="/reservations" replace />} />
                <Route path="/rooms" element={<RequireRole allow={canUseRooms}><Rooms /></RequireRole>} />
                <Route path="/guests" element={<RequireRole allow={canUseDesk}><Guests /></RequireRole>} />
                <Route path="/housekeeping" element={<RequireRole allow={canUseRooms}><Housekeeping /></RequireRole>} />
                <Route path="/calendar" element={<RequireRole allow={canUseDesk}><CalendarPage /></RequireRole>} />
                <Route path="/check-in" element={<RequireRole allow={canUseDesk}><CheckInOut /></RequireRole>} />
                <Route path="/payments" element={<RequireRole allow={canUseDesk}><PaymentsPage /></RequireRole>} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/pos" element={<RequireRestaurant><PosPage /></RequireRestaurant>} />
                <Route path="/pos/:tableId" element={<RequireRestaurant><PosOrderPage /></RequireRestaurant>} />
                <Route path="/kds" element={<RequireRole allow={canUseKitchen}><KdsPage /></RequireRole>} />
                <Route path="/night-audit" element={<RequireRole allow={canManage}><NightAuditPage /></RequireRole>} />
                <Route path="/purchasing" element={<RequireRole allow={canManage}><PurchasingPage /></RequireRole>} />
                <Route path="/search" element={<RequireRole allow={canUseDesk}><SearchPage /></RequireRole>} />
                <Route path="/insights" element={<RequireRole allow={canManage}><InsightsPage /></RequireRole>} />
                <Route path="/guest-site" element={<RequireRole allow={canManage}><GuestSitePage /></RequireRole>} />
                <Route path="/staff" element={<Staff />} />
                <Route path="/staff/invite" element={<RequireRole allow={canManageStaff}><StaffInvite /></RequireRole>} />
                <Route path="/signage" element={<RequireRole allow={canManage}><SignagePage /></RequireRole>} />
                <Route path="/mail" element={<RequireRole allow={canManage}><MailPage /></RequireRole>} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
