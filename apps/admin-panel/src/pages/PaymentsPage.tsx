import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface PaymentRow {
  id: string;
  bookingId: string;
  confirmationNumber: string | null;
  guestName: string | null;
  entryType: string;
  paymentMethod: string;
  amount: string;
  createdAt: string;
}

export function PaymentsPage() {
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/v1/payments')
      .then(async (response) => {
        if (response.ok) setRows(await response.json());
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageSkeleton variant="table" label="Loading payments" />;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Guest services</div>
          <h1 className="page-title">Payments and invoices</h1>
          <p className="page-lead">Receipts post to the stay folio. Card numbers are never stored.</p>
        </div>
      </div>
      <div className="card overflow-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500">
            <tr>
              <th className="py-2">Guest</th>
              <th>Reservation</th>
              <th>Amount</th>
              <th>Method</th>
              <th>Type</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-[color:var(--line)]">
                <td className="py-3">{row.guestName}</td>
                <td>{row.confirmationNumber}</td>
                <td>₹{row.amount}</td>
                <td>{row.paymentMethod}</td>
                <td>{row.entryType}</td>
                <td><Link className="text-link" to={`/reservations/${row.bookingId}`}>View</Link></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td className="py-6 text-gray-500" colSpan={6}>No receipts yet. Open a reservation and record the payment there.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
