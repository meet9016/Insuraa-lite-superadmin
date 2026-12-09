/**
 * The clients table shared by the Super Admin Clients list and the staff's My clients list.
 * Columns: company (owner and contact underneath), plan & status (expiry, usage), assigned
 * sales executive (super admin: click to assign), last software activity (and last login),
 * follow-up (next one, last contact) and, for the super admin, the workspace. Pages turn their
 * API rows into ClientRowView (toRowFromTenant / toRowFromCrm) so both lists look the same.
 * With `selectable`, rows get checkboxes for bulk assignment.
 */
'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarClock, RefreshCw, UserPlus } from 'lucide-react';
import { ClientActivity, ClientCrmSummary, CrmClient, LifecycleState, StaffRef, Tenant } from '@/types';
import { Badge } from '@/components/ui/Badge';
import { LastActive } from './LastActive';
import { cn, formatDate, formatDateTime, stateLabel, tenantStatusVariant, timeAgo, workspaceLabel, workspaceVariant } from '@/lib/utils';

export interface ClientRowView {
  id: string;
  href: string;
  name: string;
  createdAt: string;
  owner: { name: string; email: string; phone?: string | null } | null;
  companyPhone?: string | null;
  lifecycleState: LifecycleState;
  planName: string | null;
  /** Trial end or paid period end. */
  expiry: { label: string; at: string } | null;
  usage?: string;
  workspace?: string | null;
  assignedStaff: StaffRef | null;
  activity?: ClientActivity;
  crm?: ClientCrmSummary;
}

const expiryOf = (lifecycleState: string, trialEndsAt?: string | null, periodEnd?: string | null): ClientRowView['expiry'] => {
  if (lifecycleState === 'ACTIVE_PAID' && periodEnd) return { label: 'Renews', at: periodEnd };
  if (trialEndsAt && ['ACTIVE_TRIAL', 'TRIAL_EXPIRING'].includes(lifecycleState)) return { label: 'Trial ends', at: trialEndsAt };
  if (trialEndsAt && ['TRIAL_EXPIRED', 'CLEANUP_ELIGIBLE'].includes(lifecycleState)) return { label: 'Trial ended', at: trialEndsAt };
  return null;
};

export const toRowFromTenant = (t: Tenant): ClientRowView => {
  const owner = typeof t.ownerUserId === 'object' && t.ownerUserId ? t.ownerUserId : null;
  const plan = t.currentPlanId && typeof t.currentPlanId === 'object' ? t.currentPlanId.name : t.subscription?.planName ?? null;
  return {
    id: t._id,
    href: `/tenants/${t._id}`,
    name: t.name,
    createdAt: t.createdAt,
    owner: owner ? { name: owner.name, email: owner.email, phone: owner.phone } : null,
    companyPhone: t.contact?.phone,
    lifecycleState: t.lifecycleState,
    planName: plan,
    expiry: expiryOf(t.lifecycleState, t.trialEndsAt, t.subscription?.currentPeriodEnd),
    // Policy credits (one per PDF read) are what a plan sells; policy slots only limit trials.
    // Every field is optional here: one old or partial record must not break the whole list.
    usage: [
      `${t.usage?.users ?? 0}/${t.limits?.maxUsers ?? '∞'} users`,
      `${t.usage?.customers ?? 0} customers`,
      t.entitlements?.aiCredits && `${(t.entitlements.aiCredits.used ?? 0).toLocaleString('en-IN')}/${t.entitlements.aiCredits.assigned === null ? '∞' : (t.entitlements.aiCredits.assigned ?? 0).toLocaleString('en-IN')} credits`,
      t.entitlements?.policies && t.entitlements.policies.assigned != null && `${t.entitlements.policies.used ?? 0}/${t.entitlements.policies.assigned} policies`,
    ]
      .filter(Boolean)
      .join(' · '),
    workspace: t.workspaceStatus ?? 'LEGACY_SHARED',
    assignedStaff: t.assignedStaff ?? null,
    activity: t.activity,
    crm: t.crm,
  };
};

export const toRowFromCrm = (c: CrmClient): ClientRowView => ({
  id: c.id,
  href: `/clients/${c.id}`,
  name: c.name,
  createdAt: c.createdAt,
  owner: c.owner,
  companyPhone: c.contact.phone,
  lifecycleState: c.lifecycleState,
  planName: c.plan?.name ?? c.subscription?.planName ?? null,
  expiry: expiryOf(c.lifecycleState, c.trialEndsAt, c.subscription?.currentPeriodEnd),
  usage: `${c.usage.users} users · ${c.usage.customers} customers`,
  assignedStaff: c.assignedStaff,
  activity: c.activity,
  crm: c.crm,
});

function FollowUpCell({ crm }: { crm?: ClientCrmSummary }) {
  const next = crm?.nextFollowUpAt;
  const overdue = !!next && new Date(next).getTime() < Date.now();
  return (
    <span className="block whitespace-nowrap text-[13px]">
      {next ? (
        <span className={cn('inline-flex items-center gap-1.5 font-semibold', overdue ? 'text-rose-700' : 'text-slate-900')} title={formatDateTime(next)}>
          <CalendarClock className="w-3.5 h-3.5" />
          {overdue ? `Overdue · ${timeAgo(next)}` : timeAgo(next)}
        </span>
      ) : (
        <span className="text-slate-400">No follow-up</span>
      )}
      <span className="block text-[12px] text-slate-400" title={crm?.lastInteractionAt ? formatDateTime(crm.lastInteractionAt) : undefined}>
        {crm?.lastInteractionAt ? `contacted ${timeAgo(crm.lastInteractionAt)}` : 'never contacted'}
      </span>
    </span>
  );
}

export function ClientsTable({
  rows,
  loading,
  error,
  onRetry,
  variant,
  selected,
  onToggle,
  onToggleAll,
  onAssign,
  emptyText = 'No clients match these filters.',
}: {
  rows: ClientRowView[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  variant: 'admin' | 'staff';
  selected?: Set<string>;
  onToggle?: (id: string) => void;
  onToggleAll?: () => void;
  onAssign?: (row: ClientRowView) => void;
  emptyText?: string;
}) {
  const admin = variant === 'admin';
  const selectable = admin && !!selected && !!onToggle;
  const cols = (selectable ? 1 : 0) + (admin ? 6 : 5);
  const allSelected = selectable && rows.length > 0 && rows.every((r) => selected!.has(r.id));

  return (
    <div className="overflow-x-auto rounded-t-card">
      <table className="ins-table w-full text-left text-sm text-slate-600">
        <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[13px] border-b border-slate-900/[0.06]">
          <tr>
            {selectable && (
              <th className="pl-5 py-3.5 w-8">
                <input type="checkbox" aria-label="Select all clients on this page" checked={allSelected} onChange={onToggleAll} className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500" />
              </th>
            )}
            <th className="px-5 py-3.5">Company</th>
            <th className="px-5 py-3.5">Plan &amp; status</th>
            <th className="px-5 py-3.5">{admin ? 'Sales executive' : 'Assigned'}</th>
            <th className="px-5 py-3.5" title="Most recent use of Insuraa by any user of the company">Last active</th>
            <th className="px-5 py-3.5">Follow-up</th>
            {admin && <th className="px-5 py-3.5">Workspace</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-900/[0.06]">
          {loading && rows.length === 0 ? (
            <tr>
              <td colSpan={cols} className="px-5 py-12 text-center text-xs text-slate-400">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary-600" /> Loading clients…
              </td>
            </tr>
          ) : error ? (
            <tr>
              <td colSpan={cols} className="px-5 py-10 text-center text-xs text-rose-700">
                {error}
                {onRetry && (
                  <button onClick={onRetry} className="ml-2 font-semibold underline">Retry</button>
                )}
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={cols} className="px-5 py-12 text-center text-xs text-slate-500">{emptyText}</td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.id} className={cn('hover:bg-slate-100/60 transition-colors align-top', loading && 'opacity-60', selected?.has(r.id) && 'bg-primary-50/40')}>
                {selectable && (
                  <td className="pl-5 py-3.5">
                    <input type="checkbox" aria-label={`Select ${r.name}`} checked={selected!.has(r.id)} onChange={() => onToggle!(r.id)} className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500" />
                  </td>
                )}
                <td className="px-5 py-3.5 min-w-[220px]">
                  <Link href={r.href} className="font-semibold text-slate-900 hover:text-primary-600">{r.name}</Link>
                  {r.lifecycleState === 'DELETED' ? (
                    <p className="text-[12px] text-slate-400 mt-0.5">Client deleted · access removed</p>
                  ) : r.owner ? (
                    <p className="text-[12px] text-slate-500 mt-0.5">
                      {r.owner.name} · <a href={`mailto:${r.owner.email}`} className="hover:text-primary-600">{r.owner.email}</a>
                    </p>
                  ) : (
                    <p className="text-[12px] text-slate-400 mt-0.5">Owner invitation pending</p>
                  )}
                  {(r.owner?.phone || r.companyPhone) && (
                    <p className="text-[12px] text-slate-400">
                      <a href={`tel:${(r.owner?.phone || r.companyPhone)!.replace(/\s/g, '')}`} className="hover:text-primary-600">{r.owner?.phone || r.companyPhone}</a>
                      <span title={formatDate(r.createdAt)}> · joined {formatDate(r.createdAt)}</span>
                    </p>
                  )}
                </td>
                <td className="px-5 py-3.5 min-w-[170px]">
                  <Badge variant={tenantStatusVariant(r.lifecycleState)}>{stateLabel(r.lifecycleState)}</Badge>
                  <p className="text-[12px] text-slate-600 mt-1">
                    {r.planName ?? 'No paid plan'}
                    {r.expiry && <span className="text-slate-400"> · {r.expiry.label.toLowerCase()} {formatDate(r.expiry.at)}</span>}
                  </p>
                  {r.usage && <p className="text-[12px] text-slate-400">{r.usage}</p>}
                </td>
                <td className="px-5 py-3.5 whitespace-nowrap text-[13px]">
                  {r.lifecycleState === 'DELETED' ? (
                    // A deleted client can't be assigned (the server refuses it too).
                    <span className="text-slate-400">{r.assignedStaff?.name ?? '—'}</span>
                  ) : admin && onAssign ? (
                    <button type="button" onClick={() => onAssign(r)} className="group text-left" title="Assign or reassign">
                      {r.assignedStaff ? (
                        <>
                          <span className="font-semibold text-slate-900 group-hover:text-primary-700">{r.assignedStaff.name}</span>
                          {r.assignedStaff.status !== 'active' && <span className="block text-[12px] text-rose-600">deactivated</span>}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400 group-hover:text-primary-700">
                          <UserPlus className="w-3.5 h-3.5" /> Assign
                        </span>
                      )}
                    </button>
                  ) : r.assignedStaff ? (
                    <span className="text-slate-700">{r.assignedStaff.name}</span>
                  ) : (
                    <span className="text-slate-400">Unassigned</span>
                  )}
                </td>
                <td className="px-5 py-3.5">
                  {r.lifecycleState === 'DELETED' ? <span className="text-slate-400">—</span> : <LastActive activity={r.activity} />}
                </td>
                <td className="px-5 py-3.5">
                  {r.lifecycleState === 'DELETED' ? <span className="text-slate-400">—</span> : <FollowUpCell crm={r.crm} />}
                </td>
                {admin && (
                  <td className="px-5 py-3.5">
                    <Badge variant={workspaceVariant(r.workspace ?? undefined, r.lifecycleState)}>{workspaceLabel(r.workspace, r.lifecycleState)}</Badge>
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
