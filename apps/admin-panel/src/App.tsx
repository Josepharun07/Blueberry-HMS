import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Bookings } from './pages/Bookings';
import { Rooms } from './pages/Rooms';
import { Guests } from './pages/Guests';
import { Housekeeping } from './pages/Housekeeping';
import { Layout } from './components/layout/Layout';
import { useAuthStore } from './lib/store/authStore';
import { apiFetch } from './lib/api/http';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ReservationDetail } from './pages/ReservationDetail';
import { CalendarPage } from './pages/CalendarPage';
import { CheckInOut } from './pages/CheckInOut';
import { PaymentsPage } from './pages/PaymentsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { PosPage } from './pages/PosPage';
import { KdsPage } from './pages/KdsPage';
import { SpaPage } from './pages/SpaPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { NightAuditPage } from './pages/NightAuditPage';
import { PurchasingPage } from './pages/PurchasingPage';
import { SearchPage } from './pages/SearchPage';
import { InsightsPage } from './pages/InsightsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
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

  if (!ready) return null;
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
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
            </Route>
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
