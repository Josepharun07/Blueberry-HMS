import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface ActivitySession {
  id: string;
  name: string;
  startsAt: string;
  capacity: number;
  remainingSeats: number;
  pricePaise: number;
}

function rupees(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

export function ActivitiesPage() {
  const [sessions, setSessions] = useState<ActivitySession[]>([]);
  const [roomNumber, setRoomNumber] = useState('101');
  const [guestLastName, setGuestLastName] = useState('');
  const [seats, setSeats] = useState('1');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const response = await apiFetch('/api/v1/wellness/catalog');
    if (!response.ok) {
      setError('Activities could not be loaded');
      setLoading(false);
      return;
    }
    const catalog = await response.json() as { sessions: ActivitySession[] };
    setSessions(catalog.sessions);
    setError('');
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const book = async (sessionId: string) => {
    setError('');
    setNotice('');
    const response = await apiFetch(`/api/v1/wellness/activities/${sessionId}/book`, {
      method: 'POST',
      body: JSON.stringify({
        seats: Number(seats),
        roomNumber: roomNumber.trim(),
        guestLastName: guestLastName.trim(),
      }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: 'Those seats could not be booked' }));
      setError(typeof body.message === 'string' ? body.message : 'Those seats could not be booked');
      return;
    }
    const booked = await response.json() as { settlement: string | null };
    setNotice(booked.settlement === 'PACKAGE' ? 'Seats booked against the stay package.' : 'Seats booked and charged to the room.');
    await load();
  };

  if (loading) return <PageSkeleton variant="list" label="Loading activities" />;

  return (
    <div className="page">
      <div className="page-kicker">Wellness</div>
      <h1 className="display text-4xl mt-1 mb-6">Activities</h1>
      {error && <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-4 rounded border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
      <div className="card mb-6 grid gap-3 md:grid-cols-3">
        <div>
          <label className="label" htmlFor="activity-room">In-house room</label>
          <input id="activity-room" className="input" value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="activity-last-name">Guest last name</label>
          <input id="activity-last-name" className="input" value={guestLastName} onChange={(event) => setGuestLastName(event.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="activity-seats">Seats</label>
          <input id="activity-seats" className="input" value={seats} onChange={(event) => setSeats(event.target.value)} />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {sessions.map((session) => (
          <article key={session.id} className="card">
            <h2 className="text-2xl">{session.name}</h2>
            <p className="text-sm text-gray-600 mt-1">{new Date(session.startsAt).toLocaleString()}</p>
            <p className="mt-3 text-sm">{session.remainingSeats} of {session.capacity} seats left · {rupees(session.pricePaise)} each</p>
            <button className="btn btn-primary mt-4" onClick={() => void book(session.id)}>Book seats</button>
          </article>
        ))}
      </div>
    </div>
  );
}
