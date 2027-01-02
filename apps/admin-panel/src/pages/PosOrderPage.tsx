import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface MenuItem {
  id: string;
  name: string;
  category: string;
  pricePaise: number;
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
  seats?: number;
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

export function PosOrderPage() {
  const { tableId } = useParams();
  const navigate = useNavigate();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [order, setOrder] = useState<Order | null>(null);
  const [stays, setStays] = useState<Stay[]>([]);
  const [roomNumber, setRoomNumber] = useState('');
  const [guestLastName, setGuestLastName] = useState('');
  const [error, setError] = useState('');
  const [offlineNote, setOfflineNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [draftLines, setDraftLines] = useState<Array<{ menuItemId: string; quantity: number }>>([]);

  const categories = useMemo(() => [...new Set(items.map((item) => item.category))], [items]);
  const visible = items.filter((item) => item.category === category);

  const loadStays = async () => {
    const staysResponse = await apiFetch('/api/v1/fnb/in-house');
    if (staysResponse.ok) {
      setStays(await staysResponse.json() as Stay[]);
    }
  };

  useEffect(() => {
    if (!tableId) return;
    const open = async () => {
      const catalog = await apiFetch('/api/v1/fnb/catalog');
      if (!catalog.ok) {
        setError('The restaurant menu could not be loaded');
        setLoading(false);
        return;
      }
      const data = await catalog.json() as { items: MenuItem[] };
      setItems(data.items);
      if (data.items[0]) setCategory(data.items[0].category);
      const response = await apiFetch('/api/v1/fnb/orders', {
        method: 'POST',
        body: JSON.stringify({ tableId }),
      });
      if (!response.ok) {
        setError('That table could not be opened');
        setLoading(false);
        return;
      }
      const next = await response.json() as Order;
      setOrder(next);
      if (next.status === 'FIRED') await loadStays();
      setLoading(false);
    };
    void open();
  }, [tableId]);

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
    navigate('/pos');
  };

  const settleCash = async () => {
    if (!order) return;
    setError('');
    const response = await apiFetch(`/api/v1/fnb/orders/${order.id}/cash`, { method: 'POST' });
    if (!response.ok) {
      setError('Cash settlement was refused');
      return;
    }
    navigate('/pos');
  };

  if (loading) return <PageSkeleton variant="cards" label="Opening the table check" />;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Restaurant</div>
          <h1 className="page-title">{order ? `Table ${order.tableLabel}` : 'Table order'}</h1>
          {order?.seats ? <p className="page-lead">{order.seats} seats on this check</p> : null}
        </div>
        <Link className="btn" to="/pos">Back to floor</Link>
      </div>
      {error && <div className="banner-error mb-4">{error}</div>}
      {offlineNote && <div className="mb-4 rounded border border-l-[3px] border-amber-200 border-l-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-800">{offlineNote}</div>}
      <div className="pos-order-shell">
        <section className="pos-order-menu">
          <div className="pos-cat-tiles" role="tablist" aria-label="Menu categories">
            {categories.map((item) => {
              const count = items.filter((menuItem) => menuItem.category === item).length;
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={item === category}
                  className={item === category ? 'is-active' : ''}
                  onClick={() => setCategory(item)}
                >
                  <strong>{item}</strong>
                  <span>{count} {count === 1 ? 'item' : 'items'}</span>
                </button>
              );
            })}
          </div>
          <div className="pos-order-grid">
            {visible.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={order?.status !== 'OPEN'}
                onClick={() => void addItem(item.id)}
              >
                <span className="pos-item-mark" aria-hidden="true">{item.name.slice(0, 1)}</span>
                <span>{item.name}</span>
                <strong>{rupees(item.pricePaise)}</strong>
              </button>
            ))}
          </div>
        </section>
        <aside className="pos-order-ticket">
          <div className="pos-ticket-head">
            <span>Table</span>
            <strong>{order?.tableLabel ?? '—'}</strong>
          </div>
          {order && (
            <>
              <ul>
                {order.lines.map((line) => (
                  <li key={line.id}>
                    <span className="pos-line-qty">{line.quantity}</span>
                    <span>{line.name}</span>
                    <span>{rupees(line.unitPricePaise * line.quantity)}</span>
                  </li>
                ))}
              </ul>
              <div className="pos-order-total">
                <span>Total</span>
                <strong>{rupees(order.totalPaise)}</strong>
              </div>
              <div className="pos-ticket-status">{order.status}</div>
              {order.status === 'OPEN' && (
                <button className="pos-fire" type="button" onClick={() => void fire()}>Fire to kitchen</button>
              )}
              {order.status === 'FIRED' && (
                <div className="space-y-3">
                  <button className="btn w-full" type="button" onClick={() => void settleCash()}>Settle cash</button>
                  <label className="pos-field" htmlFor="room-number">
                    <span>Room number</span>
                    <input id="room-number" className="input" value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)} />
                  </label>
                  <label className="pos-field" htmlFor="guest-last-name">
                    <span>Guest last name</span>
                    <input id="guest-last-name" className="input" value={guestLastName} onChange={(event) => setGuestLastName(event.target.value)} />
                  </label>
                  <button className="pos-fire" type="button" onClick={() => void chargeRoom()}>Charge room</button>
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
