import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface SearchResult {
  guests: Array<{ id: string; firstName: string; lastName: string; email: string }>;
  bookings: Array<{ id: string; confirmationNumber: string; status: string }>;
  menu: Array<{ id: string; name: string; category: string }>;
}

export function SearchPage() {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const search = async () => {
    setError('');
    setLoading(true);
    const response = await apiFetch(`/api/v1/search?q=${encodeURIComponent(query.trim())}`);
    if (!response.ok) {
      setError('Search needs between 2 and 80 characters');
      setLoading(false);
      return;
    }
    setResult(await response.json() as SearchResult);
    setLoading(false);
  };

  return (
    <div className="p-8">
      <div className="page-kicker">Find</div>
      <h1 className="display text-4xl mt-1 mb-6">Guest, stay, and menu search</h1>
      {error && <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <form
        className="flex gap-3 mb-6"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <input className="input" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button className="btn btn-primary" type="submit">Search</button>
      </form>
      {loading && <PageSkeleton variant="cards" label="Searching" />}
      {!loading && result && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="card">
            <h2 className="text-lg mb-3">Guests</h2>
            <ul className="text-sm space-y-2">
              {result.guests.map((guest) => (
                <li key={guest.id}>{guest.firstName} {guest.lastName}</li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h2 className="text-lg mb-3">Stays</h2>
            <ul className="text-sm space-y-2">
              {result.bookings.map((booking) => (
                <li key={booking.id}>
                  <Link to={`/reservations/${booking.id}`}>{booking.confirmationNumber}</Link> · {booking.status}
                </li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h2 className="text-lg mb-3">Menu</h2>
            <ul className="text-sm space-y-2">
              {result.menu.map((item) => (
                <li key={item.id}>{item.name} · {item.category}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
