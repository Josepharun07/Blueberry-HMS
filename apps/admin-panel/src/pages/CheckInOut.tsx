import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface BookingRow {
  id: string;
  confirmationNumber: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  guest?: { firstName: string; lastName: string };
  room?: { roomNumber: string; type: string };
}

export function CheckInOut() {
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    const [bookingResponse, deskResponse] = await Promise.all([
      apiFetch('/api/v1/bookings'),
      apiFetch('/api/v1/reports/desk'),
    ]);
    if (bookingResponse.ok) setBookings(await bookingResponse.json());
    if (deskResponse.ok) {
      const desk = await deskResponse.json() as { date?: string };
      if (desk.date) setToday(desk.date);
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const businessDate = today || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const arrivals = bookings.filter((booking) => booking.status === 'CONFIRMED' && String(booking.checkInDate).slice(0, 10) <= businessDate);
  const departures = bookings.filter((booking) => booking.status === 'CHECKED_IN' && String(booking.checkOutDate).slice(0, 10) <= businessDate);
  const inHouse = bookings.filter((booking) => booking.status === 'CHECKED_IN' && String(booking.checkOutDate).slice(0, 10) > businessDate);

  const act = async (id: string, action: 'check-in' | 'check-out') => {
    setError('');
    const response = await apiFetch(`/api/v1/bookings/${id}/${action}`, { method: 'POST' });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setError(typeof body.message === 'string' ? body.message : 'That stay action was refused');
      return;
    }
    await load();
  };

  if (loading) return <PageSkeleton variant="table" label="Loading arrivals and departures" />;

  return (
    <div className="page">
      <div className="page-kicker">Today</div>
      <h1 className="page-title">Check-in and check-out</h1>
      <p className="mt-2 text-sm text-[color:var(--ink-soft)]">Business date {businessDate}. Identity must be on the guest record before check-in.</p>
      {error && <div className="banner-error mt-4" role="alert">{error}</div>}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="card"><div className="text-sm text-[color:var(--ink-soft)]">Waiting to check in</div><div className="mt-1 text-3xl font-semibold">{arrivals.length}</div></div>
        <div className="card"><div className="text-sm text-[color:var(--ink-soft)]">Waiting to check out</div><div className="mt-1 text-3xl font-semibold">{departures.length}</div></div>
      </div>
      <StayList
        title="Arrivals"
        empty="No confirmed arrivals are due."
        rows={arrivals}
        actionLabel="Check in"
        onAction={(id) => void act(id, 'check-in')}
        viewLabel="Open stay"
      />
      <StayList
        title="Departures"
        empty="No in-house stays are due to leave."
        rows={departures}
        actionLabel="Check out"
        onAction={(id) => void act(id, 'check-out')}
        viewLabel="Settle folio"
      />
      <StayList
        title="Still in house"
        empty="No other guests are in house."
        rows={inHouse}
        viewLabel="Open folio"
        note={(booking) => `Departs ${String(booking.checkOutDate).slice(0, 10)}`}
      />
    </div>
  );
}

function StayList({
  title,
  empty,
  rows,
  viewLabel,
  actionLabel,
  onAction,
  note,
}: Readonly<{
  title: string;
  empty: string;
  rows: BookingRow[];
  viewLabel: string;
  actionLabel?: string;
  onAction?: (id: string) => void;
  note?: (booking: BookingRow) => string;
}>) {
  return (
    <section className="card mt-4">
      <h2 className="text-lg">{title}</h2>
      {rows.length === 0 && <p className="empty-state px-0">{empty}</p>}
      <ul className="mt-2 divide-y divide-[color:var(--line)]">
        {rows.map((booking) => (
          <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <div className="font-medium">{booking.guest?.firstName} {booking.guest?.lastName}</div>
              <div className="text-sm text-[color:var(--ink-soft)]">
                {booking.confirmationNumber} · Room {booking.room?.roomNumber}
                {note ? ` · ${note(booking)}` : ''}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link className="btn" to={`/reservations/${booking.id}`}>{viewLabel}</Link>
              {actionLabel && onAction && (
                <button type="button" className="btn btn-primary" onClick={() => onAction(booking.id)}>{actionLabel}</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
