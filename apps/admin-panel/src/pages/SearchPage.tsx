import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';
import { StatusChip, bookingStatusLabel } from '../components/common/StatusChip';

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
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Find</div>
          <h1 className="page-title">Find a guest, stay, or menu item</h1>
          <p className="page-lead">Type at least two characters. A confirmation number is the fastest match.</p>
        </div>
      </div>
      {error && <div className="banner-error mb-4" role="alert">{error}</div>}
      <form
        className="mb-6 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <div className="min-w-[16rem] flex-1">
          <label className="label" htmlFor="desk-search">Search</label>
          <input id="desk-search" className="input" value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" />
        </div>
        <button className="btn btn-primary" type="submit">Search</button>
      </form>
      {loading && <PageSkeleton variant="cards" label="Searching" compact />}
      {!loading && result && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="card">
            <h2 className="text-lg mb-3">Guests</h2>
            {result.guests.length === 0 && <p className="empty-state px-0">No guest matched.</p>}
            <ul className="text-sm space-y-2">
              {result.guests.map((guest) => (
                <li key={guest.id}>{guest.firstName} {guest.lastName}</li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h2 className="text-lg mb-3">Stays</h2>
            {result.bookings.length === 0 && <p className="empty-state px-0">No stay matched.</p>}
            <ul className="text-sm space-y-2">
              {result.bookings.map((booking) => (
                <li key={booking.id}>
                  <Link className="text-link" to={`/reservations/${booking.id}`}>{booking.confirmationNumber}</Link> · <StatusChip value={booking.status} label={bookingStatusLabel(booking.status)} />
                </li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h2 className="text-lg mb-3">Menu</h2>
            {result.menu.length === 0 && <p className="empty-state px-0">No menu item matched.</p>}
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
