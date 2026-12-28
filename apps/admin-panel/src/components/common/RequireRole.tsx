import type { ReactNode } from 'react';
import { useAuthStore } from '../../lib/store/authStore';
import { NoAccessPage } from '../../pages/ErrorPages';

/** Renders the page, or the 403 page when the signed-in role is not allowed. */
export function RequireRole({ allow, children }: { allow: (role: string | undefined) => boolean; children: ReactNode }) {
  const role = useAuthStore((state) => state.user?.role);
  if (!allow(role)) return <NoAccessPage />;
  return <>{children}</>;
}
