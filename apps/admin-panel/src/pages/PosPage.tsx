import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface MenuItem {
  id: string;
  name: string;
  category: string;
  pricePaise: number;
}

interface DiningTable {
  id: string;
  label: string;
}

interface OrderLine {
  id: string;
  name: string;
  quantity: number;
  unitPricePaise: number;
}

interface Order {
  id: string;
  tableId: string;
  tableLabel: string;
  status: string;
  totalPaise: number;
  lines: OrderLine[];
}

interface Stay {
  bookingId: string;
  roomNumber: string;
  guestName: string;
}

function rupees(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

export function PosPage() {
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [order, setOrder] = useState<Order | null>(null);
  const [stays, setStays] = useState<Stay[]>([]);
  const [roomNumber, setRoomNumber] = useState('');
  const [guestLastName, setGuestLastName] = useState('');
  const [error, setError] = useState('');
  const [offlineNote, setOfflineNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [draftLines, setDraftLines] = useState<Array<{ menuItemId: string; quantity: number }>>([]);

  const load = async () => {
    const response = await apiFetch('/api/v1/fnb/catalog');
    if (!response.ok) {
      setError('The restaurant menu could not be loaded');
      setLoading(false);
      return;
    }
    const data = await response.json() as { tables: DiningTable[]; items: MenuItem[] };
    setTables(data.tables);
    setItems(data.items);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const loadStays = async () => {
    const staysResponse = await apiFetch('/api/v1/fnb/in-house');
    if (staysResponse.ok) {
      setStays(await staysResponse.json() as Stay[]);
    }
  };

  const openTable = async (tableId: string) => {
    setError('');
    const response = await apiFetch('/api/v1/fnb/orders', {
      method: 'POST',
      body: JSON.stringify({ tableId }),
    });
    if (!response.ok) {
      setError('That table could not be opened');
      return;
    }
    const next = await response.json() as Order;
    setOrder(next);
    if (next.status === 'FIRED') {
      await loadStays();
    }
  };

  const addItem = async (menuItemId: string) => {
    if (!order) return;
    setError('');
    if (!navigator.onLine) {
      const next = [...draftLines, { menuItemId, quantity: 1 }];
      setDraftLines(next);
      localStorage.setItem('bh_pos_draft', JSON.stringify({
        clientDraftId: `draft-${order.tableId}`,
        tableId: order.tableId,
        lines: next,
      }));
      setOfflineNote('Offline draft saved on this device. Fire still needs a connection.');
      return;
    }
    const response = await apiFetch(`/api/v1/fnb/orders/${order.id}/lines`, {
      method: 'POST',
      body: JSON.stringify({ menuItemId, quantity: 1 }),
    });
    if (!response.ok) {
      setError('That item could not be added');
      return;
    }
    setOrder(await response.json() as Order);
  };

  const fire = async () => {
    if (!order) return;
    setError('');
    if (!navigator.onLine) {
      setError('Fire needs a connection. The offline draft stays on this device.');
      return;
    }
    const saved = localStorage.getItem('bh_pos_draft');
    if (saved) {
      const draft = JSON.parse(saved) as { clientDraftId: string; tableId: string; lines: Array<{ menuItemId: string; quantity: number }> };
      await apiFetch('/api/v1/fnb/drafts', { method: 'POST', body: JSON.stringify(draft) });
      for (const line of draft.lines) {
        const added = await apiFetch(`/api/v1/fnb/orders/${order.id}/lines`, {
          method: 'POST',
          body: JSON.stringify(line),
        });
        if (!added.ok) {
          setError('The offline draft could not be applied to this check');
          return;
        }
      }
      localStorage.removeItem('bh_pos_draft');
      setDraftLines([]);
      setOfflineNote('');
    }
    const response = await apiFetch(`/api/v1/fnb/orders/${order.id}/fire`, { method: 'POST' });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: 'The check could not be fired' }));
      setError(typeof body.message === 'string' ? body.message : 'The check could not be fired');
      return;
    }
    setOrder(await response.json() as Order);
    await loadStays();
  };

  const chargeRoom = async () => {
    if (!order) return;
    const stay = stays.find((item) => item.roomNumber === roomNumber.trim());
    if (!stay) {
      setError('Choose an in-house room');
      return;
    }
    setError('');
    const response = await apiFetch(`/api/v1/fnb/orders/${order.id}/room-charge`, {
      method: 'POST',
      body: JSON.stringify({
        bookingId: stay.bookingId,
        roomNumber: roomNumber.trim(),
        guestLastName: guestLastName.trim(),
      }),
    });
    if (!response.ok) {
      setError('The room charge was refused. Check the room and guest name.');
      return;
    }
    setOrder(null);
  };

  const settleCash = async () => {
    if (!order) return;
    setError('');
    const response = await apiFetch(`/api/v1/fnb/orders/${order.id}/cash`, { method: 'POST' });
    if (!response.ok) {
      setError('Cash settlement was refused');
      return;
    }
    setOrder(null);
  };

  if (loading) return <PageSkeleton variant="cards" label="Loading the restaurant floor" />;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Restaurant</div>
          <h1 className="page-title">POS floor</h1>
        </div>
      </div>
      {error && <div className="banner-error mb-4">{error}</div>}
      {offlineNote && <div className="mb-4 rounded border border-l-[3px] border-amber-200 border-l-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-800">{offlineNote}</div>}
      <div className="grid gap-6 xl:grid-cols-[220px_1fr_280px]">
        <div className="card">
          <h2 className="text-lg mb-3">Tables</h2>
          <div className="space-y-2">
            {tables.map((table) => (
              <button key={table.id} className="btn w-full" onClick={() => void openTable(table.id)}>
                {table.label}
              </button>
            ))}
          </div>
        </div>
        <div className="card">
          <h2 className="text-lg mb-3">Menu</h2>
          <div className="space-y-2">
            {items.map((item) => (
              <button
                key={item.id}
                className="w-full rounded border border-[color:var(--line)] px-3 py-2 text-left transition-colors enabled:hover:border-[color:var(--accent)] enabled:hover:bg-[color:var(--accent-soft)] disabled:opacity-50"
                disabled={!order || order.status !== 'OPEN'}
                onClick={() => void addItem(item.id)}
              >
                <span className="font-medium">{item.name}</span>
                <span className="float-right">{rupees(item.pricePaise)}</span>
                <div className="text-xs text-gray-500">{item.category}</div>
              </button>
            ))}
          </div>
        </div>
        <div className="card">
          <h2 className="text-lg mb-3">{order ? `Table ${order.tableLabel}` : 'No check open'}</h2>
          {order && (
            <>
              <ul className="space-y-2 mb-4">
                {order.lines.map((line) => (
                  <li key={line.id} className="text-sm">{line.quantity} × {line.name}</li>
                ))}
              </ul>
              <div className="text-sm mb-4">Total {rupees(order.totalPaise)} · {order.status}</div>
              {order.status === 'OPEN' && (
                <button className="btn btn-primary w-full" onClick={() => void fire()}>Fire to kitchen</button>
              )}
              {order.status === 'FIRED' && (
                <div className="space-y-3">
                  <button className="btn w-full" onClick={() => void settleCash()}>Settle cash</button>
                  <label className="label" htmlFor="room-number">Room number</label>
                  <input id="room-number" className="input" value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)} />
                  <label className="label" htmlFor="guest-last-name">Guest last name</label>
                  <input id="guest-last-name" className="input" value={guestLastName} onChange={(event) => setGuestLastName(event.target.value)} />
                  <button className="btn btn-primary w-full" onClick={() => void chargeRoom()}>Charge room</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
