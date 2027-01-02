import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { useAuthStore } from '../lib/store/authStore';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface PendingInvite {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  status: string;
}

interface InviteDesk {
  senderReady: boolean;
  missing: string[];
  invites: PendingInvite[];
}

const ROLES = ['FRONT_DESK', 'HOUSEKEEPING', 'MAINTENANCE', 'KITCHEN', 'MANAGER', 'OWNER'];

export function StaffInvite() {
  const user = useAuthStore((s) => s.user);
  const [desk, setDesk] = useState<InviteDesk | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    role: 'FRONT_DESK',
  });

  const load = async () => {
    const response = await apiFetch('/api/v1/users/invites');
    if (!response.ok) {
      setError('Invites could not be loaded');
      return;
    }
    setDesk(await response.json() as InviteDesk);
  };

  useEffect(() => {
    void load();
  }, []);

  const sendInvite = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const response = await apiFetch('/api/v1/users/invites', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        redirectTo: `${window.location.origin}/auth/callback`,
      }),
    });
    const data = await response.json().catch(() => ({})) as { message?: string; errors?: string[] };
    if (!response.ok) {
      if (Array.isArray(data.errors) && data.errors.length > 0) {
        setError(`Sending is stopped. Missing ${data.errors.join(' and ')}.`);
      } else if (typeof data.message === 'string') {
        setError(data.message);
      } else {
        setError('The invite could not be sent');
      }
      return;
    }
    setForm({ firstName: '', lastName: '', email: '', role: 'FRONT_DESK' });
    setNotice('Invite sent. The role is already assigned.');
    await load();
  };

  if (!desk && !error) return <PageSkeleton label="Opening staff invites" />;

  return (
    <div className="page space-y-6">
      <div className="page-header">
        <div>
          <div className="page-kicker">People</div>
          <h1 className="page-title">Invite new staff</h1>
          <p className="page-lead">
            Choose the work email and role before sending. The invited person keeps that role when they join.
          </p>
        </div>
      </div>

      {desk && !desk.senderReady && (
        <output className="banner-error block">
          Sending is stopped until {desk.missing.join(' and ')} {desk.missing.length === 1 ? 'is' : 'are'} set.
        </output>
      )}
      {error && <div className="banner-error" role="alert">{error}</div>}
      {notice && <output className="banner-ok block">{notice}</output>}

      <form onSubmit={(event) => void sendInvite(event)} className="card grid gap-3 md:grid-cols-2">
        <div className="text-sm">
          <label className="label" htmlFor="invite-first-name">First name</label>
          <input id="invite-first-name" className="input mt-1" required minLength={2} value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} />
        </div>
        <div className="text-sm">
          <label className="label" htmlFor="invite-last-name">Last name</label>
          <input id="invite-last-name" className="input mt-1" required minLength={2} value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} />
        </div>
        <div className="text-sm">
          <label className="label" htmlFor="invite-email">Work email</label>
          <input id="invite-email" className="input mt-1" required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        </div>
        <div className="text-sm">
          <label className="label" htmlFor="invite-role">Role</label>
          <select id="invite-role" className="input mt-1" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
            {ROLES.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
            {user?.role === 'SUPER_ADMIN' && <option value="SUPER_ADMIN">SUPER ADMIN</option>}
          </select>
        </div>
        <button className="btn btn-primary md:col-span-2" type="submit">Send invite</button>
      </form>

      <div className="card overflow-x-auto p-0">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">Name</th>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">Email</th>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">Role</th>
              <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-500">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {(desk?.invites ?? []).length === 0 && (
              <tr>
                <td className="px-4 py-4 text-sm text-[color:var(--ink-soft)]" colSpan={4}>No pending invites.</td>
              </tr>
            )}
            {(desk?.invites ?? []).map((invite) => (
              <tr key={invite.id}>
                <td className="px-4 py-3">{invite.firstName} {invite.lastName}</td>
                <td className="px-4 py-3">{invite.email}</td>
                <td className="px-4 py-3">{invite.role.replaceAll('_', ' ')}</td>
                <td className="px-4 py-3">{invite.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-sm">
        <Link className="underline" to="/staff">Back to staff accounts</Link>
      </p>
    </div>
  );
}
