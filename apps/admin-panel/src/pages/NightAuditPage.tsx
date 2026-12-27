import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface ExceptionRow {
  code: string;
  message: string;
  refId: string;
}

interface AuditStatus {
  businessDate: string;
  canClose: boolean;
  exceptions: ExceptionRow[];
  run: { status: string } | null;
}

interface LockJob {
  id: string;
  action: string;
  status: string;
  detail: string | null;
}

export function NightAuditPage() {
  const [audit, setAudit] = useState<AuditStatus | null>(null);
  const [jobs, setJobs] = useState<LockJob[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const [auditResponse, lockResponse] = await Promise.all([
      apiFetch('/api/v1/night-audit'),
      apiFetch('/api/v1/locks/jobs'),
    ]);
    if (!auditResponse.ok) {
      setError('Night audit could not be loaded');
      setLoading(false);
      return;
    }
    setAudit(await auditResponse.json() as AuditStatus);
    if (lockResponse.ok) {
      setJobs(await lockResponse.json() as LockJob[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const run = async () => {
    setError('');
    const response = await apiFetch('/api/v1/night-audit/run', { method: 'POST' });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: 'Night audit was refused' }));
      setError(typeof body.message === 'string' ? body.message : 'Night audit was refused');
      return;
    }
    await load();
  };

  const markDone = async (id: string) => {
    const response = await apiFetch(`/api/v1/locks/jobs/${id}/done`, { method: 'POST' });
    if (!response.ok) {
      setError('The lock job could not be marked done');
      return;
    }
    await load();
  };

  if (loading) return <PageSkeleton variant="list" label="Loading night audit" />;

  return (
    <div className="page">
      <div className="page-kicker">Night audit</div>
      <h1 className="display text-4xl mt-1 mb-2">Close the business date</h1>
      <p className="text-sm text-gray-600 mb-6">
        The date closes only when departing stays are checked out and restaurant checks are settled. A lock job never blocks check-in.
      </p>
      {error && <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {audit && (
        <div className="card mb-6">
          <div className="text-sm text-gray-600">Open business date</div>
          <div className="display text-3xl mt-1">{audit.businessDate}</div>
          <div className="text-sm mt-2">{audit.canClose ? 'Ready to close' : 'Exceptions must be cleared first'}</div>
          <ul className="mt-4 space-y-2 text-sm">
            {audit.exceptions.map((item) => (
              <li key={`${item.code}-${item.refId}`}>{item.message}</li>
            ))}
          </ul>
          <button className="btn btn-primary mt-4" onClick={() => void run()}>Run night audit</button>
        </div>
      )}
      <div className="card">
        <h2 className="text-lg mb-3">Lock jobs</h2>
        <ul className="space-y-2 text-sm">
          {jobs.map((job) => (
            <li key={job.id} className="flex items-center justify-between gap-3">
              <span>{job.action} · {job.status}{job.detail ? ` · ${job.detail}` : ''}</span>
              {job.status === 'QUEUED' && (
                <button className="btn border" onClick={() => void markDone(job.id)}>Mark done</button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
