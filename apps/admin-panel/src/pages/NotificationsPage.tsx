import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface Notice {
  id: string;
  category: string;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}

export function NotificationsPage() {
  const [rows, setRows] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const response = await apiFetch('/api/v1/notifications');
    if (response.ok) setRows(await response.json());
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <PageSkeleton variant="list" label="Loading notifications" />;

  return (
    <div className="page">
      <div className="flex items-end justify-between">
        <div>
          <div className="page-kicker">System</div>
          <h1 className="display text-4xl mt-2">Notifications</h1>
        </div>
        <button
          className="btn"
          onClick={() => {
            void apiFetch('/api/v1/notifications/read-all', { method: 'POST' }).then(() => load());
          }}
        >
          Mark all as read
        </button>
      </div>
      <div className="mt-6 space-y-3">
        {rows.map((row) => (
          <div key={row.id} className="card">
            <div className="text-xs uppercase tracking-[0.16em] text-gray-500">{row.category}</div>
            <h2 className="text-xl mt-1">{row.title}</h2>
            <p className="text-gray-600 mt-1">{row.body}</p>
            {row.href && <Link className="inline-block mt-3 text-sm text-[#3d5a80]" to={row.href}>Open</Link>}
          </div>
        ))}
      </div>
    </div>
  );
}
