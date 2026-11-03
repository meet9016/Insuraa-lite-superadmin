/**
 * Shows the background cleanup of a failed provisioning job (job.cleanup from the backend):
 * status, current step in plain words, attempts, safe error code and next check.
 * cleanupActive() tells whether cleanup is still running (Retry and Clean up are hidden then).
 */
'use client';

import React from 'react';
import { ProvisioningJobView } from '@/types';
import { Badge } from '@/components/ui/Badge';
import { formatDateTime } from '@/lib/utils';

const STEP_LABELS: Record<string, string> = {
  VERIFY_OWNERSHIP: 'checking the project belongs to this client',
  DELETE_DB_USER: 'deleting the database user',
  DELETE_CLUSTER: 'deleting the cluster',
  WAIT_CLUSTER_DELETED: 'waiting for Atlas to finish deleting the cluster',
  DELETE_PROJECT: 'deleting the project',
  CLEAR_REGISTRY: 'clearing Insuraa records',
};

export const cleanupActive = (job: ProvisioningJobView) => job.cleanup?.status === 'PENDING' || job.cleanup?.status === 'IN_PROGRESS';

export const CleanupStatus: React.FC<{ job: ProvisioningJobView }> = ({ job }) => {
  const c = job.cleanup;
  if (!c || c.status === 'NONE') return null;
  const variant = c.status === 'COMPLETED' ? 'success' : c.status === 'FAILED' ? 'danger' : 'info';
  return (
    <div className="mt-1 text-[12px] text-slate-500 space-y-0.5" data-testid="cleanup-status">
      <div>
        <Badge variant={variant}>Cleanup {c.status.replace('_', ' ').toLowerCase()}</Badge>
        {c.step && cleanupActive(job) && (
          <span className="ml-1">
            {c.stepNumber}/{c.totalSteps} {STEP_LABELS[c.step] ?? c.step}
          </span>
        )}
      </div>
      {c.errorCode && <div className={c.status === 'FAILED' ? 'text-rose-600' : 'text-amber-600'}>{c.errorCode}{c.attempts ? ` (attempt ${c.attempts})` : ''}</div>}
      {cleanupActive(job) && c.nextAttemptAt && <div>next check {formatDateTime(c.nextAttemptAt)}</div>}
      {c.status === 'COMPLETED' && c.completedAt && <div>finished {formatDateTime(c.completedAt)} — Retry now starts from scratch</div>}
      {c.status === 'FAILED' && <div>Nothing more is deleted automatically. Check Atlas, then try Clean up again.</div>}
    </div>
  );
};
