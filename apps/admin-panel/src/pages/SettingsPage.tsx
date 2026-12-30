import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api/http';
import { useAuthStore } from '../lib/store/authStore';
import { roleAtLeast } from '../lib/roles';
import { Staff } from './Staff';
import { PropertySettings } from './PropertySettings';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface StaffUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}

export function SettingsPage() {
  const user = useAuthStore((s) => s.user);
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(roleAtLeast(user?.role, 'MANAGER'));

  useEffect(() => {
    if (!roleAtLeast(user?.role, 'MANAGER')) {
      setLoading(false);
      return;
    }
    apiFetch('/api/v1/users')
      .then(async (response) => {
        if (response.ok) setStaff(await response.json());
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [user?.role]);

  return (
    <div className="page space-y-6">
      <div className="page-header">
        <div>
          <div className="page-kicker">Control</div>
          <h1 className="page-title">Settings</h1>
        </div>
      </div>
      <div className="card">
        <div className="page-kicker">User profile</div>
        <h2 className="text-2xl mt-2">{user?.firstName} {user?.lastName}</h2>
        <p className="text-gray-600 mt-1">{user?.email}</p>
        <p className="text-sm mt-2">Role {user?.role}</p>
      </div>
      <div className="card">
        <div className="page-kicker">Roles and permissions</div>
        <p className="text-sm text-gray-600 mt-2">
          Capabilities are deny-by-default. Front desk can run the stay. Housekeeping can change room status. Kitchen can reach the POS and kitchen display.
        </p>
        {loading ? (
          <div className="mt-4 space-y-2" role="status" aria-label="Loading staff">
            <div className="skeleton h-4 w-48" />
            <div className="skeleton h-4 w-40" />
            <div className="skeleton h-4 w-44" />
          </div>
        ) : (
          <ul className="mt-4 text-sm space-y-1">
            {staff.map((person) => (
              <li key={person.id}>{person.firstName} {person.lastName} · {person.role}</li>
            ))}
          </ul>
        )}
      </div>
      {roleAtLeast(user?.role, 'OWNER') && <Staff />}
      {roleAtLeast(user?.role, 'OWNER') && <PropertySettings />}
    </div>
  );
}
