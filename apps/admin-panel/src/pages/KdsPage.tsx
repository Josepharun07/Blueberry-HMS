import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface Ticket {
  id: string;
  station: string;
  tableLabel: string;
  status: string;
  ageSeconds: number;
  items: Array<{ name: string; quantity: number }>;
}

function ageLabel(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}m ${rest}s`;
}

export function KdsPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const response = await apiFetch('/api/v1/fnb/kds/tickets');
    if (!response.ok) {
      setError('Kitchen tickets could not be loaded');
      setLoading(false);
      return;
    }
    setError('');
    setTickets(await response.json() as Ticket[]);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const bump = async (id: string) => {
    const response = await apiFetch(`/api/v1/fnb/kds/tickets/${id}/bump`, { method: 'POST' });
    if (!response.ok) {
      setError('That ticket could not be bumped');
      return;
    }
    await load();
  };

  if (loading) return <PageSkeleton variant="cards" label="Loading kitchen tickets" />;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Kitchen</div>
          <h1 className="page-title">Ticket board</h1>
        </div>
      </div>
      {error && <div className="banner-error mb-4">{error}</div>}
      {tickets.length === 0 && <p className="text-sm text-gray-600">No open tickets.</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tickets.map((ticket) => (
          <article key={ticket.id} className="card">
            <div className="flex justify-between text-sm text-gray-500">
              <span>{ticket.station}</span>
              <span>{ageLabel(ticket.ageSeconds)}</span>
            </div>
            <h2 className="text-2xl mt-2">Table {ticket.tableLabel}</h2>
            <div className="text-sm mt-1 mb-3">{ticket.status}</div>
            <ul className="space-y-1 mb-4">
              {ticket.items.map((item) => (
                <li key={`${ticket.id}-${item.name}`}>{item.quantity} × {item.name}</li>
              ))}
            </ul>
            <button className="btn btn-primary" onClick={() => void bump(ticket.id)}>Bump</button>
          </article>
        ))}
      </div>
    </div>
  );
}
