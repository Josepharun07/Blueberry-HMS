import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { useAuthStore } from '../lib/store/authStore';
import { canManageStaff, roleAtLeast } from '../lib/roles';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface StaffUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  role: string;
  status: string;
  canEditDiningTables?: boolean;
}

const ROLES = ['FRONT_DESK', 'HOUSEKEEPING', 'MAINTENANCE', 'KITCHEN', 'MANAGER', 'OWNER'];
const STATUSES = ['ACTIVE', 'INACTIVE', 'SUSPENDED'];

export function Staff() {
  const user = useAuthStore((s) => s.user);
  const canManage = roleAtLeast(user?.role, 'OWNER');
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [self, setSelf] = useState<StaffUser | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    role: 'FRONT_DESK',
  });
  const [own, setOwn] = useState({ firstName: '', lastName: '', phoneNumber: '', currentPassword: '', password: '' });

  const load = async () => {
    setError('');
    if (canManage) {
      const response = await apiFetch('/api/v1/users');
      if (!response.ok) {
        setError('Staff could not be loaded');
        setLoading(false);
        return;
      }
      setStaff((await response.json()) as StaffUser[]);
    }
    const mine = await apiFetch('/api/v1/users/me');
    if (!mine.ok) {
      setError('Your staff details could not be loaded');
      setLoading(false);
      return;
    }
    const person = await mine.json() as StaffUser;
    setSelf(person);
    setOwn({
      firstName: person.firstName,
      lastName: person.lastName,
      phoneNumber: person.phoneNumber ?? '',
      currentPassword: '',
      password: '',
    });
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [canManage]);

  const createStaff = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const response = await apiFetch('/api/v1/users', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    if (!response.ok) {
      setError('The account could not be created. Use a password of at least 12 characters with upper case, lower case, and a number.');
      return;
    }
    setForm({ firstName: '', lastName: '', email: '', password: '', role: 'FRONT_DESK' });
    setNotice('Staff account created.');
    await load();
  };

  const saveSelf = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const body: Record<string, string> = {
      firstName: own.firstName,
      lastName: own.lastName,
      phoneNumber: own.phoneNumber,
    };
    if (own.password) {
      body.password = own.password;
      body.currentPassword = own.currentPassword;
    }
    const response = await apiFetch('/api/v1/users/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      setError('Your details could not be saved. A new password needs the current password, and at least 12 characters with upper case, lower case, and a number.');
      return;
    }
    setNotice('Your details were saved.');
    await load();
  };

  const savePerson = async (person: StaffUser, patch: Record<string, string | boolean>) => {
    setError('');
    setNotice('');
    const response = await apiFetch(`/api/v1/users/${person.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (!response.ok) {
      setError('That staff account could not be updated.');
      return;
    }
    setNotice('Staff account updated.');
    await load();
  };

  const removePerson = async (person: StaffUser) => {
    if (!window.confirm(`Remove ${person.firstName} ${person.lastName}?`)) return;
    setError('');
    setNotice('');
    const response = await apiFetch(`/api/v1/users/${person.id}`, { method: 'DELETE' });
    if (!response.ok) {
      setError('That staff account could not be removed.');
      return;
    }
    setNotice('Staff account removed.');
    await load();
  };

  if (loading) return <PageSkeleton variant="table" label="Loading staff" />;

  return (
    <div className="page space-y-6">
      <div className="page-header">
        <div>
          <div className="page-kicker">People</div>
          <h1 className="page-title">Staff</h1>
          <p className="page-lead">
            {canManage
              ? 'Super admin and owner can create, edit, reset, and remove staff accounts.'
              : 'You can edit your own name, phone, and password.'}
          </p>
        </div>
        {canManageStaff(user?.role) && (
          <Link className="btn btn-primary" to="/staff/invite">Invite new staff</Link>
        )}
      </div>
      {error && <div className="banner-error" role="alert">{error}</div>}
      {notice && <output className="banner-ok block">{notice}</output>}

      {self && (
        <form onSubmit={(event) => void saveSelf(event)} className="card grid gap-3 md:grid-cols-2">
          <h2 className="md:col-span-2 text-xl">Your details</h2>
          <label className="text-sm">First name
            <input className="input mt-1" required minLength={2} value={own.firstName} onChange={(event) => setOwn({ ...own, firstName: event.target.value })} />
          </label>
          <label className="text-sm">Last name
            <input className="input mt-1" required minLength={2} value={own.lastName} onChange={(event) => setOwn({ ...own, lastName: event.target.value })} />
          </label>
          <label className="text-sm">Phone
            <input className="input mt-1" value={own.phoneNumber} onChange={(event) => setOwn({ ...own, phoneNumber: event.target.value })} />
          </label>
          <div className="text-sm text-[color:var(--ink-soft)] self-end">{self.email} · {self.role.replaceAll('_', ' ')}</div>
          <label className="text-sm">Current password
            <input className="input mt-1" type="password" autoComplete="current-password" value={own.currentPassword} onChange={(event) => setOwn({ ...own, currentPassword: event.target.value })} />
          </label>
          <label className="text-sm">New password
            <input className="input mt-1" type="password" autoComplete="new-password" value={own.password} onChange={(event) => setOwn({ ...own, password: event.target.value })} />
          </label>
          <button className="btn btn-primary md:col-span-2" type="submit">Save your details</button>
        </form>
      )}

      {canManage && (
        <>
          <form onSubmit={(event) => void createStaff(event)} className="card grid gap-3 md:grid-cols-3">
            <h2 className="md:col-span-3 text-xl">Create account</h2>
            <input className="input" required placeholder="First name" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} />
            <input className="input" required placeholder="Last name" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} />
            <input className="input" required type="email" placeholder="Work email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            <input className="input" required type="password" placeholder="Password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
            <select className="input" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
              {ROLES.map((item) => <option key={item} value={item}>{item}</option>)}
              {user?.role === 'SUPER_ADMIN' && <option value="SUPER_ADMIN">SUPER_ADMIN</option>}
            </select>
            <button className="btn btn-primary" type="submit">Create account</button>
          </form>
          <div className="card overflow-x-auto p-0">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">Name</th>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">Email</th>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">Role</th>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">Status</th>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {staff.map((person) => (
                  <StaffRow
                    key={person.id}
                    person={person}
                    actorRole={user?.role}
                    actorId={user?.id}
                    onSave={savePerson}
                    onRemove={removePerson}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function StaffRow({
  person,
  actorRole,
  actorId,
  onSave,
  onRemove,
}: Readonly<{
  person: StaffUser;
  actorRole?: string;
  actorId?: string;
  onSave: (person: StaffUser, patch: Record<string, string | boolean>) => Promise<void>;
  onRemove: (person: StaffUser) => Promise<void>;
}>) {
  const [firstName, setFirstName] = useState(person.firstName);
  const [lastName, setLastName] = useState(person.lastName);
  const [email, setEmail] = useState(person.email);
  const [role, setRole] = useState(person.role);
  const [status, setStatus] = useState(person.status);
  const [canEditDiningTables, setCanEditDiningTables] = useState(person.canEditDiningTables === true);
  const [password, setPassword] = useState('');
  const locked = person.role === 'SUPER_ADMIN' && actorRole !== 'SUPER_ADMIN';

  useEffect(() => {
    setFirstName(person.firstName);
    setLastName(person.lastName);
    setEmail(person.email);
    setRole(person.role);
    setStatus(person.status);
    setCanEditDiningTables(person.canEditDiningTables === true);
    setPassword('');
  }, [person]);

  return (
    <tr>
      <td className="px-4 py-3">
        <div className="flex gap-2">
          <input className="input" aria-label={`First name for ${person.email}`} disabled={locked} value={firstName} onChange={(event) => setFirstName(event.target.value)} />
          <input className="input" aria-label={`Last name for ${person.email}`} disabled={locked} value={lastName} onChange={(event) => setLastName(event.target.value)} />
        </div>
      </td>
      <td className="px-4 py-3">
        <input className="input" aria-label={`Email for ${person.email}`} disabled={locked} value={email} onChange={(event) => setEmail(event.target.value)} />
      </td>
      <td className="px-4 py-3">
        <select className="input" aria-label={`Role for ${person.email}`} disabled={locked} value={role} onChange={(event) => setRole(event.target.value)}>
          {ROLES.map((item) => <option key={item} value={item}>{item}</option>)}
          {(actorRole === 'SUPER_ADMIN' || person.role === 'SUPER_ADMIN') && <option value="SUPER_ADMIN">SUPER_ADMIN</option>}
        </select>
      </td>
      <td className="px-4 py-3">
        <select className="input" aria-label={`Status for ${person.email}`} disabled={locked} value={status} onChange={(event) => setStatus(event.target.value)}>
          {STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-2">
          <input className="input min-w-36" type="password" placeholder="Reset password" aria-label={`Reset password for ${person.email}`} disabled={locked} value={password} onChange={(event) => setPassword(event.target.value)} />
          <button
            className="btn"
            type="button"
            disabled={locked}
            onClick={() => void onSave(person, {
              firstName,
              lastName,
              email,
              role,
              status,
              canEditDiningTables: person.role === 'SUPER_ADMIN' || person.role === 'OWNER' ? true : canEditDiningTables,
              ...(password ? { password } : {}),
            })}
          >
            Save
          </button>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={person.role === 'SUPER_ADMIN' || person.role === 'OWNER' || canEditDiningTables}
              disabled={locked || person.role === 'SUPER_ADMIN' || person.role === 'OWNER'}
              onChange={(event) => setCanEditDiningTables(event.target.checked)}
            />
            <span>Edit tables</span>
          </label>
          <button className="btn" type="button" disabled={locked || person.id === actorId} onClick={() => void onRemove(person)}>
            Remove
          </button>
        </div>
      </td>
    </tr>
  );
}
