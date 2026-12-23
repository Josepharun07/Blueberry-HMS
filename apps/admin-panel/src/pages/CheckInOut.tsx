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

  const load = async () => {
    const response = await apiFetch('/api/v1/bookings');
    if (response.ok) setBookings(await response.json());
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const arrivals = bookings.filter((booking) => booking.status === 'CONFIRMED');
  const departures = bookings.filter((booking) => booking.status === 'CHECKED_IN');

  const act = async (id: string, action: 'check-in' | 'check-out') => {
    await apiFetch(`/api/v1/bookings/${id}/${action}`, { method: 'POST' });
    await load();
  };

  if (loading) return <PageSkeleton variant="table" label="Loading arrivals and departures" />;

  return (
    <div className="p-8">
      <div className="page-kicker">Operations</div>
      <h1 className="display text-4xl mt-2">Check-in and check-out</h1>
      <p className="text-gray-600 mt-2">Today is {today}. Identity must be on the guest record before check-in.</p>
      <div className="grid grid-cols-2 gap-4 mt-6">
        <div className="card"><div className="text-sm text-gray-500">Pending check-ins</div><div className="text-3xl mt-2">{arrivals.length}</div></div>
        <div className="card"><div className="text-sm text-gray-500">Pending check-outs</div><div className="text-3xl mt-2">{departures.length}</div></div>
      </div>
      <div className="card mt-6">
        <h2 className="text-xl">Arrivals</h2>
        <table className="w-full mt-4 text-sm">
          <tbody>
            {arrivals.map((booking) => (
              <tr key={booking.id} className="border-t border-[#ece7dc]">
                <td className="py-3">{booking.guest?.firstName} {booking.guest?.lastName}</td>
                <td>{booking.confirmationNumber}</td>
                <td>{booking.room?.roomNumber}</td>
                <td className="text-right">
                  <Link className="mr-3 text-[#3d5a80]" to={`/reservations/${booking.id}`}>View</Link>
                  <button className="btn btn-primary" onClick={() => void act(booking.id, 'check-in')}>Check in</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card mt-6">
        <h2 className="text-xl">Departures</h2>
        <table className="w-full mt-4 text-sm">
          <tbody>
            {departures.map((booking) => (
              <tr key={booking.id} className="border-t border-[#ece7dc]">
                <td className="py-3">{booking.guest?.firstName} {booking.guest?.lastName}</td>
                <td>{booking.confirmationNumber}</td>
                <td>{booking.room?.roomNumber}</td>
                <td className="text-right">
                  <button className="btn btn-primary" onClick={() => void act(booking.id, 'check-out')}>Check out</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
