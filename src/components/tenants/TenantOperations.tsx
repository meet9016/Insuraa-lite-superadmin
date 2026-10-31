/**
 * Super Admin operations on one client, shown on the client page:
 * - Infrastructure: workspace status, Atlas organization / project / M0 cluster references,
 *   database name and user (never passwords or connection strings), data-migration status.
 * - Provisioning jobs: step, attempts, safe error code, next retry; retry, mark for review and
 *   clean up (failed jobs only; runs in the background, progress shown per job).
 *   "Provision" starts it for clients without their own database, and only when the backend says the
 *   client's lifecycle allows it (never while being deleted or deleted, trial over, suspended); the
 *   reason is shown otherwise. Retry is hidden in the same cases. The backend re-checks every request.
 * - Members: role and status; deactivate or reactivate a membership.
 * - Invitations: status and email delivery; resend or revoke.
 * Every action is audited by the backend.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Server, Users, Mail, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { InvitationView, MemberView, TenantInfrastructure } from '@/types';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatDate, formatDateTime, workspaceVariant } from '@/lib/utils';
import { CleanupStatus, cleanupActive } from './CleanupStatus';

export const TenantOperations: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const [infra, setInfra] = useState<TenantInfrastructure | null>(null);
  const [members, setMembers] = useState<MemberView[]>([]);
  const [invitations, setInvitations] = useState<InvitationView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [i, m, inv] = await Promise.all([
        api.get(`/v1/platform/tenants/${tenantId}/infrastructure`),
        api.get(`/v1/platform/tenants/${tenantId}/members`),
        api.get(`/v1/platform/tenants/${tenantId}/invitations`),
      ]);
      setInfra(i.data.data);
      setMembers(m.data.data);
      setInvitations(inv.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load infrastructure details.'));
    }
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh while provisioning or a cleanup is in progress.
  useEffect(() => {
    const busyJobs = infra?.jobs.some((j) => cleanupActive(j) || ['PENDING', 'PROVISIONING'].includes(j.status));
    if (!infra || (!busyJobs && !['PENDING', 'PROVISIONING', 'NOT_STARTED'].includes(infra.workspaceStatus))) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [infra, load]);

  const act = async (fn: () => Promise<unknown>, done: string, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(done);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'That did not work.'));
    } finally {
      setBusy(false);
    }
  };

  const needsProvisioning = !!infra && (infra.workspaceStatus === 'LEGACY_SHARED' ? !infra.project : infra.workspaceStatus === 'NOT_STARTED');
  const lifecycleAllows = !!infra?.provisioning?.allowed;
  const canProvision = needsProvisioning && lifecycleAllows;
  const ref = (label: string, value: React.ReactNode) => (
    <div><p className="text-[11px] uppercase tracking-wider text-slate-400">{label}</p><p className="text-xs text-slate-800 break-all">{value ?? '—'}</p></div>
  );

  return (
    <div className="space-y-6" data-testid="tenant-operations">
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
      {notice && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">{notice}</div>}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <span className="flex items-center gap-2 font-semibold text-slate-900"><Server className="w-4 h-4 text-primary-600" />Infrastructure</span>
          <div className="flex items-center gap-2">
            {infra && <Badge variant={workspaceVariant(infra.workspaceStatus)}>{infra.workspaceStatus.replace(/_/g, ' ')}</Badge>}
            <button onClick={() => load()} className="p-1.5 text-slate-400 hover:text-slate-700" title="Refresh"><RefreshCw className="w-4 h-4" /></button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!infra ? (
            <p className="text-xs text-slate-400">Loading...</p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {ref('Atlas organization', infra.organization ? `${infra.organization.name} (${infra.organization.atlasOrgId})` : null)}
                {ref('Atlas project', infra.project ? `${infra.project.name}${infra.project.atlasProjectId ? ` (${infra.project.atlasProjectId})` : ''}` : null)}
                {ref('Cluster', infra.cluster ? `${infra.cluster.name} · ${infra.cluster.tier} · ${infra.cluster.provider} ${infra.cluster.region}` : null)}
                {ref('Cluster state', infra.cluster ? `${infra.cluster.stateName} / ${infra.cluster.connectionStatus}` : null)}
                {ref('Database', infra.databaseName)}
                {ref('Database user', infra.databaseUser)}
                {ref('Credential stored (encrypted)', infra.hasDatabaseCredential ? 'yes' : 'no')}
                {ref('Ready since', infra.readyAt ? formatDateTime(infra.readyAt) : null)}
              </div>
              {infra.migration && infra.migration.status !== 'NOT_REQUIRED' && (
                <p className="text-xs text-slate-600">
                  Data migration: <strong>{infra.migration.status}</strong>
                  {infra.migration.status === 'READY_TO_MIGRATE' && ' — run `npm run tenants:migrate -- --tenant=' + tenantId + '` on the backend (dry run first with --dry-run).'}
                </p>
              )}
              {needsProvisioning && !lifecycleAllows && (
                <p className="text-xs text-slate-500" data-testid="provisioning-unavailable">Provisioning is not available: {infra.provisioning?.reason ?? 'not allowed in this state.'}</p>
              )}
              {canProvision && (
                <Button size="sm" disabled={busy} onClick={() => act(() => api.post(`/v1/platform/tenants/${tenantId}/provision`), 'Provisioning started.', 'Create this client’s own Atlas project and free M0 cluster now?')}>
                  Provision dedicated database
                </Button>
              )}
              {(() => {
                // The latest job, when it needs a decision: clear buttons, not just links in the table.
                const latest = infra.jobs[0];
                if (!latest || !['FAILED_NEEDS_REVIEW', 'WAITING_CAPACITY'].includes(latest.status) || cleanupActive(latest)) return null;
                const retryAllowed = lifecycleAllows && infra.workspaceStatus !== 'READY';
                return (
                  <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 text-xs text-rose-800">
                      <p className="font-semibold">Provisioning stopped: {latest.errorCode ?? latest.status}</p>
                      {latest.atlasError && (
                        <p className="mt-0.5">Atlas said {latest.atlasError.status ?? ''} {latest.atlasError.code ?? ''}{latest.atlasError.operation ? ` on ${latest.atlasError.operation}` : ''}</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {retryAllowed && <Button size="sm" disabled={busy} onClick={() => act(() => api.post(`/v1/platform/provisioning/jobs/${latest.id}/retry`), 'Job queued again.')}>Retry provisioning</Button>}
                      {latest.status === 'FAILED_NEEDS_REVIEW' && latest.cleanup?.status !== 'COMPLETED' && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => api.post(`/v1/platform/provisioning/jobs/${latest.id}/cleanup`), 'Cleanup started. Atlas deletes clusters in the background; this page updates as it progresses.', 'Delete the database user, cluster and project this job created for this client?')}>Clean up</Button>
                      )}
                    </div>
                  </div>
                );
              })()}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[11px] uppercase text-slate-400">
                    <tr><th className="py-2">Job</th><th>Status</th><th>Step</th><th>Attempts</th><th>Error</th><th>Next retry</th><th /></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {infra.jobs.length === 0 ? (
                      <tr><td colSpan={7} className="py-3 text-slate-400">No provisioning jobs.</td></tr>
                    ) : (
                      infra.jobs.map((j) => (
                        <tr key={j.id}>
                          <td className="py-2">{formatDate(j.createdAt)}</td>
                          <td><Badge variant={workspaceVariant(j.status)}>{j.status.replace(/_/g, ' ')}</Badge><CleanupStatus job={j} /></td>
                          <td>{j.currentStep ? `${j.stepNumber}/${j.totalSteps} ${j.currentStep}` : '—'}</td>
                          <td>{j.attempts}/{j.maxAttempts}</td>
                          <td className="text-rose-600">
                            {j.errorCode ?? '—'}
                            {j.atlasError && <div className="text-[11px] text-slate-500">Atlas {j.atlasError.status ?? ''} {j.atlasError.code ?? ''}{j.atlasError.operation ? ` · ${j.atlasError.operation}` : ''}</div>}
                          </td>
                          <td>{j.nextRetryAt ? formatDateTime(j.nextRetryAt) : '—'}</td>
                          <td className="text-right space-x-2 whitespace-nowrap">
                            {['FAILED_NEEDS_REVIEW', 'WAITING_CAPACITY'].includes(j.status) && !cleanupActive(j) && lifecycleAllows && (
                              <button className="text-primary-600 hover:underline" disabled={busy} onClick={() => act(() => api.post(`/v1/platform/provisioning/jobs/${j.id}/retry`), 'Job queued again.')}>Retry</button>
                            )}
                            {['PENDING', 'PROVISIONING', 'WAITING_CAPACITY'].includes(j.status) && (
                              <button className="text-amber-600 hover:underline" disabled={busy} onClick={() => act(() => api.post(`/v1/platform/provisioning/jobs/${j.id}/review`), 'Job marked for review.', 'Stop automatic retries and mark this job for review?')}>Review</button>
                            )}
                            {j.status === 'FAILED_NEEDS_REVIEW' && !cleanupActive(j) && j.cleanup?.status !== 'COMPLETED' && (
                              <button className="text-rose-600 hover:underline" disabled={busy} onClick={() => act(() => api.post(`/v1/platform/provisioning/jobs/${j.id}/cleanup`), 'Cleanup started. Atlas deletes clusters in the background; this page updates as it progresses.', 'Delete the database user, cluster and project this job created for this client?')}>Clean up</button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><span className="flex items-center gap-2 font-semibold text-slate-900"><Users className="w-4 h-4 text-primary-600" />Members</span></CardHeader>
        <CardContent>
          <table className="w-full text-left text-xs">
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="py-2"><p className="font-medium text-slate-900">{m.user?.name ?? '—'}</p><p className="text-slate-500">{m.user?.email}</p></td>
                  <td><Badge>{m.role}</Badge></td>
                  <td><Badge variant={m.status === 'active' ? 'success' : 'neutral'}>{m.status}</Badge></td>
                  <td className="text-slate-500">{m.user?.lastLoginAt ? `last login ${formatDate(m.user.lastLoginAt)}` : 'never signed in'}</td>
                  <td className="text-right">
                    {m.role !== 'owner' && (m.status === 'active' ? (
                      <button className="text-rose-600 hover:underline" disabled={busy} onClick={() => act(() => api.patch(`/v1/platform/tenants/${tenantId}/members/${m.id}/status`, { status: 'disabled' }), 'Membership deactivated.', `Remove ${m.user?.name ?? 'this member'}'s access to this client?`)}>Deactivate</button>
                    ) : (
                      <button className="text-primary-600 hover:underline" disabled={busy} onClick={() => act(() => api.patch(`/v1/platform/tenants/${tenantId}/members/${m.id}/status`, { status: 'active' }), 'Membership reactivated.')}>Reactivate</button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><span className="flex items-center gap-2 font-semibold text-slate-900"><Mail className="w-4 h-4 text-primary-600" />Invitations</span></CardHeader>
        <CardContent>
          {invitations.length === 0 ? (
            <p className="text-xs text-slate-400">No invitations.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <tbody className="divide-y divide-slate-100">
                {invitations.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2 font-medium text-slate-900">{i.email}</td>
                    <td><Badge>{i.role}</Badge></td>
                    <td><Badge variant={i.status === 'ACCEPTED' ? 'success' : i.status === 'PENDING' ? 'info' : 'neutral'}>{i.status}</Badge></td>
                    <td className={i.emailStatus === 'FAILED' ? 'text-rose-600' : 'text-slate-500'}>email {i.emailStatus.toLowerCase()} · sent {i.sendCount}×</td>
                    <td className="text-slate-500">expires {formatDate(i.expiresAt)}</td>
                    <td className="text-right space-x-2 whitespace-nowrap">
                      {['PENDING', 'EXPIRED'].includes(i.status) && (
                        <button className="text-primary-600 hover:underline" disabled={busy} onClick={() => act(() => api.post(`/v1/platform/tenants/${tenantId}/invitations/${i.id}/resend`), `Invitation sent again to ${i.email}.`)}>Resend</button>
                      )}
                      {i.status === 'PENDING' && (
                        <button className="text-rose-600 hover:underline" disabled={busy} onClick={() => act(() => api.delete(`/v1/platform/tenants/${tenantId}/invitations/${i.id}`), 'Invitation revoked.', `Revoke the invitation for ${i.email}?`)}>Revoke</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
