import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface BookingDetail {
  id: string;
  confirmationNumber: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  numberOfGuests: number;
  totalAmount: string;
  paidAmount: string;
  paymentStatus: string;
  specialRequests?: string | null;
  guest?: { firstName: string; lastName: string; email: string; phone: string };
  room?: { roomNumber: string; type: string; floor: number };
}

interface FolioView {
  status: string;
  balancePaise: number;
  lines: Array<{ id: string; kind: string; amountPaise: number; description: string }>;
}

function rupees(paise: number) {
  return (paise / 100).toFixed(2);
}

export function ReservationDetail() {
  const { id } = useParams();
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [folio, setFolio] = useState<FolioView | null>(null);
  const [error, setError] = useState('');

  const load = async () => {
    if (!id) return;
    const [bookingRes, folioRes] = await Promise.all([
      apiFetch(`/api/v1/bookings/${id}`),
      apiFetch(`/api/v1/folios/booking/${id}`),
    ]);
    if (!bookingRes.ok) {
      setError('Reservation could not be loaded');
      return;
    }
    setBooking(await bookingRes.json());
    if (folioRes.ok) setFolio(await folioRes.json());
  };

  useEffect(() => {
    void load();
  }, [id]);

  const act = async (path: string) => {
    const response = await apiFetch(path, { method: 'POST' });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setError(body.message || 'Action failed');
      return;
    }
    await load();
  };

  if (!booking) {
    if (error) return <div className="p-8">{error}</div>;
    return <PageSkeleton variant="list" label="Loading reservation" />;
  }

  return (
    <div className="p-8">
      <Link to="/reservations" className="text-sm text-[#3d5a80]">Back to reservations</Link>
      <h1 className="display text-4xl mt-3">Reservation details</h1>
      {error && <div className="mt-4 text-sm text-red-700">{error}</div>}
      <div className="card mt-6">
        <div className="page-kicker">Guest profile</div>
        <h2 className="text-2xl mt-2">{booking.guest?.firstName} {booking.guest?.lastName}</h2>
        <div className="mt-3 grid grid-cols-3 gap-4 text-sm text-gray-600">
          <div>Email<br /><span className="text-gray-900">{booking.guest?.email}</span></div>
          <div>Phone<br /><span className="text-gray-900">{booking.guest?.phone}</span></div>
          <div>Confirmation<br /><span className="text-gray-900">{booking.confirmationNumber}</span></div>
        </div>
        <div className="mt-8 grid grid-cols-4 gap-4 text-sm">
          <div>Check-in<br /><strong>{String(booking.checkInDate).slice(0, 10)}</strong></div>
          <div>Check-out<br /><strong>{String(booking.checkOutDate).slice(0, 10)}</strong></div>
          <div>Room<br /><strong>{booking.room?.roomNumber} · {booking.room?.type}</strong></div>
          <div>Status<br /><strong>{booking.status}</strong></div>
        </div>
        <div className="mt-8 grid grid-cols-3 gap-4">
          <div className="rounded-2xl bg-[#f7f4ee] p-4">Total<br /><strong>₹{booking.totalAmount}</strong></div>
          <div className="rounded-2xl bg-[#f7f4ee] p-4">Paid<br /><strong>₹{booking.paidAmount}</strong></div>
          <div className="rounded-2xl bg-[#f7f4ee] p-4">Folio<br /><strong>{folio ? `₹${rupees(folio.balancePaise)} open` : booking.paymentStatus}</strong></div>
        </div>
        {folio && (
          <div className="mt-6">
            <div className="page-kicker">Folio lines</div>
            <ul className="mt-2 text-sm space-y-1">
              {folio.lines.map((line) => (
                <li key={line.id}>{line.description} · {line.kind} · ₹{rupees(line.amountPaise)}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <button className="btn btn-primary" onClick={() => void act(`/api/v1/bookings/${booking.id}/check-in`)}>Check in guest</button>
          <button className="btn" onClick={() => void act(`/api/v1/bookings/${booking.id}/check-out`)}>Check out</button>
          <Link className="btn" to="/payments">Add payment</Link>
        </div>
      </div>
    </div>
  );
}
