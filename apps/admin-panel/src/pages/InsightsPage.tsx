import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';
import { useAuthStore } from '../lib/store/authStore';

interface OpsTile {
  businessDate: string;
  sellableRooms: number;
  occupiedRooms: number;
  occupancyRate: number | null;
  arrivalsToday: number;
  departuresToday: number;
  openChecks: number;
  queuedTickets: number;
  oldestTicketMinutes: number;
  spaAppointmentsToday: number;
  roomDiscrepancies: number;
  refreshedAt: string;
}

interface ExecRow {
  businessDate: string;
  occupiedRooms: number;
  sellableRooms: number;
  occupancyRate: number | null;
  roomRevenuePaise: number;
  fnbRevenuePaise: number;
  spaRevenuePaise: number;
  paymentsPaise: number;
  adrPaise: number | null;
  revparPaise: number | null;
}

interface InsightsPayload {
  propertyName: string;
  businessDate: string;
  ops: OpsTile;
  exec: ExecRow[];
  warehouseReady: boolean;
}

function rupees(paise: number | null) {
  if (paise == null) return '—';
  return `₹${(paise / 100).toFixed(2)}`;
}

function percent(value: number | null) {
  if (value == null) return '—';
  return `${Math.round(value * 100)}%`;
}

export function InsightsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const [data, setData] = useState<InsightsPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const canExport = role === 'OWNER' || role === 'SUPER_ADMIN';

  const load = async () => {
    const response = await apiFetch('/api/v1/insights');
    if (response.status === 403) {
      setError('Insights are available to managers and owners');
      setData(null);
      setLoading(false);
      return;
    }
    if (!response.ok) {
      setError('Insights could not be loaded');
      setLoading(false);
      return;
    }
    setError('');
    setData(await response.json() as InsightsPayload);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const refresh = async () => {
    const response = await apiFetch('/api/v1/insights/refresh', { method: 'POST' });
    if (!response.ok) {
      setError('Warehouse refresh did not finish');
      return;
    }
    setData(await response.json() as InsightsPayload);
  };

  const exportCsv = async () => {
    const response = await apiFetch('/api/v1/insights/export');
    if (!response.ok) {
      setError('Export was refused');
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'insights.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page">
      <div className="page-kicker">Insights</div>
      <h1 className="display text-4xl mt-1 mb-2">{data?.propertyName ?? 'Property'} performance</h1>
      <p className="text-sm text-[#5c6b80] mb-6">
        Operations tiles refresh from a short-lived snapshot. Executive rows are read from the warehouse.
      </p>
      {error && <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {loading && <PageSkeleton variant="cards" label="Loading insights" compact />}
      {data && (
        <div className="flex gap-3 mb-6">
          <button className="btn btn-primary" type="button" onClick={() => void refresh()}>Refresh warehouse</button>
          {canExport && (
            <button className="btn" type="button" onClick={() => void exportCsv()}>Export CSV</button>
          )}
        </div>
      )}
      {data && (
        <>
          <div className="grid gap-4 md:grid-cols-3 mb-8">
            <div className="card"><div className="text-xs uppercase tracking-wide text-[#5c6b80]">Occupancy</div><div className="text-2xl mt-1">{percent(data.ops.occupancyRate)}</div><div className="text-sm">{data.ops.occupiedRooms} of {data.ops.sellableRooms} rooms</div></div>
            <div className="card"><div className="text-xs uppercase tracking-wide text-[#5c6b80]">Arrivals / departures</div><div className="text-2xl mt-1">{data.ops.arrivalsToday} / {data.ops.departuresToday}</div></div>
            <div className="card"><div className="text-xs uppercase tracking-wide text-[#5c6b80]">Open checks</div><div className="text-2xl mt-1">{data.ops.openChecks}</div></div>
            <div className="card"><div className="text-xs uppercase tracking-wide text-[#5c6b80]">Kitchen tickets</div><div className="text-2xl mt-1">{data.ops.queuedTickets}</div><div className="text-sm">Oldest {data.ops.oldestTicketMinutes} min</div></div>
            <div className="card"><div className="text-xs uppercase tracking-wide text-[#5c6b80]">Spa today</div><div className="text-2xl mt-1">{data.ops.spaAppointmentsToday}</div></div>
            <div className="card"><div className="text-xs uppercase tracking-wide text-[#5c6b80]">Room discrepancies</div><div className="text-2xl mt-1">{data.ops.roomDiscrepancies}</div></div>
          </div>
          {!data.warehouseReady && <p className="text-sm mb-4">Refresh the warehouse to load executive history.</p>}
          <div className="card overflow-auto">
            <h2 className="text-lg mb-3">Last 14 business dates</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[#5c6b80]">
                  <th className="py-2">Date</th>
                  <th>Occupancy</th>
                  <th>ADR</th>
                  <th>RevPAR</th>
                  <th>Rooms</th>
                  <th>F&amp;B</th>
                  <th>Spa</th>
                  <th>Payments</th>
                </tr>
              </thead>
              <tbody>
                {data.exec.map((row) => (
                  <tr key={row.businessDate} className="border-t border-[#ece7dc]">
                    <td className="py-2">{row.businessDate}</td>
                    <td>{percent(row.occupancyRate)}</td>
                    <td>{rupees(row.adrPaise)}</td>
                    <td>{rupees(row.revparPaise)}</td>
                    <td>{rupees(row.roomRevenuePaise)}</td>
                    <td>{rupees(row.fnbRevenuePaise)}</td>
                    <td>{rupees(row.spaRevenuePaise)}</td>
                    <td>{rupees(row.paymentsPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
