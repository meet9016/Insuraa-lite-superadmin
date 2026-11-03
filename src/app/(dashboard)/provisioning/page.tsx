/**
 * Provisioning jobs across all clients (GET /v1/platform/provisioning/jobs).
 *
 * Status counts at the top double as filters; search by client name. Per job: client, status,
 * current step, attempts, safe error code and next retry. Actions: retry (failed or waiting for
 * capacity), mark for review (stops automatic retries), clean up (failed jobs only; deletes what
 * the job created in Atlas; runs in the background and its progress is shown under the status).
 * Auto-refreshes every 10 seconds while jobs or cleanups are running.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Cog, Search } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { ProvisioningJobView } from '@/types';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatDateTime, workspaceVariant } from '@/lib/utils';
import { CleanupStatus, cleanupActive } from '@/components/tenants/CleanupStatus';

const STATUSES = ['PENDING', 'PROVISIONING', 'WAITING_CAPACITY', 'FAILED_NEEDS_REVIEW', 'COMPLETED'] as const;

export default function ProvisioningPage() {
  const [jobs, setJobs] = useState<ProvisioningJobView[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<string>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/v1/platform/provisioning/jobs', { params: { page, limit: 20, status: status || undefined, search: search.trim() || undefined } });
      setJobs(res.data.data);
      setCounts(res.data.meta?.counts ?? {});
      setTotalPages(res.data.meta?.totalPages || 1);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load provisioning jobs.'));
    }
  }, [page, status, search]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (!jobs.some((j) => j.status === 'PENDING' || j.status === 'PROVISIONING' || cleanupActive(j))) return;
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [jobs, load]);

  const act = async (path: string, done: string, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.post(path);
      setNotice(done);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'That did not work.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2"><Cog className="w-6 h-6 text-primary-600" />Provisioning</h1>
        <p className="text-xs text-slate-500 mt-1">Each client gets its own Atlas project and free M0 cluster. Paid tiers are never created automatically.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => { setStatus(''); setPage(1); }} className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border ${status === '' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-slate-600 border-slate-900/[0.1] hover:bg-slate-100'}`}>
          All ({Object.values(counts).reduce((a, b) => a + b, 0)})
        </button>
        {STATUSES.map((s) => (
          <button key={s} onClick={() => { setStatus(s); setPage(1); }} className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border ${status === s ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-slate-600 border-slate-900/[0.1] hover:bg-slate-100'}`}>
            {s.replace(/_/g, ' ')} ({counts[s] ?? 0})
          </button>
        ))}
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search by client name" className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-900/[0.12] rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500" />
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
      {notice && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">{notice}</div>}

      <Card>
        <CardContent className="p-0 overflow-x-auto rounded-card">
          <table className="w-full text-left text-[13px] [&_th]:py-3 [&_th]:pr-4 [&_td]:py-3 [&_td]:pr-4">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[13px] border-b border-slate-900/[0.06]">
              <tr><th className="px-5 py-2.5">Client</th><th>Status</th><th>Step</th><th>Attempts</th><th>Error</th><th>Next retry</th><th>Updated</th><th /></tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {jobs.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-slate-400">No provisioning jobs.</td></tr>
              ) : (
                jobs.map((j) => (
                  <tr key={j.id}>
                    <td className="px-5 py-2.5 font-medium"><Link href={`/tenants/${j.tenantId}`} className="text-primary-700 hover:underline">{j.tenantName ?? j.tenantId}</Link></td>
                    <td><Badge variant={workspaceVariant(j.status)}>{j.status.replace(/_/g, ' ')}</Badge>{j.leased && <span className="ml-1 text-[12px] text-slate-400">running</span>}<CleanupStatus job={j} /></td>
                    <td>{j.currentStep ? `${j.stepNumber}/${j.totalSteps} ${j.currentStep}` : '—'}</td>
                    <td>{j.attempts}/{j.maxAttempts}</td>
                    <td className="text-rose-600">
                      {j.errorCode ?? '—'}
                      {j.atlasError && <div className="text-[12px] text-slate-500">Atlas {j.atlasError.status ?? ''} {j.atlasError.code ?? ''}{j.atlasError.operation ? ` · ${j.atlasError.operation}` : ''}</div>}
                    </td>
                    <td>{j.nextRetryAt ? formatDateTime(j.nextRetryAt) : '—'}</td>
                    <td>{formatDateTime(j.updatedAt)}</td>
                    <td className="px-5 text-right space-x-2 whitespace-nowrap">
                      {['FAILED_NEEDS_REVIEW', 'WAITING_CAPACITY'].includes(j.status) && !cleanupActive(j) && (
                        <button className="text-primary-600 hover:underline" disabled={busy} onClick={() => act(`/v1/platform/provisioning/jobs/${j.id}/retry`, 'Job queued again.')}>Retry</button>
                      )}
                      {['PENDING', 'PROVISIONING', 'WAITING_CAPACITY'].includes(j.status) && (
                        <button className="text-amber-600 hover:underline" disabled={busy} onClick={() => act(`/v1/platform/provisioning/jobs/${j.id}/review`, 'Job marked for review.', 'Stop automatic retries and mark this job for review?')}>Review</button>
                      )}
                      {j.status === 'FAILED_NEEDS_REVIEW' && !cleanupActive(j) && j.cleanup?.status !== 'COMPLETED' && (
                        <button className="text-rose-600 hover:underline" disabled={busy} onClick={() => act(`/v1/platform/provisioning/jobs/${j.id}/cleanup`, 'Cleanup started. Atlas deletes clusters in the background; progress shows under the job status.', 'Delete the database user, cluster and project this job created?')}>Clean up</button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-xs text-slate-500">Page {page} of {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
