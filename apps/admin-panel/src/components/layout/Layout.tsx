import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, Outlet, useNavigate } from 'react-router-dom';
import {
  BedDouble,
  Bell,
  CalendarDays,
  ClipboardList,
  CookingPot,
  DoorOpen,
  LayoutDashboard,
  Menu,
  Moon,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Users,
  Utensils,
  Wallet,
  Globe,
  Mail,
  Monitor,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api/http';
import { useAuthStore } from '../../lib/store/authStore';
import { canManageStaff, roleAtLeast } from '../../lib/roles';

interface PropertyOption {
  id: string;
  name: string;
}

const TITLES: Record<string, string> = {
  '/': 'Today',
  '/search': 'Search',
  '/insights': 'Insights',
  '/reservations': 'Reservations',
  '/rooms': 'Rooms',
  '/check-in': 'Check-in and check-out',
  '/calendar': 'Calendar',
  '/pos': 'Restaurant floor',
  '/kds': 'Kitchen',
  '/guests': 'Guests',
  '/payments': 'Payments',
  '/notifications': 'Notifications',
  '/settings': 'Settings',
  '/housekeeping': 'Housekeeping',
  '/night-audit': 'Night audit',
  '/purchasing': 'Purchasing',
  '/guest-site': 'Website content',
  '/staff': 'Staff',
  '/staff/invite': 'Invite new staff',
  '/signage': 'Digital signage',
  '/mail': 'Mail',
};

export function Layout() {
  const location = useLocation();
  const { user, clearSession, setSession } = useAuthStore();
  const navigate = useNavigate();
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [propertyId, setPropertyId] = useState(user?.propertyId ?? '');
  const [menuOpen, setMenuOpen] = useState(false);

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

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const pageTitle = useMemo(() => {
    if (location.pathname.startsWith('/reservations/')) return 'Reservation';
    if (location.pathname.startsWith('/pos/')) return 'Table order';
    return TITLES[location.pathname] ?? 'Stay desk';
  }, [location.pathname]);

  useEffect(() => {
    document.title = `${pageTitle} · Blueberry Hills`;
  }, [pageTitle]);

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
      label: 'Today',
      items: [
        { name: 'Today', path: '/', icon: LayoutDashboard, show: true },
        { name: 'Check-in and check-out', path: '/check-in', icon: DoorOpen, show: roleAtLeast(user?.role, 'FRONT_DESK') },
        { name: 'Search', path: '/search', icon: Search, show: roleAtLeast(user?.role, 'FRONT_DESK') },
        { name: 'Housekeeping', path: '/housekeeping', icon: Sparkles, show: roleAtLeast(user?.role, 'HOUSEKEEPING') },
      ],
    },
    {
      label: 'Stays',
      items: [
        { name: 'Reservations', path: '/reservations', icon: ClipboardList, show: roleAtLeast(user?.role, 'FRONT_DESK') },
        { name: 'Calendar', path: '/calendar', icon: CalendarDays, show: roleAtLeast(user?.role, 'FRONT_DESK') },
        { name: 'Rooms', path: '/rooms', icon: BedDouble, show: roleAtLeast(user?.role, 'HOUSEKEEPING') },
      ],
    },
    {
      label: 'Guests',
      items: [
        { name: 'Guest directory', path: '/guests', icon: Users, show: roleAtLeast(user?.role, 'FRONT_DESK') },
        { name: 'Payments and invoices', path: '/payments', icon: Wallet, show: roleAtLeast(user?.role, 'FRONT_DESK') },
      ],
    },
    {
      label: 'Dining',
      items: [
        { name: 'Restaurant floor', path: '/pos', icon: Utensils, show: roleAtLeast(user?.role, 'MANAGER') || user?.canEditDiningTables === true },
        { name: 'Kitchen', path: '/kds', icon: CookingPot, show: user?.role === 'KITCHEN' || roleAtLeast(user?.role, 'MANAGER') },
      ],
    },
    {
      label: 'Property',
      items: [
        { name: 'Notifications', path: '/notifications', icon: Bell, show: true },
        { name: 'Insights', path: '/insights', icon: LayoutDashboard, show: roleAtLeast(user?.role, 'MANAGER') },
        { name: 'Night audit', path: '/night-audit', icon: Moon, show: roleAtLeast(user?.role, 'MANAGER') },
        { name: 'Purchasing', path: '/purchasing', icon: ShoppingBag, show: roleAtLeast(user?.role, 'MANAGER') },
        { name: 'Website content', path: '/guest-site', icon: Globe, show: roleAtLeast(user?.role, 'MANAGER') },
        { name: 'Digital signage', path: '/signage', icon: Monitor, show: roleAtLeast(user?.role, 'MANAGER') },
        { name: 'Mail', path: '/mail', icon: Mail, show: roleAtLeast(user?.role, 'MANAGER') },
        {
          name: 'Staff',
          path: '/staff',
          icon: Users,
          show: true,
          children: canManageStaff(user?.role)
            ? [{ name: 'Invite new staff', path: '/staff/invite' }]
            : [],
        },
        { name: 'Settings', path: '/settings', icon: Settings, show: true },
      ],
    },
  ];

  const nav = (
    <>
      <div className="stay-nav-head">
        <div className="brand-mark">Blueberry Hills</div>
        <div className="stay-nav-title">Stay desk</div>
        {properties.length > 1 && (
          <label className="mt-5 block text-xs text-[color:var(--nav-soft)]">
            Property
            <select
              className="stay-nav-select"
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
      <nav className="flex-1 space-y-6 overflow-auto py-6" aria-label="Stay desk">
        {groups.map((group) => {
          const items = group.items.filter((item) => item.show);
          if (items.length === 0) return null;
          return (
            <div key={group.label}>
              <div className="stay-nav-group">{group.label}</div>
              <div>
                {items.map((item) => {
                  const Icon = item.icon;
                  const children = 'children' in item ? item.children ?? [] : [];
                  return (
                    <div key={item.path}>
                      <Link
                        to={item.path}
                        aria-current={location.pathname === item.path ? 'page' : undefined}
                        className="stay-nav-link"
                      >
                        <Icon size={17} aria-hidden="true" />
                        <span>{item.name}</span>
                      </Link>
                      {children.map((child) => (
                        <Link
                          key={child.path}
                          to={child.path}
                          aria-current={location.pathname === child.path ? 'page' : undefined}
                          className="stay-nav-link stay-nav-sublink"
                        >
                          <span>{child.name}</span>
                        </Link>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="stay-nav-foot">
        <div className="text-sm font-medium">{user?.firstName} {user?.lastName}</div>
        <div className="mt-0.5 text-[11px] uppercase tracking-[0.12em] text-[color:var(--nav-soft)]">{user?.role?.replaceAll('_', ' ')}</div>
        <button type="button" onClick={() => void logout()} className="mt-1 text-sm text-[color:var(--nav-ink)] underline decoration-white/40 underline-offset-4 hover:text-white">
          Sign out
        </button>
      </div>
    </>
  );

  return (
    <div className="desk-shell min-h-screen md:flex">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="on-deep sticky top-0 z-30 flex items-center gap-3 bg-[color:var(--nav)] px-3 py-2 text-white md:hidden">
        <button
          type="button"
          className="inline-flex w-11 items-center justify-center rounded border border-white/40"
          aria-expanded={menuOpen}
          aria-controls="stay-nav"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
        </button>
        <div className="min-w-0">
          <div className="truncate text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[color:var(--nav-soft)]">Blueberry Hills</div>
          <div className="truncate text-sm font-medium">{pageTitle}</div>
        </div>
      </header>

      {menuOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-primary-950/40 md:hidden"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside
        id="stay-nav"
        className={`stay-nav fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col transition-transform md:w-64 md:translate-x-0 ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {nav}
      </aside>

      <div className="min-w-0 flex-1">
        <div className="topbar hidden md:flex">
          <div className="flex items-center gap-3 text-sm">
            <span className="text-[color:var(--ink-soft)]">Stay desk</span>
            <span aria-hidden="true" className="h-4 w-px bg-[color:var(--line-strong)]" />
            <span className="font-semibold text-[color:var(--deep)]">{pageTitle}</span>
          </div>
          {roleAtLeast(user?.role, 'FRONT_DESK') && (
            <Link to="/search" className="btn">
              <Search size={16} className="mr-2" aria-hidden="true" />
              Find a guest or stay
            </Link>
          )}
        </div>
        <main id="main" tabIndex={-1} className="overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
