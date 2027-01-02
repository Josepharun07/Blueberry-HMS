import { useAuthStore } from '../lib/store/authStore';
import { roleAtLeast } from '../lib/roles';
import { PropertySettings } from './PropertySettings';
import { Link } from 'react-router-dom';

export function SettingsPage() {
  const user = useAuthStore((s) => s.user);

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
        <p className="text-sm mt-3">
          Name, phone, and password are edited on the <Link className="underline" to="/staff">Staff</Link> page.
        </p>
      </div>
      <div className="card">
        <div className="page-kicker">Roles and permissions</div>
        <p className="text-sm text-gray-600 mt-2">
          Capabilities are deny-by-default. Front desk can run the stay. Housekeeping can change room status. Kitchen can reach the POS and kitchen display. Super admin and owner manage staff accounts.
        </p>
      </div>
      {roleAtLeast(user?.role, 'OWNER') && <PropertySettings />}
    </div>
  );
}
