/**
 * The client's lifecycle on its Super Admin page: state, trial and retention dates, policy and AI
 * allowances, history of every state change, and permanent deletion.
 *
 * Deletion (only when the backend says CLEANUP_ELIGIBLE and the client never paid): the Super Admin
 * types the company name to confirm (POST /v1/platform/tenants/:id/deletion). Progress (step,
 * attempts, error) is shown and refreshed every 5 s while it runs; a deletion that stopped on an
 * error can be retried (POST .../deletion/retry). Nothing here is ever deleted automatically.
 *
 * Deletion audit trail: the backend's own audit entries for this client (GET .../audit?category=
 * deletion): who confirmed it, every completed step, every failure with its code, retries and the
 * end, with times. Nothing is invented here. The backend also says whether a background worker is
 * running; without one a deletion is refused (and one already accepted waits for a worker).
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { History, Trash2, RotateCcw, ShieldCheck, ListChecks, AlertTriangle } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { AuditEntry, TenantDetail } from '@/types';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { formatDate, formatDateTime, stateLabel, tenantStatusVariant } from '@/lib/utils';
import { LoadingBlock } from '@/components/ui/States';

const DELETION_STEPS = ['VERIFY_OWNERSHIP', 'DELETE_DB_USER', 'DELETE_CLUSTER', 'WAIT_CLUSTER_DELETED', 'DELETE_PROJECT', 'CLEAR_REGISTRY', 'DELETE_SHARED_DATA', 'REMOVE_ACCESS', 'FINALIZE'];
const STEP_TEXT: Record<string, string> = {
  VERIFY_OWNERSHIP: 'Checking the Atlas project belongs to this client',
  DELETE_DB_USER: 'Deleting the database user',
  DELETE_CLUSTER: 'Deleting the M0 cluster',
  WAIT_CLUSTER_DELETED: 'Waiting for Atlas to finish deleting the cluster',
  DELETE_PROJECT: 'Deleting the Atlas project',
  CLEAR_REGISTRY: 'Removing Insuraa’s infrastructure records',
  DELETE_SHARED_DATA: 'Removing shared-database data',
  REMOVE_ACCESS: 'Removing members, invitations and accounts',
  FINALIZE: 'Finishing',
};

/** One audit entry in plain words (codes and step names come from the backend). */
const describe = (e: AuditEntry): { text: string; tone: 'ok' | 'bad' | 'info' } => {
  const md = e.metadata as { step?: string; next?: string; errorCode?: string; attempts?: number; willRetry?: boolean; members?: number; accountsRemoved?: number; atlas?: { status?: number; code?: string; operation?: string } };
  // Atlas's own reason, e.g. "Atlas 403 IP_ADDRESS_NOT_ON_ACCESS_LIST on GET /groups/:id".
  const atlasReason = md.atlas ? ` · Atlas ${[md.atlas.status, md.atlas.code].filter(Boolean).join(' ')}${md.atlas.operation ? ` on ${md.atlas.operation}` : ''}` : '';
  switch (e.action) {
    case 'tenant.deletion.requested':
      return { text: 'Deletion confirmed (company name typed)', tone: 'info' };
    case 'tenant.deletion.step_completed':
      return { text: `Done: ${STEP_TEXT[md.step ?? ''] ?? md.step}`, tone: 'ok' };
    case 'tenant.deletion.step_failed':
      return { text: `Failed: ${STEP_TEXT[md.step ?? ''] ?? md.step} — ${md.errorCode ?? 'error'} (attempt ${md.attempts ?? '?'}${md.willRetry ? ', retrying automatically' : ', stopped'})${atlasReason}`, tone: 'bad' };
    case 'tenant.deletion.retried':
      return { text: 'Retry requested', tone: 'info' };
    case 'tenant.deletion.access_removed':
      return { text: `Access removed: ${md.members ?? 0} member(s), ${md.accountsRemoved ?? 0} account(s) deleted (people in other companies keep theirs)`, tone: 'ok' };
    case 'tenant.deleted':
      return { text: 'Deletion completed: client kept as a DELETED record', tone: 'ok' };
    default:
      return { text: e.action, tone: 'info' };
  }
};

const Row = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex justify-between gap-3">
    <span className="text-slate-500">{label}</span>
    <span className="font-medium text-slate-900 text-right">{value ?? '—'}</span>
  </div>
);

export const LifecycleCard: React.FC<{ detail: TenantDetail; onChanged: () => Promise<void> | void }> = ({ detail, onChanged }) => {
  const { tenant, lifecycle } = detail;
  const [open, setOpen] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deleting = lifecycle.storedState === 'DELETION_IN_PROGRESS';
  const deletion = lifecycle.deletion;
  const stopped = deleting && !deletion?.nextAttemptAt && !!deletion?.errorCode;
  const canDelete = lifecycle.storedState === 'CLEANUP_ELIGIBLE' && !lifecycle.convertedAt;
  const workerAvailable = lifecycle.deletionWorker?.available ?? false;
  const e = tenant.entitlements;
  const [trail, setTrail] = useState<AuditEntry[] | null>(null);
  const [trailError, setTrailError] = useState<string | null>(null);
  const hasDeletion = !!deletion && (deleting || lifecycle.state === 'DELETED');

  const loadTrail = useCallback(async () => {
    try {
      const res = await api.get(`/v1/platform/tenants/${tenant._id}/audit`, { params: { category: 'deletion' } });
      setTrail(res.data.data as AuditEntry[]);
      setTrailError(null);
    } catch (err) {
      setTrailError(getErrorMessage(err, 'Could not load the deletion audit trail.'));
    }
  }, [tenant._id]);

  // Reload the trail whenever the deletion moves on (the card itself refreshes every 5 s).
  useEffect(() => {
    if (hasDeletion) void loadTrail();
  }, [hasDeletion, loadTrail, deletion?.step, deletion?.attempts, deletion?.errorCode, lifecycle.state]);

  // Keep the progress fresh while a deletion runs.
  useEffect(() => {
    if (!deleting) return;
    const t = setInterval(() => void onChanged(), 5000);
    return () => clearInterval(t);
  }, [deleting, onChanged]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setOpen(false);
      setConfirmName('');
      await onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const stepIndex = deletion?.step ? DELETION_STEPS.indexOf(deletion.step) + 1 : 0;

  return (
    <Card data-testid="lifecycle-card">
      <CardHeader className="flex flex-row items-center justify-between">
        <h3>Lifecycle</h3>
        <Badge variant={tenantStatusVariant(lifecycle.state)}>{stateLabel(lifecycle.state)}</Badge>
      </CardHeader>
      <CardContent className="space-y-4 text-xs">
        {error && !open && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2">
          <Row label="Trial started" value={lifecycle.trialStartedAt ? formatDate(lifecycle.trialStartedAt) : 'When the workspace is ready'} />
          <Row label="Trial ends" value={lifecycle.trialEndsAt ? formatDateTime(lifecycle.trialEndsAt) : '—'} />
          <Row label="Days left" value={lifecycle.trialDaysLeft ?? '—'} />
          <Row label="Data kept until" value={lifecycle.retentionEndsAt ? formatDate(lifecycle.retentionEndsAt) : '—'} />
          <Row label="Converted to paid" value={lifecycle.convertedAt ? formatDate(lifecycle.convertedAt) : 'No'} />
          <Row label="Created by" value={tenant.origin === 'registration' ? 'Self-registration' : tenant.origin === 'superadmin' ? 'Super Admin' : tenant.origin ?? '—'} />
          <Row label="Policies used" value={e ? `${e.policies.used} of ${e.policies.assigned ?? 'unlimited'}` : '—'} />
          <Row label="Policy credits used" value={e ? `${e.aiCredits.used} of ${e.aiCredits.assigned ?? 'unlimited'}` : '—'} />
          {lifecycle.suspendedReason && <Row label="Suspended because" value={lifecycle.suspendedReason} />}
        </div>

        {lifecycle.state === 'TRIAL_EXPIRED' && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="flex-1">
              The company is blocked. Its data is kept until {formatDate(lifecycle.retentionEndsAt ?? undefined)}; after that you can delete it permanently here. Until then you can extend the trial or activate a plan.
            </p>
            {!lifecycle.convertedAt && (
              <Button size="sm" variant="outline" disabled title={`Available after ${formatDate(lifecycle.retentionEndsAt ?? undefined)} (retention period)`}>
                <Trash2 className="w-4 h-4 mr-1.5" /> Delete permanently
              </Button>
            )}
          </div>
        )}

        {canDelete && (
          <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="flex-1 text-rose-800">
              The retention period is over. Review the client; if it won’t continue, you can delete its project, cluster, database and accounts permanently. Nothing is deleted until you confirm.
            </p>
            <Button size="sm" variant="danger" onClick={() => { setError(null); setOpen(true); }}>
              <Trash2 className="w-4 h-4 mr-1.5" /> Delete permanently
            </Button>
          </div>
        )}

        {(deleting || lifecycle.state === 'DELETED') && deletion && (
          <div className="p-3 rounded-xl border border-slate-200 space-y-1" data-testid="deletion-progress">
            <p className="font-semibold text-slate-900">
              {lifecycle.state === 'DELETED' ? `Deleted ${formatDateTime(deletion.completedAt ?? undefined)}` : `Deletion step ${stepIndex}/${DELETION_STEPS.length}: ${STEP_TEXT[deletion.step ?? ''] ?? deletion.step}`}
            </p>
            {deletion.requestedAt && <p className="text-slate-500">Requested {formatDateTime(deletion.requestedAt)}</p>}
            {deletion.errorCode && <p className={stopped ? 'text-rose-600' : 'text-amber-600'}>{deletion.errorCode}{deletion.attempts ? ` (attempt ${deletion.attempts})` : ''}{stopped ? ' — stopped, waiting for you' : ' — retrying automatically'}</p>}
            {stopped && (deletion.errorCode === 'ATLAS_FORBIDDEN' || deletion.errorCode === 'ATLAS_UNAUTHORIZED') && (
              <p className="text-slate-600" data-testid="deletion-atlas-hint">
                Atlas refused the request. Check in Atlas that the service account still has the Organization Owner (or Project Creator) role on this organization and that this server&apos;s IP address is on the service account&apos;s API access list, then press Retry deletion. The Atlas reason is in the audit trail below.
              </p>
            )}
            {deleting && !workerAvailable && (
              <p className="flex items-start gap-1.5 text-amber-700" data-testid="deletion-no-worker">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> No background worker is running right now. The deletion is saved and continues as soon as a worker runs again (RUN_JOBS=true and PROVISIONING_MODE=mock or atlas on a server).
              </p>
            )}
            {stopped && (
              <Button size="sm" variant="outline" isLoading={busy} onClick={() => act(() => api.post(`/v1/platform/tenants/${tenant._id}/deletion/retry`))}>
                <RotateCcw className="w-4 h-4 mr-1.5" /> Retry deletion
              </Button>
            )}
          </div>
        )}

        {hasDeletion && (
          <div data-testid="deletion-audit">
            <p className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1"><ListChecks className="w-3.5 h-3.5" /> Deletion audit trail</p>
            {trailError ? (
              <p className="text-rose-600">{trailError}</p>
            ) : trail === null ? (
              <LoadingBlock lines={2} />
            ) : trail.length === 0 ? (
              <p className="text-slate-400">No entries yet.</p>
            ) : (
              <ul className="space-y-1 max-h-56 overflow-y-auto">
                {trail.map((entry) => {
                  const d = describe(entry);
                  return (
                    <li key={entry.id} className="flex justify-between gap-3">
                      <span className={d.tone === 'bad' ? 'text-rose-600' : d.tone === 'ok' ? 'text-slate-800' : 'text-slate-600'}>{d.text}</span>
                      <span className="text-slate-400 whitespace-nowrap">{formatDateTime(entry.at)} · {entry.actor.name ?? entry.actor.kind}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        <div>
          <p className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1"><History className="w-3.5 h-3.5" /> History</p>
          <ul className="space-y-1 max-h-48 overflow-y-auto">
            {lifecycle.history.length === 0 ? (
              <li className="text-slate-400">No changes recorded yet.</li>
            ) : (
              lifecycle.history.map((h, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span>
                    {h.from ? `${stateLabel(h.from)} → ` : ''}<strong>{stateLabel(h.to)}</strong>
                    {h.reason ? <span className="text-slate-500"> · {h.reason}</span> : null}
                  </span>
                  <span className="text-slate-400 whitespace-nowrap">{formatDateTime(h.at)} · {h.actor.kind}</span>
                </li>
              ))
            )}
          </ul>
        </div>
      </CardContent>

      <Modal isOpen={open} onClose={() => setOpen(false)} title="Delete this client permanently" description="This removes its Atlas project, M0 cluster and database, its members' access and its data. It cannot be undone.">
        <form className="space-y-4" onSubmit={(ev) => { ev.preventDefault(); act(() => api.post(`/v1/platform/tenants/${tenant._id}/deletion`, { confirmName })); }}>
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
          <p className="text-xs text-slate-600 flex items-start gap-1.5"><ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" /> Only this client’s own resources are touched. Other clients are not affected.</p>
          {!workerAvailable && (
            <p className="text-xs text-amber-700 flex items-start gap-1.5"><AlertTriangle className="w-4 h-4 shrink-0" /> No background worker is running right now, so the backend will refuse to start the deletion. Nothing will change.</p>
          )}
          <Input label={`Type “${tenant.name}” to confirm`} required value={confirmName} onChange={(ev) => setConfirmName(ev.target.value)} autoComplete="off" />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/[0.06]">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" isLoading={busy} disabled={confirmName.trim().toLowerCase() !== tenant.name.trim().toLowerCase()}>Delete permanently</Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
};
