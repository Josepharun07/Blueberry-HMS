import { Link, useLocation, Outlet, useNavigate } from 'react-router-dom';
import { apiFetch } from '../../lib/api/http';
import { useAuthStore } from '../../lib/store/authStore';
import { roleAtLeast } from '../../lib/roles';

export function Layout() {
  const location = useLocation();
  const { user, clearSession } = useAuthStore();
  const navigate = useNavigate();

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
