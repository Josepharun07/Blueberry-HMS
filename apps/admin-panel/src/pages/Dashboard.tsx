import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { useAuthStore } from '../lib/store/authStore';
import { roleAtLeast } from '../lib/roles';
import { PageSkeleton } from '../components/common/PageSkeleton';
import { PageHeader } from '../components/common/PageHeader';

interface Movement {
  bookingId: string;
  confirmationNumber: string;
  roomNumber: string;
  guestName: string;
}

interface DeskReport {
  date: string;
  arrivalsDue: number;
  departuresDue: number;
  inHouse: number;
  occupiedRooms: number;
  sellableRooms: number;
  cleaningRooms: number;
  occupancyPercent: string;
  receivedToday: string;
  arrivals: Movement[];
  departures: Movement[];
}

export function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const [report, setReport] = useState<DeskReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!roleAtLeast(user?.role, 'FRONT_DESK')) {
      setLoading(false);
      return;
    }
    setLoading(true);
    apiFetch('/api/v1/reports/desk')
      .then(async (response) => {
        if (!response.ok) {
          setError('The desk report could not be loaded');
          return;
        }
        setReport((await response.json()) as DeskReport);
      })
      .catch(() => setError('The desk report could not be loaded'))
      .finally(() => setLoading(false));
  }, [user?.role]);

  const canDesk = roleAtLeast(user?.role, 'FRONT_DESK');

  return (
    <div className="page">
      <PageHeader
        kicker="Today"
        title={`Good day, ${user?.firstName ?? 'there'}`}
        description={report ? `${report.date} at Blueberry Hills. Start with arrivals, then departures.` : 'The desk day at Blueberry Hills.'}
        action={canDesk ? <Link className="btn btn-primary" to="/check-in">Open check-in</Link> : undefined}
      />

      {error && <div className="banner-error mb-4" role="alert">{error}</div>}
      {user && !canDesk && (
        <p className="text-sm text-[color:var(--ink-soft)]">Room status is on the housekeeping board.</p>
      )}

      {loading && canDesk && (
        <PageSkeleton variant="cards" label="Loading the desk report" compact />
      )}
      {report && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
            <Figure label="Arrivals due" value={String(report.arrivalsDue)} emphasis />
            <Figure label="Departures due" value={String(report.departuresDue)} emphasis />
            <Figure label="In house" value={String(report.inHouse)} />
            <Figure label="Received today" value={`₹${report.receivedToday}`} />
          </div>
          <div className="mb-8 grid grid-cols-3 gap-2 sm:gap-4">
            <Figure label="Occupied" value={`${report.occupiedRooms} / ${report.sellableRooms}`} quiet />
            <Figure label="Occupancy" value={`${report.occupancyPercent}%`} quiet />
            <Figure label="Rooms to clean" value={String(report.cleaningRooms)} quiet />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <MovementList title="Arrivals" empty="No arrivals are waiting." rows={report.arrivals} action="Check in" />
            <MovementList title="Departures" empty="No departures are waiting." rows={report.departures} action="Settle folio" />
          </div>
        </>
      )}
    </div>
  );
}

function Figure({ label, value, emphasis = false, quiet = false }: Readonly<{ label: string; value: string; emphasis?: boolean; quiet?: boolean }>) {
  return (
    <div className={`card ${emphasis ? 'figure-emphasis' : ''}`}>
      <div className="figure-label">{label}</div>
      <div className={`figure-value ${quiet ? 'figure-value-sm' : ''}`}>{value}</div>
    </div>
  );
}

function MovementList({ title, empty, rows, action }: Readonly<{ title: string; empty: string; rows: Movement[]; action: string }>) {
  return (
    <section className="card">
      <h2 className="border-b border-[color:var(--line)] pb-3 text-lg">{title}</h2>
      {rows.length === 0 && <p className="empty-state px-0">{empty}</p>}
      <ul className="divide-y divide-[color:var(--line)]">
        {rows.map((row) => (
          <li key={row.bookingId}>
            <Link to={`/reservations/${row.bookingId}`} className="flex items-center justify-between gap-3 py-4 text-sm hover:underline">
              <span>
                <span className="font-medium">{row.guestName}</span>
                <span className="mt-0.5 block text-[color:var(--ink-soft)]">Room {row.roomNumber} · {row.confirmationNumber}</span>
              </span>
              <span className="shrink-0 font-semibold text-[color:var(--accent)]">{action}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
