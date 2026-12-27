import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { bookingsApi } from '../lib/api/bookings';
import { InvoiceModal } from '../components/bookings/InvoiceModal';
import { PageSkeleton } from '../components/common/PageSkeleton';
import type { Booking } from '../types/booking.types';

interface FolioView {
  status: string;
  balancePaise: number;
  lines: Array<{ id: string; kind: string; amountPaise: number; description: string }>;
}

function rupees(paise: number) {
  return (paise / 100).toFixed(2);
}

function messageFrom(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function ReservationDetail() {
  const { id } = useParams();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [folio, setFolio] = useState<FolioView | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [reference, setReference] = useState('');
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeDescription, setChargeDescription] = useState('');
  const [busy, setBusy] = useState(false);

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
    setBooking(await bookingRes.json() as Booking);
    if (folioRes.ok) setFolio(await folioRes.json() as FolioView);
  };

  useEffect(() => {
    void load();
  }, [id]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
      await load();
    } catch (err) {
      setError(messageFrom(err, 'That action was refused'));
    } finally {
      setBusy(false);
    }
  };

  const recordPayment = async (event: FormEvent) => {
    event.preventDefault();
    if (!booking) return;
    const normalized = amount.trim();
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(normalized) || normalized === '0' || normalized === '0.0' || normalized === '0.00') {
      setError('Enter the amount in rupees, with at most 2 decimal places');
      return;
    }
    await run(
      () => bookingsApi.recordPayment(
        booking.id,
        { amount: normalized, paymentMethod, reference: reference.trim() || undefined },
        crypto.randomUUID(),
      ),
      'Payment recorded on the folio',
    );
    setAmount('');
    setReference('');
  };

  const postCharge = async (event: FormEvent) => {
    event.preventDefault();
    if (!booking) return;
    const normalized = chargeAmount.trim();
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(normalized) || normalized === '0' || normalized === '0.00') {
      setError('Enter the charge in rupees, with at most 2 decimal places');
      return;
    }
    await run(async () => {
      const response = await apiFetch(`/api/v1/folios/booking/${booking.id}/charges`, {
        method: 'POST',
        body: JSON.stringify({ amount: normalized, description: chargeDescription.trim() }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(typeof body.message === 'string' ? body.message : 'The charge could not be posted');
      }
    }, 'Charge posted to the folio');
    setChargeAmount('');
    setChargeDescription('');
  };

  if (!booking) {
    if (error) return <div className="p-8">{error}</div>;
    return <PageSkeleton variant="list" label="Loading reservation" />;
  }

  const canCheckIn = booking.status === 'CONFIRMED';
  const canCheckOut = booking.status === 'CHECKED_IN';
  const canPay = booking.status === 'CONFIRMED' || booking.status === 'CHECKED_IN';
  const canCharge = booking.status === 'CHECKED_IN' && folio?.status === 'OPEN';

  return (
    <div className="p-8">
      <Link to="/reservations" className="text-sm text-[#3d5a80]">Back to reservations</Link>
      <h1 className="display text-4xl mt-3">Reservation details</h1>
      {error && <div className="mt-4 text-sm text-red-700">{error}</div>}
      {notice && <div className="mt-4 text-sm text-emerald-800">{notice}</div>}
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
          <div className="rounded-2xl bg-[#f7f4ee] p-4">Room total<br /><strong>₹{booking.totalAmount}</strong></div>
          <div className="rounded-2xl bg-[#f7f4ee] p-4">Paid<br /><strong>₹{booking.paidAmount}</strong></div>
          <div className="rounded-2xl bg-[#f7f4ee] p-4">Folio due<br /><strong>{folio ? `₹${rupees(folio.balancePaise)}` : booking.paymentStatus}</strong></div>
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
          {canCheckIn && (
            <button className="btn btn-primary" disabled={busy} onClick={() => void run(() => bookingsApi.checkIn(booking.id), 'Guest checked in')}>
              Check in guest
            </button>
          )}
          {canCheckOut && (
            <button className="btn btn-primary" disabled={busy} onClick={() => void run(() => bookingsApi.checkOut(booking.id), 'Guest checked out')}>
              Check out
            </button>
          )}
          {canCheckIn && (
            <button className="btn" disabled={busy} onClick={() => void run(() => bookingsApi.cancel(booking.id), 'Reservation cancelled')}>
              Cancel stay
            </button>
          )}
          {canCheckIn && (
            <button className="btn" disabled={busy} onClick={() => void run(() => bookingsApi.noShow(booking.id), 'Marked as no-show')}>
              No-show
            </button>
          )}
          <button className="btn" type="button" onClick={() => setInvoiceOpen(true)}>View bill</button>
        </div>
      </div>

      {canPay && (
        <form onSubmit={(event) => void recordPayment(event)} className="card mt-6 grid gap-3 md:grid-cols-4">
          <div className="md:col-span-4">
            <div className="page-kicker">Payment</div>
            <p className="text-sm text-gray-600 mt-1">Record cash, UPI, or another receipt. Card numbers are never stored.</p>
          </div>
          <input className="input" inputMode="decimal" placeholder="Amount in rupees" value={amount} onChange={(event) => setAmount(event.target.value)} />
          <select className="input" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="CARD">Card terminal</option>
            <option value="BANK_TRANSFER">Bank transfer</option>
            <option value="CHEQUE">Cheque</option>
          </select>
          <input className="input" placeholder="Reference, not a card number" value={reference} onChange={(event) => setReference(event.target.value)} />
          <button className="btn btn-primary" type="submit" disabled={busy}>Record payment</button>
        </form>
      )}

      {canCharge && (
        <form onSubmit={(event) => void postCharge(event)} className="card mt-6 grid gap-3 md:grid-cols-3">
          <div className="md:col-span-3">
            <div className="page-kicker">Incidental</div>
            <p className="text-sm text-gray-600 mt-1">Post a charge while the guest is in house. Checkout stays blocked until the balance is cleared.</p>
          </div>
          <input className="input" placeholder="What was charged" value={chargeDescription} onChange={(event) => setChargeDescription(event.target.value)} />
          <input className="input" inputMode="decimal" placeholder="Amount in rupees" value={chargeAmount} onChange={(event) => setChargeAmount(event.target.value)} />
          <button className="btn btn-primary" type="submit" disabled={busy}>Post charge</button>
        </form>
      )}

      <InvoiceModal bookingId={booking.id} isOpen={invoiceOpen} onClose={() => setInvoiceOpen(false)} />
    </div>
  );
}
