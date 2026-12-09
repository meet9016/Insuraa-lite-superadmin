/**
 * A client's engagement at a glance (Super Admin and staff client pages): last software activity
 * and last login of the company (any of its users), the assigned sales executive (with Assign /
 * Reassign for the super admin), last interaction and next follow-up. ClientUsersCard: each
 * user's own last activity and sign-in in this company (the staff client page's Users tab).
 * Times show as "2 hours ago" with the exact local time on hover.
 */
'use client';

import React from 'react';
import { Activity, UserPlus } from 'lucide-react';
import { ClientActivity, ClientCrmSummary, StaffRef } from '@/types';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { activityVariant, cn, formatDateTime, timeAgo } from '@/lib/utils';

export interface EngagementUser {
  name: string;
  email: string | null;
  role: string;
  lastLoginAt: string | null;
  lastActiveAt: string | null;
}

const When = ({ at, empty }: { at?: string | null; empty: string }) =>
  at ? (
    <span title={formatDateTime(at)}>
      <span className="font-semibold text-slate-900">{timeAgo(at)}</span>
      <span className="block text-[12px] text-slate-400">{formatDateTime(at)}</span>
    </span>
  ) : (
    <span className="text-slate-400">{empty}</span>
  );

export function EngagementCard({ activity, crm, assignedStaff, onAssign, deleted = false }: { activity: ClientActivity; crm: ClientCrmSummary; assignedStaff: StaffRef | null; onAssign?: () => void; deleted?: boolean }) {
  const overdue = !!crm.nextFollowUpAt && new Date(crm.nextFollowUpAt).getTime() < Date.now();
  const variant = activityVariant(activity.lastActiveAt);
  return (
    <Card>
      <CardHeader>
        <span className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-primary-600" /> Sales &amp; engagement
        </span>
        {deleted ? (
          <Badge variant="neutral">Client deleted</Badge>
        ) : !activity.lastActiveAt && !activity.lastLoginAt ? (
          <Badge variant="neutral">Never logged in</Badge>
        ) : (
          <Badge variant={variant === 'neutral' ? 'neutral' : variant}>{variant === 'success' ? 'Active' : variant === 'warning' ? 'Quiet' : 'Inactive'}</Badge>
        )}
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 lg:grid-cols-5 gap-4 text-[13px]">
          <div>
            <dt className="text-slate-500 mb-1">Last active</dt>
            <dd><When at={activity.lastActiveAt} empty="Never" /></dd>
          </div>
          <div>
            <dt className="text-slate-500 mb-1">Last login</dt>
            <dd><When at={activity.lastLoginAt} empty={activity.lastActiveAt ? 'Not recorded yet' : 'Never logged in'} /></dd>
          </div>
          <div>
            <dt className="text-slate-500 mb-1">Sales executive</dt>
            <dd className="flex items-start gap-2">
              <span>
                {assignedStaff ? <span className="font-semibold text-slate-900">{assignedStaff.name}</span> : <span className="text-slate-400">Unassigned</span>}
                {assignedStaff?.status === 'blocked' && <span className="block text-[12px] text-rose-600">deactivated</span>}
                {crm.assignedAt && <span className="block text-[12px] text-slate-400">since {timeAgo(crm.assignedAt).toLowerCase()}</span>}
              </span>
              {onAssign && (
                <Button size="sm" variant="outline" onClick={onAssign} className="h-7 px-2">
                  <UserPlus className="w-3.5 h-3.5 mr-1" /> {assignedStaff ? 'Change' : 'Assign'}
                </Button>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 mb-1">Last interaction</dt>
            <dd><When at={crm.lastInteractionAt} empty="Never contacted" /></dd>
          </div>
          <div>
            <dt className="text-slate-500 mb-1">Next follow-up</dt>
            <dd className={cn(overdue && '[&_span.font-semibold]:text-rose-700')}>
              <When at={crm.nextFollowUpAt} empty="None scheduled" />
              {overdue && <span className="block text-[12px] font-semibold text-rose-700">overdue</span>}
            </dd>
          </div>
        </dl>

      </CardContent>
    </Card>
  );
}

/** The client's users with their last activity and sign-in in this company, most recently active first. */
export function ClientUsersCard({ users }: { users: EngagementUser[] }) {
  return (
    <Card>
      <CardHeader>
        <span>Users of this client</span>
        <span className="text-[12px] font-medium text-slate-500">{users.length} user{users.length === 1 ? '' : 's'}</span>
      </CardHeader>
      {users.length === 0 ? (
        <CardContent><p className="text-[13px] text-slate-400 text-center py-4">No users have joined yet.</p></CardContent>
      ) : (
        <div className="overflow-x-auto">
          <table className="ins-table w-full text-left text-[13px] text-slate-600">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[12.5px] border-b border-slate-900/[0.06]">
              <tr><th className="px-5 py-3">User</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Last active</th><th className="px-5 py-3">Last login</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {users.map((u, i) => (
                <tr key={`${u.email ?? u.name}-${i}`}>
                  <td className="px-5 py-3">
                    <span className="font-medium text-slate-900">{u.name}</span>
                    {u.email && <a href={`mailto:${u.email}`} className="block text-[12px] text-slate-400 hover:text-primary-600">{u.email}</a>}
                  </td>
                  <td className="px-5 py-3 capitalize">{u.role}</td>
                  <td className="px-5 py-3 whitespace-nowrap" title={u.lastActiveAt ? formatDateTime(u.lastActiveAt) : undefined}>{u.lastActiveAt ? timeAgo(u.lastActiveAt) : <span className="text-slate-400">—</span>}</td>
                  <td className="px-5 py-3 whitespace-nowrap" title={u.lastLoginAt ? formatDateTime(u.lastLoginAt) : undefined}>{u.lastLoginAt ? timeAgo(u.lastLoginAt) : <span className="text-slate-400">{u.lastActiveAt ? 'Not recorded yet' : 'Never'}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
