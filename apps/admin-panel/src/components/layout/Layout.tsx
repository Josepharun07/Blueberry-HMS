import { useEffect, useState } from 'react';
import { Link, useLocation, Outlet, useNavigate } from 'react-router-dom';
import { apiFetch } from '../../lib/api/http';
import { useAuthStore } from '../../lib/store/authStore';
import { roleAtLeast } from '../../lib/roles';

interface PropertyOption {
  id: string;
  name: string;
}

export function Layout() {
  const location = useLocation();
  const { user, clearSession, setSession } = useAuthStore();
  const navigate = useNavigate();
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [propertyId, setPropertyId] = useState(user?.propertyId ?? '');

  useEffect(() => {
    if (user) {
      setPropertyId(user.propertyId ?? '');
      return;
    }
    let cancelled = false;
    apiFetch('/api/v1/auth/me')
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        if (!cancelled && data.user && data.csrfToken) {
          setSession(data.user, data.csrfToken);
          setPropertyId(data.user.propertyId ?? '');
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [setSession, user]);

  useEffect(() => {
    if (!user?.canSwitchProperty) {
      setProperties([]);
      return;
    }
    let cancelled = false;
    apiFetch('/api/v1/auth/properties')
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json() as PropertyOption[];
        if (!cancelled) setProperties(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user?.canSwitchProperty]);

  const switchProperty = async (nextPropertyId: string) => {
    const response = await apiFetch('/api/v1/auth/property', {
      method: 'POST',
      body: JSON.stringify({ propertyId: nextPropertyId }),
    });
    if (!response.ok) return;
    setPropertyId(nextPropertyId);
    window.location.assign('/');
  };

  const logout = async () => {
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    } finally {
      clearSession();
      navigate('/login');
    }
  };

  const groups = [
    {
      label: 'Overview',
      items: [
        { name: 'Dashboard', path: '/', show: true },
        { name: 'Search', path: '/search', show: roleAtLeast(user?.role, 'FRONT_DESK') },
        { name: 'Insights', path: '/insights', show: roleAtLeast(user?.role, 'MANAGER') },
      ],
    },
    {
      label: 'Reservation management',
      items: [
        { name: 'Reservations', path: '/reservations', show: roleAtLeast(user?.role, 'FRONT_DESK') },
        { name: 'Room management', path: '/rooms', show: roleAtLeast(user?.role, 'HOUSEKEEPING') },
        { name: 'Check-in / check-out', path: '/check-in', show: roleAtLeast(user?.role, 'FRONT_DESK') },
        { name: 'Calendar', path: '/calendar', show: roleAtLeast(user?.role, 'FRONT_DESK') },
      ],
    },
    {
      label: 'Restaurant',
      items: [
        { name: 'POS floor', path: '/pos', show: roleAtLeast(user?.role, 'MANAGER') },
        { name: 'Kitchen display', path: '/kds', show: user?.role === 'KITCHEN' || roleAtLeast(user?.role, 'MANAGER') },
      ],
    },
    {
      label: 'Wellness',
      items: [
        { name: 'Spa desk', path: '/spa', show: roleAtLeast(user?.role, 'FRONT_DESK') },
        { name: 'Activities', path: '/activities', show: roleAtLeast(user?.role, 'FRONT_DESK') },
      ],
    },
    {
      label: 'Guest services',
      items: [
        { name: 'Guest directory', path: '/guests', show: roleAtLeast(user?.role, 'FRONT_DESK') },
        { name: 'Payments & invoices', path: '/payments', show: roleAtLeast(user?.role, 'FRONT_DESK') },
      ],
    },
    {
      label: 'System',
      items: [
        { name: 'Notifications', path: '/notifications', show: true },
        { name: 'Settings', path: '/settings', show: true },
        { name: 'Housekeeping', path: '/housekeeping', show: roleAtLeast(user?.role, 'HOUSEKEEPING') },
        { name: 'Night audit', path: '/night-audit', show: roleAtLeast(user?.role, 'MANAGER') },
        { name: 'Purchasing', path: '/purchasing', show: roleAtLeast(user?.role, 'MANAGER') },
      ],
    },
  ];

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  return (
    <div className="min-h-screen bg-[#f4f1ea] flex">
      <aside className="w-72 bg-[#172033] text-white flex flex-col">
        <div className="px-6 py-7 border-b border-white/10">
          <div className="text-xs tracking-[0.25em] uppercase text-[#c9d4e5]">Blueberry Hills</div>
          <div className="display text-2xl mt-2">Stay desk</div>
          {properties.length > 1 && (
            <label className="mt-4 block text-xs text-[#c9d4e5]">
              Property
              <select
                className="mt-1 w-full rounded-lg bg-[#243044] px-2 py-2 text-sm text-white"
                value={propertyId}
                onChange={(event) => void switchProperty(event.target.value)}
              >
                {properties.map((property) => (
                  <option key={property.id} value={property.id}>{property.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <nav className="flex-1 px-4 py-6 space-y-6 overflow-auto">
          {groups.map((group) => (
            <div key={group.label}>
              <div className="px-3 mb-2 text-[11px] uppercase tracking-[0.18em] text-[#93a4bb]">{group.label}</div>
              <div className="space-y-1">
                {group.items.filter((item) => item.show).map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`block px-3 py-2 rounded-xl text-sm ${
                      isActive(item.path) ? 'bg-white text-[#172033]' : 'text-[#d5deea] hover:bg-white/10'
                    }`}
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="p-4 border-t border-white/10">
          <div className="text-sm">{user?.firstName} {user?.lastName}</div>
          <div className="text-xs text-[#93a4bb] mb-3">{user?.role}</div>
          <button onClick={() => void logout()} className="text-sm text-[#d5deea] hover:text-white">
            Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
