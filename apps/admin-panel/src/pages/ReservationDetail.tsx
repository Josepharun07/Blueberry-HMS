import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { bookingsApi } from '../lib/api/bookings';
import { InvoiceModal } from '../components/bookings/InvoiceModal';
import { PageSkeleton } from '../components/common/PageSkeleton';
import { StatusChip, bookingStatusLabel } from '../components/common/StatusChip';
import type { Booking, StayOffer } from '../types/booking.types';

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
  const [editRoomId, setEditRoomId] = useState('');
  const [editCheckIn, setEditCheckIn] = useState('');
  const [editCheckOut, setEditCheckOut] = useState('');
  const [editGuests, setEditGuests] = useState('2');
  const [openRooms, setOpenRooms] = useState<StayOffer[]>([]);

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
    const next = await bookingRes.json() as Booking;
    setBooking(next);
    setEditRoomId(next.roomId);
    setEditCheckIn(String(next.checkInDate).slice(0, 10));
    setEditCheckOut(String(next.checkOutDate).slice(0, 10));
    setEditGuests(String(next.numberOfGuests));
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
    if (error) return <div className="page"><div className="banner-error" role="alert">{error}</div></div>;
    return <PageSkeleton variant="list" label="Loading reservation" />;
  }

  const canConfirm = booking.status === 'PENDING';
  const canModify = booking.status === 'PENDING' || booking.status === 'CONFIRMED';
  const canCheckIn = booking.status === 'CONFIRMED';
  const canCheckOut = booking.status === 'CHECKED_IN';
  const canPay = booking.status === 'CONFIRMED' || booking.status === 'CHECKED_IN';
  const canCharge = booking.status === 'CHECKED_IN' && folio?.status === 'OPEN';

  const searchOpenRooms = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await bookingsApi.availability({
        checkInDate: editCheckIn,
        checkOutDate: editCheckOut,
        guests: Number(editGuests),
      });
      const current = booking.room
        ? [{
            roomId: booking.roomId,
            roomNumber: booking.room.roomNumber,
            type: booking.room.type,
            nightlyRate: booking.room.basePrice,
            maxOccupancy: booking.room.maxOccupancy,
            status: booking.room.status,
          }]
        : [];
      const merged = [...current, ...result.rooms.filter((room) => room.roomId !== booking.roomId)];
      setOpenRooms(merged);
    } catch (err) {
      setError(messageFrom(err, 'Availability could not be checked'));
    } finally {
      setBusy(false);
    }
  };

  const saveChanges = async (event: FormEvent) => {
    event.preventDefault();
    await run(
      () => bookingsApi.update(booking.id, {
        roomId: editRoomId,
        checkInDate: editCheckIn,
        checkOutDate: editCheckOut,
        numberOfGuests: Number(editGuests),
      }),
      'Reservation updated',
    );
  };

  return (
    <div className="page">
      <Link to="/reservations" className="text-link text-sm">Back to reservations</Link>
      <div className="page-header mt-5">
        <div>
          <div className="page-kicker">Stay</div>
          <h1 className="page-title">Reservation details</h1>
        </div>
      </div>
      {error && <div className="banner-error mb-4" role="alert">{error}</div>}
      {notice && <output className="banner-ok mb-4 block">{notice}</output>}
      <div className="card">
        <div className="page-kicker">Guest</div>
        <h2 className="mt-2 text-2xl">{booking.guest?.firstName} {booking.guest?.lastName}</h2>
        <div className="mt-3 grid gap-4 break-words text-sm text-gray-600 sm:grid-cols-3">
          <div>Email<br /><span className="text-gray-900">{booking.guest?.email}</span></div>
          <div>Phone<br /><span className="text-gray-900">{booking.guest?.phone}</span></div>
          <div>Confirmation<br /><span className="text-gray-900">{booking.confirmationNumber}</span></div>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-4 border-t border-[color:var(--line)] pt-6 text-sm sm:grid-cols-4">
          <div>Check-in<br /><strong>{String(booking.checkInDate).slice(0, 10)}</strong></div>
          <div>Check-out<br /><strong>{String(booking.checkOutDate).slice(0, 10)}</strong></div>
          <div>Room<br /><strong>{booking.room?.roomNumber} · {booking.room?.type}</strong></div>
          <div>Status<br /><StatusChip value={booking.status} label={bookingStatusLabel(booking.status)} /></div>
        </div>
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <div className="rounded bg-[color:var(--muted)] p-4">Room total<br /><strong>₹{booking.totalAmount}</strong></div>
          <div className="rounded bg-[color:var(--muted)] p-4">Paid<br /><strong>₹{booking.paidAmount}</strong></div>
          <div className={`rounded p-4 ${(folio?.balancePaise ?? 0) > 0 ? 'bg-[color:var(--warn-soft)]' : 'bg-[color:var(--muted)]'}`}>
            Folio due<br /><strong>{folio ? `₹${rupees(folio.balancePaise)}` : booking.paymentStatus}</strong>
          </div>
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
        {booking.status === 'PENDING' && booking.holdExpiresAt && (
          <p className="mt-4 text-sm text-gray-600">
            Website hold until {new Date(booking.holdExpiresAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.
          </p>
        )}
        <div className="mt-8 flex flex-wrap gap-3 border-t border-[color:var(--line)] pt-6">
          {canConfirm && (
            <button className="btn btn-primary" disabled={busy} onClick={() => void run(() => bookingsApi.confirm(booking.id), 'Reservation request confirmed')}>
              Confirm request
            </button>
          )}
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
          {(canConfirm || canCheckIn) && (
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

      {canModify && (
        <form onSubmit={(event) => void saveChanges(event)} className="card mt-6 grid gap-3 md:grid-cols-4">
          <div className="md:col-span-4">
            <div className="page-kicker">Change stay</div>
            <p className="text-sm text-gray-600 mt-1">Dates, party size, and room assignment are re-priced by the server. The folio receives a reprice line when the stay total changes.</p>
          </div>
          <div>
            <label className="label" htmlFor="edit-check-in">Check-in</label>
            <input id="edit-check-in" className="input" type="date" value={editCheckIn} onChange={(event) => setEditCheckIn(event.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="edit-check-out">Check-out</label>
            <input id="edit-check-out" className="input" type="date" value={editCheckOut} onChange={(event) => setEditCheckOut(event.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="edit-guests">Guests</label>
            <input id="edit-guests" className="input" inputMode="numeric" value={editGuests} onChange={(event) => setEditGuests(event.target.value)} />
          </div>
          <div className="flex items-end">
            <button className="btn" type="button" disabled={busy} onClick={() => void searchOpenRooms()}>Search rooms</button>
          </div>
          <div className="md:col-span-3">
            <label className="label" htmlFor="edit-room">Room</label>
            <select id="edit-room" className="input" value={editRoomId} onChange={(event) => setEditRoomId(event.target.value)}>
              {(openRooms.length > 0 ? openRooms : [{ roomId: booking.roomId, roomNumber: booking.room?.roomNumber ?? '', type: booking.room?.type ?? '', nightlyRate: '', maxOccupancy: booking.numberOfGuests, status: '' }]).map((room) => (
                <option key={room.roomId} value={room.roomId}>
                  {room.roomNumber} {room.type}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button className="btn btn-primary" type="submit" disabled={busy}>Save changes</button>
          </div>
        </form>
      )}

      {canPay && (
        <form onSubmit={(event) => void recordPayment(event)} className="card mt-6 grid items-end gap-3 md:grid-cols-4">
          <div className="md:col-span-4">
            <div className="page-kicker">Payment</div>
            <p className="text-sm text-gray-600 mt-1">Record cash, UPI, or another receipt. Card numbers are never stored.</p>
          </div>
          <div>
            <label className="label" htmlFor="payment-amount">Amount in rupees</label>
            <input id="payment-amount" className="input" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="payment-method">Method</label>
            <select id="payment-method" className="input" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card terminal</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="CHEQUE">Cheque</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="payment-reference">Reference</label>
            <input id="payment-reference" className="input" placeholder="Not a card number" value={reference} onChange={(event) => setReference(event.target.value)} />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>Record payment</button>
        </form>
      )}

      {canCharge && (
        <form onSubmit={(event) => void postCharge(event)} className="card mt-6 grid items-end gap-3 md:grid-cols-3">
          <div className="md:col-span-3">
            <div className="page-kicker">Incidental</div>
            <p className="text-sm text-gray-600 mt-1">Post a charge while the guest is in house. Checkout stays blocked until the balance is cleared.</p>
          </div>
          <div>
            <label className="label" htmlFor="charge-description">What was charged</label>
            <input id="charge-description" className="input" value={chargeDescription} onChange={(event) => setChargeDescription(event.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="charge-amount">Charge in rupees</label>
            <input id="charge-amount" className="input" inputMode="decimal" value={chargeAmount} onChange={(event) => setChargeAmount(event.target.value)} />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>Post charge</button>
        </form>
      )}

      <InvoiceModal bookingId={booking.id} isOpen={invoiceOpen} onClose={() => setInvoiceOpen(false)} />
    </div>
  );
}
