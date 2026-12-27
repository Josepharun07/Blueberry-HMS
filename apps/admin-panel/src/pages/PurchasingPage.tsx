import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface StockRow {
  id: string;
  name: string;
  unit: string;
  quantityOnHand: number;
  parLevel: number;
  belowPar: boolean;
}

interface Supplier {
  id: string;
  name: string;
}

interface PurchaseOrder {
  id: string;
  status: string;
  supplierId: string;
}

interface Overview {
  suppliers: Supplier[];
  stock: StockRow[];
  orders: PurchaseOrder[];
}

export function PurchasingPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [supplierName, setSupplierName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const response = await apiFetch('/api/v1/purchasing');
    if (!response.ok) {
      setError('Purchasing could not be loaded');
      setLoading(false);
      return;
    }
    setData(await response.json() as Overview);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const addSupplier = async () => {
    setError('');
    const response = await apiFetch('/api/v1/purchasing/suppliers', {
      method: 'POST',
      body: JSON.stringify({ name: supplierName.trim() }),
    });
    if (!response.ok) {
      setError('The supplier could not be saved');
      return;
    }
    setSupplierName('');
    await load();
  };

  const setPar = async (id: string, parLevel: number) => {
    const response = await apiFetch(`/api/v1/purchasing/stock/${id}/par`, {
      method: 'POST',
      body: JSON.stringify({ parLevel }),
    });
    if (!response.ok) {
      setError('The par level could not be saved');
      return;
    }
    await load();
  };

  const orderBelowPar = async () => {
    if (!data?.suppliers[0]) {
      setError('Add a supplier before ordering');
      return;
    }
    const lines = data.stock
      .filter((item) => item.belowPar)
      .map((item) => ({ inventoryItemId: item.id, quantity: Math.max(1, item.parLevel - item.quantityOnHand) }));
    if (lines.length === 0) {
      setError('Nothing is below par');
      return;
    }
    const response = await apiFetch('/api/v1/purchasing/orders', {
      method: 'POST',
      body: JSON.stringify({ supplierId: data.suppliers[0].id, lines }),
    });
    if (!response.ok) {
      setError('The purchase order could not be placed');
      return;
    }
    await load();
  };

  const receive = async (id: string) => {
    const response = await apiFetch(`/api/v1/purchasing/orders/${id}/receive`, { method: 'POST' });
    if (!response.ok) {
      setError('The delivery could not be received');
      return;
    }
    await load();
  };

  if (loading) return <PageSkeleton variant="list" label="Loading purchasing" />;

  return (
    <div className="page">
      <div className="page-kicker">Stores</div>
      <h1 className="display text-4xl mt-1 mb-6">Purchasing and par levels</h1>
      {error && <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <div className="card mb-6">
        <h2 className="text-lg mb-3">Supplier</h2>
        <div className="flex gap-3">
          <input className="input" value={supplierName} onChange={(event) => setSupplierName(event.target.value)} />
          <button className="btn btn-primary" onClick={() => void addSupplier()}>Add supplier</button>
        </div>
        <ul className="mt-3 text-sm">
          {data?.suppliers.map((supplier) => <li key={supplier.id}>{supplier.name}</li>)}
        </ul>
      </div>
      <div className="card mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg">Stock</h2>
          <button className="btn btn-primary" onClick={() => void orderBelowPar()}>Order items below par</button>
        </div>
        <ul className="space-y-3">
          {data?.stock.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 text-sm">
              <span>{item.name} · {item.quantityOnHand} {item.unit}{item.belowPar ? ' · below par' : ''}</span>
              <label className="flex items-center gap-2">
                Par
                <input
                  className="input w-24"
                  type="number"
                  min={0}
                  defaultValue={item.parLevel}
                  onBlur={(event) => void setPar(item.id, Number(event.target.value))}
                />
              </label>
            </li>
          ))}
        </ul>
      </div>
      <div className="card">
        <h2 className="text-lg mb-3">Purchase orders</h2>
        <ul className="space-y-2 text-sm">
          {data?.orders.map((order) => (
            <li key={order.id} className="flex items-center justify-between">
              <span>{order.status}</span>
              {order.status === 'ORDERED' && (
                <button className="btn border" onClick={() => void receive(order.id)}>Receive</button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
