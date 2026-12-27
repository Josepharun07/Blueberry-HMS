import { useEffect, useState, type FormEvent } from 'react';

const apiOrigin = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? 'http://127.0.0.1:4000';

interface RoomOffer {
  roomId: string;
  roomNumber: string;
  type: string;
  nightlyRate: string;
  maxOccupancy: number;
  viewType?: string;
  description?: string;
}

interface PropertyCard {
  name: string;
  city: string;
  tagline: string;
  roomTypes: Array<{ type: string; fromRate: string; rooms: number; maxOccupancy: number }>;
}

function uuid() {
  return crypto.randomUUID();
}

function kolkataDate(offsetDays: number) {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  const date = new Date(Date.UTC(year, month - 1, day + offsetDays));
  return date.toISOString().slice(0, 10);
}

export default function App() {
  const [property, setProperty] = useState<PropertyCard | null>(null);
  const [checkInDate, setCheckInDate] = useState(() => kolkataDate(0));
  const [checkOutDate, setCheckOutDate] = useState(() => kolkataDate(1));
  const [guests, setGuests] = useState(2);
  const [offers, setOffers] = useState<RoomOffer[]>([]);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState<RoomOffer | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [confirmation, setConfirmation] = useState('');

  useEffect(() => {
    void fetch(`${apiOrigin}/api/v1/public/property`)
      .then(async (response) => {
        if (response.ok) setProperty(await response.json());
      })
      .catch(() => undefined);
  }, []);

  const search = async (event: FormEvent) => {
    event.preventDefault();
    setMessage('');
    setConfirmation('');
    const response = await fetch(`${apiOrigin}/api/v1/public/availability`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkInDate, checkOutDate, guests }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(typeof data.message === 'string' ? data.message : 'Availability could not be checked');
      setOffers([]);
      setSearched(true);
      return;
    }
    setOffers(data.rooms ?? []);
    setSelected(null);
    setSearched(true);
  };

  const book = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setMessage('');
    const response = await fetch(`${apiOrigin}/api/v1/public/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': uuid(),
      },
      body: JSON.stringify({
        roomId: selected.roomId,
        checkInDate,
        checkOutDate,
        numberOfGuests: guests,
        firstName,
        lastName,
        email,
        phone,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(typeof data.message === 'string' ? data.message : 'The stay could not be reserved');
      return;
    }
    setConfirmation(data.confirmationNumber);
  };

  let step = 1;
  if (searched) step = 2;
  if (selected || confirmation) step = 3;

  return (
    <div>
      <a className="absolute left-4 top-[-3rem] z-10 rounded-lg bg-[#1b2430] px-3 py-2 text-white focus:top-4" href="#book">Skip to booking</a>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--ink-soft)]">Blueberry Hills</div>
          <div className="text-sm">Munnar</div>
        </div>
        <a href="#book" className="rounded-xl bg-[#1b2430] px-4 py-2 text-sm text-white">Reserve a stay</a>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 pb-14 md:grid-cols-2">
        <div>
          <h1 className="text-4xl leading-tight md:text-5xl">A quiet stay in the hills.</h1>
          <p className="mt-5 max-w-xl text-lg text-[color:var(--ink-soft)]">
            {property?.tagline || 'Choose dates, pick an open room, and send the reservation to the stay desk.'}
          </p>
          <a href="#book" className="mt-8 inline-flex rounded-xl bg-[#1b2430] px-5 text-white">Check dates</a>
        </div>
        <div className="relative h-[320px] overflow-hidden rounded-3xl bg-[linear-gradient(160deg,#8aa4b5,#31485c_55%,#1b2430)] md:h-[380px]">
          <div className="absolute inset-x-0 bottom-0 p-6 text-white">
            <div className="text-sm">Munnar</div>
            <div className="mt-2 text-2xl">Tea estate light, after the rain.</div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-6 pb-14 md:grid-cols-3" aria-busy={!property}>
        {!property && <p className="sr-only">Loading rooms</p>}
        {!property && [1, 2, 3].map((slot) => (
          <article key={slot} className="rounded-3xl border border-[color:var(--line)] bg-white p-5" aria-hidden="true">
            <div className="mb-4 h-28 animate-pulse rounded-2xl bg-[#e7e1d6]" />
            <div className="h-3 w-20 animate-pulse rounded bg-[#e7e1d6]" />
            <div className="mt-3 h-7 w-32 animate-pulse rounded bg-[#e7e1d6]" />
          </article>
        ))}
        {(property?.roomTypes ?? []).map((room) => (
          <article key={room.type} className="rounded-3xl border border-[color:var(--line)] bg-white p-5">
            <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--ink-soft)]">{room.type}</div>
            <h2 className="mt-2 text-2xl">From ₹{room.fromRate}</h2>
            <p className="mt-2 text-sm text-[color:var(--ink-soft)]">Up to {room.maxOccupancy} guests · {room.rooms} rooms</p>
          </article>
        ))}
      </section>

      <section id="book" className="border-t border-[color:var(--line)] bg-white">
        <div className="mx-auto max-w-6xl px-6 py-14">
          <ol className="mb-8 flex flex-wrap gap-3 text-sm" aria-label="Booking steps">
            {['Choose dates', 'Pick a room', 'Your details'].map((label, index) => (
              <li
                key={label}
                className={`rounded-full px-3 py-2 ${step === index + 1 ? 'bg-[#1b2430] text-white' : 'bg-[#f4f1ea] text-[color:var(--ink-soft)]'}`}
                aria-current={step === index + 1 ? 'step' : undefined}
              >
                {index + 1}. {label}
              </li>
            ))}
          </ol>

          <div className="grid gap-10 md:grid-cols-2">
            <form onSubmit={(event) => void search(event)} className="space-y-4">
              <h2 className="text-3xl">Find a room</h2>
              <div>
                <label className="block text-sm font-medium" htmlFor="guest-check-in">Check-in</label>
                <input id="guest-check-in" className="mt-1 w-full rounded-xl border border-[#d5cdbf] px-3" type="date" value={checkInDate} onChange={(event) => setCheckInDate(event.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium" htmlFor="guest-check-out">Check-out</label>
                <input id="guest-check-out" className="mt-1 w-full rounded-xl border border-[#d5cdbf] px-3" type="date" value={checkOutDate} onChange={(event) => setCheckOutDate(event.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium" htmlFor="guest-count">Guests</label>
                <input id="guest-count" className="mt-1 w-full rounded-xl border border-[#d5cdbf] px-3" type="number" min={1} max={10} value={guests} onChange={(event) => setGuests(Number(event.target.value))} />
              </div>
              <button className="rounded-xl bg-[#1b2430] px-5 text-white" type="submit">Search availability</button>
              {searched && offers.length === 0 && !message && (
                <p className="text-sm text-[color:var(--ink-soft)]">No rooms are open for those dates. Try another night.</p>
              )}
              <div className="space-y-2" role="listbox" aria-label="Open rooms">
                {offers.map((offer) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected?.roomId === offer.roomId}
                    key={offer.roomId}
                    onClick={() => setSelected(offer)}
                    className={`w-full rounded-2xl border px-4 py-3 text-left ${selected?.roomId === offer.roomId ? 'border-[#1b2430] bg-[#f4f1ea]' : 'border-[color:var(--line)]'}`}
                  >
                    <span className="font-medium">Room {offer.roomNumber} · {offer.type}</span>
                    <span className="mt-1 block text-sm text-[color:var(--ink-soft)]">₹{offer.nightlyRate} a night · up to {offer.maxOccupancy} guests</span>
                  </button>
                ))}
              </div>
            </form>

            <form onSubmit={(event) => void book(event)} className="space-y-4">
              <h2 className="text-3xl">Your details</h2>
              <p className="text-sm text-[color:var(--ink-soft)]">
                {selected ? `Room ${selected.roomNumber} is selected. The desk prices the stay.` : 'Pick a room before sending your details.'}
              </p>
              <div>
                <label className="block text-sm font-medium" htmlFor="guest-first">First name</label>
                <input id="guest-first" className="mt-1 w-full rounded-xl border border-[#d5cdbf] px-3" value={firstName} onChange={(event) => setFirstName(event.target.value)} required autoComplete="given-name" />
              </div>
              <div>
                <label className="block text-sm font-medium" htmlFor="guest-last">Last name</label>
                <input id="guest-last" className="mt-1 w-full rounded-xl border border-[#d5cdbf] px-3" value={lastName} onChange={(event) => setLastName(event.target.value)} required autoComplete="family-name" />
              </div>
              <div>
                <label className="block text-sm font-medium" htmlFor="guest-email">Email</label>
                <input id="guest-email" className="mt-1 w-full rounded-xl border border-[#d5cdbf] px-3" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" />
              </div>
              <div>
                <label className="block text-sm font-medium" htmlFor="guest-phone">Phone</label>
                <input id="guest-phone" className="mt-1 w-full rounded-xl border border-[#d5cdbf] px-3" value={phone} onChange={(event) => setPhone(event.target.value)} required autoComplete="tel" />
              </div>
              <button className="rounded-xl bg-[#1b2430] px-5 text-white disabled:opacity-50" type="submit" disabled={!selected}>
                Request reservation
              </button>
              {message && <p className="text-sm text-[#8f2d2d]" role="alert">{message}</p>}
              {confirmation && (
                <output className="block rounded-xl bg-[#e5f4ec] px-4 py-3 text-sm text-[#1d6a49]">
                  Reservation confirmed: {confirmation}. Keep this number for the stay desk.
                </output>
              )}
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
