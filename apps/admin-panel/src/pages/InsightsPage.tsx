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
      <div className="page-header">
        <div>
          <div className="page-kicker">Insights</div>
          <h1 className="page-title">{data?.propertyName ?? 'Property'} performance</h1>
          <p className="page-lead">
            Operations tiles refresh from a short-lived snapshot. Executive rows are read from the warehouse.
          </p>
        </div>
      </div>
      {error && <div className="banner-error mb-4">{error}</div>}
      {loading && <PageSkeleton variant="cards" label="Loading insights" compact />}
      {data && (
        <div className="mb-6 flex flex-wrap gap-3">
          <button className="btn btn-primary" type="button" onClick={() => void refresh()}>Refresh warehouse</button>
          {canExport && (
            <button className="btn" type="button" onClick={() => void exportCsv()}>Export CSV</button>
          )}
        </div>
      )}
      {data && (
        <>
          <div className="mb-8 grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-3">
            <div className="card"><div className="figure-label">Occupancy</div><div className="figure-value">{percent(data.ops.occupancyRate)}</div><div className="mt-2 text-sm text-[color:var(--ink-soft)]">{data.ops.occupiedRooms} of {data.ops.sellableRooms} rooms</div></div>
            <div className="card"><div className="figure-label">Arrivals / departures</div><div className="figure-value">{data.ops.arrivalsToday} / {data.ops.departuresToday}</div></div>
            <div className="card"><div className="figure-label">Open checks</div><div className="figure-value">{data.ops.openChecks}</div></div>
            <div className="card"><div className="figure-label">Kitchen tickets</div><div className="figure-value">{data.ops.queuedTickets}</div><div className="mt-2 text-sm text-[color:var(--ink-soft)]">Oldest {data.ops.oldestTicketMinutes} min</div></div>
            <div className="card"><div className="figure-label">Spa today</div><div className="figure-value">{data.ops.spaAppointmentsToday}</div></div>
            <div className="card"><div className="figure-label">Room discrepancies</div><div className="figure-value">{data.ops.roomDiscrepancies}</div></div>
          </div>
          {!data.warehouseReady && <p className="text-sm mb-4">Refresh the warehouse to load executive history.</p>}
          <div className="card overflow-auto">
            <h2 className="text-lg mb-3">Last 14 business dates</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[color:var(--ink-soft)]">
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
                  <tr key={row.businessDate} className="border-t border-[color:var(--line)]">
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
