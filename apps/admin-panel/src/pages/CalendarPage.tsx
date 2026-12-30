import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface CalendarBooking {
  id: string;
  confirmationNumber: string;
  checkInDate: string;
  checkOutDate: string;
  room?: { roomNumber: string; type: string };
  guest?: { firstName: string; lastName: string };
}

export function CalendarPage() {
  const [bookings, setBookings] = useState<CalendarBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const days = new Date(year, month + 1, 0).getDate();

  useEffect(() => {
    apiFetch('/api/v1/bookings/calendar')
      .then(async (response) => {
        if (response.ok) setBookings(await response.json());
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const cells = useMemo(() => Array.from({ length: days }, (_, index) => index + 1), [days]);

  if (loading) return <PageSkeleton variant="table" label="Loading the calendar" />;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Planning</div>
          <h1 className="page-title">Reservation calendar</h1>
          <p className="page-lead">Stays that touch this month at Blueberry Hills.</p>
        </div>
      </div>
      <div className="card overflow-x-auto">
        <div className="grid min-w-[640px] grid-cols-7 border-l border-t border-[color:var(--line)] text-sm">
          {cells.map((day) => {
            const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const items = bookings.filter((booking) => {
              const start = String(booking.checkInDate).slice(0, 10);
              const end = String(booking.checkOutDate).slice(0, 10);
              return start <= key && end > key;
            });
            return (
              <div key={key} className="min-h-24 border-b border-r border-[color:var(--line)] bg-white p-2">
                <div className="text-xs text-gray-500">{day}</div>
                {items.slice(0, 3).map((booking) => (
                  <Link key={booking.id} to={`/reservations/${booking.id}`} className="mt-1 block truncate border-l-2 border-[color:var(--accent)] bg-[color:var(--accent-soft)] px-2 py-1 text-xs text-[color:var(--accent-strong)] hover:underline">
                    {booking.room?.roomNumber} {booking.guest?.lastName}
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
