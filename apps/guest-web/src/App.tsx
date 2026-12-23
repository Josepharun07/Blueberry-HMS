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

export default function App() {
  const [property, setProperty] = useState<PropertyCard | null>(null);
  const [checkInDate, setCheckInDate] = useState('2026-12-26');
  const [checkOutDate, setCheckOutDate] = useState('2026-12-28');
  const [guests, setGuests] = useState(2);
  const [offers, setOffers] = useState<RoomOffer[]>([]);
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
      setMessage(data.message || 'Availability could not be checked');
      return;
    }
    setOffers(data.rooms ?? []);
    setSelected(null);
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

  return (
    <div>
      <header className="mx-auto max-w-6xl px-6 py-8 flex items-center justify-between">
        <div className="text-sm tracking-[0.28em] uppercase">Blueberry Hills</div>
        <a href="#book" className="text-sm">Reserve a stay</a>
      </header>

      <section className="mx-auto max-w-6xl px-6 grid gap-10 md:grid-cols-2 items-center pb-16">
        <div>
          <h1 className="display text-5xl md:text-6xl leading-tight">Stay where the hills keep the morning quiet.</h1>
          <p className="mt-6 text-lg text-[#4b5563] max-w-xl">
            {property?.tagline || 'Blueberry Hills is a working hill resort in Munnar. Search open rooms and send a reservation to the stay desk.'}
          </p>
          <a href="#book" className="inline-block mt-8 bg-[#1b2430] text-white px-6 py-3 rounded-full">Check dates</a>
        </div>
        <div className="h-[420px] rounded-[2rem] bg-[linear-gradient(160deg,#8aa4b5,#31485c_55%,#1b2430)] relative overflow-hidden">
          <div className="absolute inset-x-0 bottom-0 p-6 text-white">
            <div className="text-sm uppercase tracking-[0.2em]">Munnar</div>
            <div className="display text-3xl mt-2">Tea estate light, after the rain.</div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16 grid gap-4 md:grid-cols-3" aria-busy={!property}>
        {!property && <p className="sr-only">Loading rooms</p>}
        {!property && [1, 2, 3].map((slot) => (
          <article key={slot} className="bg-white rounded-[1.5rem] p-5 border border-[#e7e1d6]" aria-hidden="true">
            <div className="h-36 rounded-[1.2rem] bg-[#e7e1d6] mb-4 animate-pulse" />
            <div className="h-3 w-20 bg-[#e7e1d6] rounded animate-pulse" />
            <div className="h-7 w-32 bg-[#e7e1d6] rounded mt-3 animate-pulse" />
          </article>
        ))}
        {(property?.roomTypes ?? []).map((room) => (
          <article key={room.type} className="bg-white rounded-[1.5rem] p-5 border border-[#e7e1d6]">
            <div className="h-36 rounded-[1.2rem] bg-[#d9e2ea] mb-4" />
            <div className="text-xs uppercase tracking-[0.18em] text-[#6b7280]">{room.type}</div>
            <h2 className="display text-2xl mt-2">From ₹{room.fromRate}</h2>
            <p className="text-sm text-[#4b5563] mt-2">Up to {room.maxOccupancy} guests · {room.rooms} rooms</p>
          </article>
        ))}
      </section>

      <section id="book" className="bg-white border-t border-[#e7e1d6]">
        <div className="mx-auto max-w-6xl px-6 py-16 grid gap-10 md:grid-cols-2">
          <form onSubmit={(event) => void search(event)} className="space-y-4">
            <h2 className="display text-4xl">Find a room</h2>
            <label className="block text-sm">
              Check-in
              <input className="mt-1 w-full border rounded-xl px-3 py-2" type="date" value={checkInDate} onChange={(event) => setCheckInDate(event.target.value)} />
            </label>
            <label className="block text-sm">
              Check-out
              <input className="mt-1 w-full border rounded-xl px-3 py-2" type="date" value={checkOutDate} onChange={(event) => setCheckOutDate(event.target.value)} />
            </label>
            <label className="block text-sm">
              Guests
              <input className="mt-1 w-full border rounded-xl px-3 py-2" type="number" min={1} max={10} value={guests} onChange={(event) => setGuests(Number(event.target.value))} />
            </label>
            <button className="bg-[#1b2430] text-white px-5 py-2 rounded-full" type="submit">Search availability</button>
            <div className="space-y-2">
              {offers.map((offer) => (
                <button
                  type="button"
                  key={offer.roomId}
                  onClick={() => setSelected(offer)}
                  className={`w-full text-left border rounded-2xl px-4 py-3 ${selected?.roomId === offer.roomId ? 'border-[#1b2430]' : 'border-[#e7e1d6]'}`}
                >
                  Room {offer.roomNumber} · {offer.type} · ₹{offer.nightlyRate}
                </button>
              ))}
            </div>
          </form>

          <form onSubmit={(event) => void book(event)} className="space-y-4">
            <h2 className="display text-4xl">Request the stay</h2>
            <p className="text-sm text-[#4b5563]">The desk prices the room. This form cannot send a rate.</p>
            <input className="w-full border rounded-xl px-3 py-2" placeholder="First name" value={firstName} onChange={(event) => setFirstName(event.target.value)} required />
            <input className="w-full border rounded-xl px-3 py-2" placeholder="Last name" value={lastName} onChange={(event) => setLastName(event.target.value)} required />
            <input className="w-full border rounded-xl px-3 py-2" placeholder="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <input className="w-full border rounded-xl px-3 py-2" placeholder="Phone" value={phone} onChange={(event) => setPhone(event.target.value)} required />
            <button className="bg-[#1b2430] text-white px-5 py-2 rounded-full disabled:opacity-50" type="submit" disabled={!selected}>
              Create reservation
            </button>
            {message && <p className="text-sm text-red-700">{message}</p>}
            {confirmation && <p className="text-sm">Reservation confirmed: {confirmation}</p>}
          </form>
        </div>
      </section>
    </div>
  );
}
