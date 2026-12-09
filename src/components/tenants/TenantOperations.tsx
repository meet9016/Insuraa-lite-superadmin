/**
 * Super Admin operations on one client, shown on the client page:
 * - Infrastructure: workspace status, Atlas organization / project / M0 cluster references,
 *   database name and user (never passwords or connection strings), data-migration status explained in plain words (MigrationNote).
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
import { formatDate, formatDateTime, timeAgo, workspaceLabel, workspaceVariant } from '@/lib/utils';
import { CleanupStatus, cleanupActive } from './CleanupStatus';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { LoadingBlock } from '@/components/ui/States';

/** section: 'infrastructure' (workspace + provisioning jobs), 'people' (members + invitations) or both. */
/** lifecycleState: the client's state, so a deleted client's workspace reads "Database deleted". */
export const TenantOperations: React.FC<{ tenantId: string; section?: 'all' | 'infrastructure' | 'people'; lifecycleState?: string }> = ({ tenantId, section = 'all', lifecycleState }) => {
  const confirm = useConfirm();
  const show = (part: 'infrastructure' | 'people') => section === 'all' || section === part;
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
    if (confirmText && !(await confirm({ title: 'Please confirm', message: confirmText, confirmLabel: 'Continue', tone: /(delete|remove|revoke|disable|clean ?up|stop|block|suspend|cancel)/i.test(confirmText) ? 'danger' : 'primary' }))) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(done);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'That didn’t work. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const needsProvisioning = !!infra && (infra.workspaceStatus === 'LEGACY_SHARED' ? !infra.project : infra.workspaceStatus === 'NOT_STARTED');
  const lifecycleAllows = !!infra?.provisioning?.allowed;
  const canProvision = needsProvisioning && lifecycleAllows;
  const ref = (label: string, value: React.ReactNode) => (
    <div><p className="text-[13px] font-semibold text-slate-500">{label}</p><p className="text-[13px] font-medium text-slate-900 break-all mt-0.5">{value ?? '—'}</p></div>
  );

  return (
    <div className="space-y-6" data-testid="tenant-operations">
      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
      {notice && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">{notice}</div>}

      {show('infrastructure') && (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <span className="flex items-center gap-2 font-semibold text-slate-900"><Server className="w-4 h-4 text-primary-600" />Infrastructure</span>
          <div className="flex items-center gap-2">
            {infra && <Badge variant={workspaceVariant(infra.workspaceStatus, lifecycleState)}>{workspaceLabel(infra.workspaceStatus, lifecycleState)}</Badge>}
            <button onClick={() => load()} className="p-1.5 text-slate-400 hover:text-slate-700" title="Refresh"><RefreshCw className="w-4 h-4" /></button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!infra ? (
            <LoadingBlock lines={3} />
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
              {infra.migration && infra.migration.status !== 'NOT_REQUIRED' && <MigrationNote status={infra.migration.status} tenantId={tenantId} />}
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
                  <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 flex flex-col sm:flex-row sm:items-center gap-3">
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
                <table className="ins-table w-full text-left text-[13px] [&_th]:py-3 [&_th]:pr-4 [&_td]:py-3 [&_td]:pr-4">
                  <thead className="text-[13px] font-semibold text-slate-500 border-b border-slate-900/[0.06]">
                    <tr><th className="py-2">Job</th><th>Status</th><th>Step</th><th>Attempts</th><th>Error</th><th>Next retry</th><th /></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/[0.06]">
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
                            {j.atlasError && <div className="text-[12px] text-slate-500">Atlas {j.atlasError.status ?? ''} {j.atlasError.code ?? ''}{j.atlasError.operation ? ` · ${j.atlasError.operation}` : ''}</div>}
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
      )}

      {show('people') && (
      <>
      <Card>
        <CardHeader><span className="flex items-center gap-2 font-semibold text-slate-900"><Users className="w-4 h-4 text-primary-600" />Users</span></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
          <table className="ins-table w-full text-left text-[13px] [&_th]:py-3 [&_th]:pr-4 [&_td]:py-3 [&_td]:pr-4">
            <thead className="text-slate-500 text-[12px] border-b border-slate-900/[0.06]">
              <tr><th>User</th><th>Role</th><th>Status</th><th>Last active</th><th>Last login</th><th /></tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="py-2"><p className="font-medium text-slate-900">{m.user?.name ?? '—'}</p><p className="text-slate-500">{m.user?.email}</p></td>
                  <td><Badge>{m.role}</Badge></td>
                  <td><Badge variant={m.status === 'active' ? 'success' : 'neutral'}>{m.status}</Badge></td>
                  <td className="text-slate-600 whitespace-nowrap" title={m.lastActiveAt ? formatDateTime(m.lastActiveAt) : undefined}>{m.lastActiveAt ? timeAgo(m.lastActiveAt) : <span className="text-slate-400">—</span>}</td>
                  <td className="text-slate-600 whitespace-nowrap">
                    {m.lastLoginAt ? (
                      <span title={formatDateTime(m.lastLoginAt)}>{timeAgo(m.lastLoginAt)}</span>
                    ) : m.user?.lastLoginAt ? (
                      <span title="Before login tracking per client started: the person's last sign-in to Insuraa">{formatDate(m.user.lastLoginAt)}<span className="block text-[11.5px] text-slate-400">earlier sign-in</span></span>
                    ) : (
                      <span className="text-slate-400">Never</span>
                    )}
                  </td>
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
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><span className="flex items-center gap-2 font-semibold text-slate-900"><Mail className="w-4 h-4 text-primary-600" />Invitations</span></CardHeader>
        <CardContent>
          {invitations.length === 0 ? (
            <p className="text-xs text-slate-400">No invitations.</p>
          ) : (
            <table className="ins-table w-full text-left text-[13px] [&_th]:py-3 [&_th]:pr-4 [&_td]:py-3 [&_td]:pr-4">
              <tbody className="divide-y divide-slate-900/[0.06]">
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
      </>
      )}
    </div>
  );
};

/**
 * Data migration in plain words. A client that started on the shared database (LEGACY_SHARED) and was
 * provisioned later has its own, still empty, database: its data is copied over by a backend command
 * (npm run tenants:migrate), which then switches the client to it. Until then it keeps working on the
 * shared database, so nothing is urgent.
 */
const MigrationNote: React.FC<{ status: string; tenantId: string }> = ({ status, tenantId }) => {
  const command = `npm run tenants:migrate -- --tenant=${tenantId}`;
  const code = (text: string) => <code className="block mt-1 px-2.5 py-1.5 rounded-lg bg-white/70 font-mono text-[12px] text-slate-900 break-all select-all">{text}</code>;

  if (status === 'READY_TO_MIGRATE') {
    return (
      <div className="p-4 rounded-xl bg-sky-50 border border-sky-200/70 text-[13px] text-sky-900 space-y-2" data-testid="migration-note">
        <p className="font-semibold">One step left: move this client’s data into its own database</p>
        <p>
          This client started on the <strong>shared database</strong>. Its own Atlas database has now been created, but it is still empty, so the client keeps using the shared one.
          Nothing is broken and nothing is urgent: the client works normally until you do this.
        </p>
        <p>To finish, run these on the server where the backend is installed (in the backend folder):</p>
        <ol className="list-decimal pl-5 space-y-2">
          <li>
            Check first (copies nothing, only counts the records):
            {code(`${command} --dry-run`)}
          </li>
          <li>
            Copy the data. It copies customers, policies, claims and the rest, checks every record arrived, then switches the client to its own database:
            {code(command)}
          </li>
        </ol>
        <p className="text-sky-800">The data on the shared database is not deleted. After it finishes, this card shows “Ready” and the client uses its own database.</p>
      </div>
    );
  }
  if (status === 'IN_PROGRESS') {
    return <p className="p-3 rounded-xl bg-sky-50 border border-sky-200/70 text-[13px] text-sky-900">Data is being copied into this client’s own database. Refresh in a minute.</p>;
  }
  if (status === 'FAILED') {
    return (
      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200/70 text-[13px] text-rose-800 space-y-1">
        <p className="font-semibold">Copying the data did not finish</p>
        <p>The client still uses the shared database, so nothing was lost. Check the command’s output on the server, then run it again:</p>
        {code(command)}
      </div>
    );
  }
  if (status === 'VERIFIED') {
    return <p className="p-3 rounded-xl bg-emerald-50 border border-emerald-200/70 text-[13px] text-emerald-800">Data moved and checked: this client now uses its own database.</p>;
  }
  return <p className="text-[13px] text-slate-600">Data migration: {status}</p>;
};
