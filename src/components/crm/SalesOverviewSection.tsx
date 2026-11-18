/**
 * Sales & engagement on the Super Admin overview (GET /v1/platform/sales-overview): staff,
 * assigned / unassigned clients, clients by software usage (active in 7 days, inactive, never
 * logged in), follow-ups due today and overdue, clients with no interaction in 30 days, and per
 * staff member: assigned clients, clients contacted and follow-ups completed in the chosen period
 * (7 / 30 / 90 days), pending and overdue follow-ups. Every figure links to the filtered list and
 * is counted from recorded activity, notes and follow-ups only.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, BadgeCheck, CalendarClock, CircleSlash, MessageSquareOff, UserMinus, Zap } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { SalesOverview } from '@/types';
import { Card, CardHeader } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Dropdown } from '@/components/ui/Dropdown';
import { cn, formatNumber } from '@/lib/utils';

const Num = ({ value, href, tone }: { value: number; href?: string; tone?: 'danger' }) => {
  const cls = cn('tabular-nums font-semibold', value === 0 ? 'text-slate-400' : tone === 'danger' ? 'text-rose-700' : 'text-slate-900');
  return href && value > 0 ? <Link href={href} className={cn(cls, 'hover:underline')}>{value}</Link> : <span className={cls}>{value}</span>;
};

export function SalesOverviewSection() {
  const [days, setDays] = useState('30');
  const [data, setData] = useState<SalesOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get('/v1/platform/sales-overview', { params: { days } });
      setData(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load the sales overview.'));
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const v = (n?: number) => (data ? formatNumber(n ?? 0) : '—');
  const c = data?.clients;

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3 pt-2">
        <div>
          <h2 className="text-[19px] font-semibold tracking-tight text-slate-900">Sales &amp; engagement</h2>
          <p className="text-[13px] text-slate-500">Who uses Insuraa, and how the sales team is keeping up.</p>
        </div>
        <Link href="/staff" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary-700 hover:underline">Manage staff <ArrowRight className="w-3.5 h-3.5" /></Link>
      </div>
      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-[18px]">
        <StatCard tone={1} icon={<BadgeCheck />} title="Staff" value={v(data?.staff.total)} subtitle={data ? `${data.staff.active} active` : undefined} href="/staff" />
        <StatCard tone={2} icon={<Zap />} title="Active clients" value={v(c?.active)} subtitle={`Used in last ${data?.activeWindowDays ?? 7} days`} href="/tenants?activity=active&sort=recently_active" />
        <StatCard tone={4} icon={<CircleSlash />} title="Never logged in" value={v(c?.neverLoggedIn)} subtitle="No user has signed in yet" href="/tenants?activity=never" />
        <StatCard tone={3} icon={<UserMinus />} title="Unassigned" value={v(c?.unassigned)} subtitle={data ? `${formatNumber(c!.assigned)} assigned to staff` : undefined} href="/tenants?staffId=unassigned" />
        <StatCard tone={3} icon={<CalendarClock />} title="Follow-ups due today" value={v(data?.followUps.dueToday)} href="/follow-ups?view=today" />
        <StatCard tone={1} icon={<AlertTriangle />} title="Overdue follow-ups" value={v(data?.followUps.overdue)} href="/follow-ups?view=overdue" />
        <StatCard tone={4} icon={<MessageSquareOff />} title="No recent interaction" value={v(c?.noRecentInteraction)} subtitle={`Not contacted in ${data?.recentInteractionDays ?? 30} days`} />
        <StatCard tone={2} icon={<Zap />} title="Inactive clients" value={v(c?.inactive)} subtitle={`No use for ${data?.activeWindowDays ?? 7}+ days`} href="/tenants?activity=inactive_7&sort=least_active" />
      </div>

      <Card>
        <CardHeader>
          <span>Staff performance</span>
          <Dropdown aria-label="Period" value={days} onChange={(e) => setDays(e.target.value)} className="h-8 min-w-[8rem]">
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </Dropdown>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] text-slate-600">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[12.5px] border-b border-slate-900/[0.06]">
              <tr>
                <th className="px-5 py-3">Staff member</th>
                <th className="px-5 py-3 text-right">Assigned clients</th>
                <th className="px-5 py-3 text-right" title="Distinct clients with at least one recorded interaction in the period">Clients contacted</th>
                <th className="px-5 py-3 text-right">Interactions</th>
                <th className="px-5 py-3 text-right">Completed follow-ups</th>
                <th className="px-5 py-3 text-right">Pending</th>
                <th className="px-5 py-3 text-right">Overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {!data ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-xs text-slate-400">Loading…</td></tr>
              ) : data.performance.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-xs text-slate-500">No staff yet. <Link href="/staff" className="font-semibold text-primary-700 hover:underline">Add a sales executive</Link>.</td></tr>
              ) : (
                data.performance.map((p) => (
                  <tr key={p.staff.id} className="hover:bg-slate-100/60">
                    <td className="px-5 py-3">
                      <span className="font-semibold text-slate-900">{p.staff.name}</span>
                      {p.staff.status !== 'active' && <span className="ml-2 text-[12px] text-rose-600">deactivated</span>}
                    </td>
                    <td className="px-5 py-3 text-right"><Num value={p.assignedClients} href={`/tenants?staffId=${p.staff.id}`} /></td>
                    <td className="px-5 py-3 text-right"><Num value={p.clientsContacted} /></td>
                    <td className="px-5 py-3 text-right"><Num value={p.interactions} /></td>
                    <td className="px-5 py-3 text-right"><Num value={p.completedFollowUps} /></td>
                    <td className="px-5 py-3 text-right"><Num value={p.pendingFollowUps} href={`/follow-ups?view=pending&staffId=${p.staff.id}`} /></td>
                    <td className="px-5 py-3 text-right"><Num value={p.overdueFollowUps} tone="danger" href={`/follow-ups?view=overdue&staffId=${p.staff.id}`} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}
